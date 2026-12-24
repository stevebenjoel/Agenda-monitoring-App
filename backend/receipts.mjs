import { randomUUID } from "node:crypto";
import { key, iso } from "./spending.mjs";
import { Failure } from "./administration.mjs";
const valid = (r) => typeof r === "string" && /^[\w.-]{6,128}$/.test(r);
const generation = (r) => valid(r) && r.startsWith("gen-");
function check(ok) {
  if (!ok)
    throw new Failure(
      422,
      "Match one interrupted reservation to a unique provider receipt. Leave uncertain usage reserved.",
    );
}
export async function batchReceipts(t, actor, x, now) {
  check(
    actor.permissions.includes("manage") &&
      x.consent === true &&
      typeof x.pairs === "string" &&
      x.pairs.length <= 3500,
  );
  const lines = x.pairs
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(",").map((v) => v.trim()));
  check(
    lines.length <= 20 &&
      lines.every((row) => row.length === 2) &&
      [0, 1].every(
        (i) => new Set(lines.map((row) => row[i])).size === lines.length,
      ),
  );
  for (const [id, reference] of lines)
    await requestReceipt(t, actor, { consent: true, id, reference }, now);
}
export async function requestReceipt(t, actor, x, now) {
  check(
    actor.permissions.includes("manage") &&
      x.consent === true &&
      generation(x.reference) &&
      /^[a-f0-9]{36}$/.test(x.id),
  );
  const charge = await t.get("charges", x.id);
  const job =
    (await t.get("newsAnalyses", x.id)) || (await t.get("fullResearch", x.id));
  check(
    charge?.state === "Reserved" &&
      charge.provider !== "gpt-6-luna" &&
      job?.state === "Interrupted",
  );
  check(!(await t.get("events", key("provider-receipt", x.reference))));
  const old = await t.get("providerReceipts", x.id);
  check(!old || ["Unmatched", "Requeued"].includes(old.state));
  await queueReceipt(t, x.id, x.reference, now, actor.account, !!old);
  await t.add("events", randomUUID(), {
    action: "Requested provider receipt",
    actor: actor.account,
    subject: x.id,
  });
}
export async function queueReceipt(
  t,
  id,
  reference,
  now,
  actor = "worker",
  replace = false,
) {
  if (!generation(reference)) return;
  if (!replace) {
    const old = await t.get("providerReceipts", id);
    if (old && old.state !== "Requeued") return;
    replace = !!old;
  }
  await t[replace ? "patch" : "add"]("providerReceipts", id, {
    charge: id,
    reference,
    actor,
    state: "Pending",
    amount: 0,
    checked: iso(now),
    reason: "Awaiting lookup",
  });
}
export async function receiptTick(db, settings, send, now) {
  if (settings?.policy?.direct) {
    if (!settings.receiptKey) return;
    settings = { url: "https://openrouter.ai", secret: settings.receiptKey };
  }
  const [r] = await db.list("providerReceipts", { state: "Pending" }, 1);
  if (!r) return;
  const c = await db.get("charges", r.charge);
  let amount = 0,
    state = "Unmatched",
    reason = "Check provider reference, model, timestamp and total";
  try {
    if (
      c?.state !== "Reserved" ||
      !generation(r.reference) ||
      !settings?.secret ||
      new URL(settings.url).origin !== "https://openrouter.ai"
    )
      throw Error();
    const res = await send(
      "https://openrouter.ai/api/v1/generation?id=" +
        encodeURIComponent(r.reference),
      {
        method: "GET",
        redirect: "error",
        headers: { Authorization: "Bearer " + settings.secret },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) throw Error();
    const { data: d } = await res.json();
    if (
      d.id !== r.reference ||
      d.model !== c.provider ||
      !Number.isFinite(d.total_cost) ||
      d.total_cost < 0 ||
      d.total_cost > 1000 ||
      !(
        Math.abs(
          Date.parse(d.created_at) - Date.parse(c.$updatedAt || c.$createdAt),
        ) <= 120000
      )
    )
      throw Error();
    amount = Math.ceil(d.total_cost * 1e6);
    state = "Matched";
    reason = "Check dispatch identity before settling";
  } catch {
    /* An unavailable lookup never means a zero cost. */
  }
  await db.transaction(async (t) => {
    const latest = await t.get("providerReceipts", r.charge);
    if (latest?.state === "Pending" && latest.reference === r.reference)
      await t.patch("providerReceipts", r.charge, {
        amount,
        state,
        reason,
        checked: iso(now),
      });
  });
}
export async function confirmReceipt(t, x, actor, now) {
  const r = await t.get("providerReceipts", x.id);
  check(
    valid(x.reference) &&
      (!/^gen-/i.test(x.reference) || r?.state === "Matched") &&
      (!r ||
        r.state === "Unmatched" ||
        r.state === "Requeued" ||
        (r.state === "Matched" &&
          r.reference === x.reference &&
          r.amount === x.amount)),
  );
  const token = key("provider-receipt", x.reference);
  check(!(await t.get("events", token)));
  await t.add("events", token, {
    subject: x.id,
    action: "Verified news receipt · " + x.amount + " micro USD",
    actor,
  });
  await t[r ? "patch" : "add"]("providerReceipts", x.id, {
    charge: x.id,
    reference: x.reference,
    amount: x.amount,
    actor,
    checked: iso(now),
    state: x.recover === true ? "Requeued" : "Confirmed",
    reason: "Administrator verified provider record",
  });
}
