import { controls, switchboard, iso, key } from "./spending.mjs";
export const modules = [
  "news",
  "research",
  "reports",
  "questions",
  "surveys",
  "feedback",
];
const switches = [...modules, "translations", "tavily", "economy"];
const empty = {
  revision: 0,
  economy: true,
  news: false,
  research: false,
  reports: false,
  questions: false,
  surveys: false,
  feedback: false,
  translations: false,
  tavily: true,
  remaining: 0,
  expires: new Date(0).toISOString(),
};
export async function policy(db) {
  return (await db.get("spendPolicy", "director")) ?? empty;
}
export function effective(p, rules) {
  if (!p || !rules.economy) return p;
  return {
    ...p,
    daily: Math.min(p.daily, 200000),
    monthly: Math.min(p.monthly, 3000000),
    perUser: Math.min(p.perUser, 100000),
    perRun: Math.min(p.perRun, 10000),
    calls: Math.min(p.calls, 20),
  };
}
export async function enabled(db, module, translation = false, rules) {
  rules ??= await policy(db);
  if (
    !modules.includes(module) ||
    rules[module] !== true ||
    (translation && !rules.translations)
  )
    return false;
  const q = await db.get("spendQuality", module);
  return !q || q.stop === "-";
}
export function released(rules, now) {
  return rules.remaining > 0 && rules.expires > iso(now);
}
function check(ok) {
  if (!ok)
    throw Object.assign(Error("Invalid spending action"), { director: true });
}
export async function configure(t, actor, x, now) {
  check(actor.permissions.includes("manage") && x.consent === true);
  const prev = await policy(t),
    gate = await controls(t);
  check(x.revision === prev.revision);
  const patch = { revision: prev.revision + 1 };
  let event;
  if (x.action === "costSwitch") {
    check(
      switches.includes(x.module) &&
        typeof x.value === "boolean" &&
        x.value !== prev[x.module],
    );
    // Tightening is always possible. Opening a lane requires the master off.
    check(!gate.paid || (x.module === "economy" ? x.value : !x.value));
    patch[x.module] = x.value;
    if (x.module === "news") patch.remaining = 0;
    event = "Switch " + x.module + " " + x.value;
  } else if (x.action === "costRelease") {
    check(Number.isInteger(x.count) && x.count >= 0 && x.count <= 20);
    if (x.count)
      check(!gate.paid && !released(prev, now) && (await enabled(t, "news")));
    patch.remaining = x.count;
    patch.expires = iso(now + (x.count ? 86400000 : 0));
    event = "Excerpt allowance " + x.count;
  } else if (x.action === "costReset") {
    check(!gate.paid && modules.includes(x.module));
    const q = await t.get("spendQuality", x.module);
    check(q && q.stop !== "-");
    await t.remove("spendQuality", x.module);
    event = "Reset quality " + x.module;
  } else {
    check(
      x.action === "costBill" &&
        ["OpenAI", "OpenRouter", "Tavily"].includes(x.vendor) &&
        typeof x.month === "string" &&
        /^20\d\d-(0[1-9]|1[012])$/.test(x.month) &&
        x.month < iso(now).slice(0, 7) &&
        typeof x.reference === "string" &&
        /^[a-zA-Z0-9_.-]{3,64}$/.test(x.reference) &&
        Number.isInteger(x.amount) &&
        x.amount >= 0 &&
        x.amount <= 1e9,
    );
    const id = key("statement", x.vendor, x.month);
    check(!(await t.get("spendBills", id)));
    await t.add("spendBills", id, {
      vendor: x.vendor,
      month: x.month,
      reference: x.reference,
      amount: x.amount,
      actor: actor.account,
      recorded: iso(now),
    });
    event = "Statement " + x.vendor + " " + x.month;
  }
  if (prev.revision) await t.patch("spendPolicy", "director", patch);
  else await t.add("spendPolicy", "director", { ...empty, ...patch });
  await switchboard(t, gate, {}, actor.account, event);
  return { ok: true };
}
export function hostOf(s) {
  try {
    return (
      new URL(
        s?.publisherUrl?.startsWith("https://") ? s.publisherUrl : s?.url,
      ).hostname.slice(0, 253) || "-"
    );
  } catch {
    return "-";
  }
}
export async function attribute(t, job, p, ctx, rules) {
  if (ctx.module === "news")
    await t.patch("spendPolicy", "director", {
      remaining: rules.remaining - 1,
      revision: rules.revision + 1,
    });
  const data = {
    module: ctx.module,
    translation: !!ctx.translation,
    country: ctx.story?.country || job.country || "-",
    host: hostOf(ctx.story),
    outcome: "Pending",
    basis: "Hold",
    vendor: p.direct ? "OpenAI" : "OpenRouter",
  };
  await t[(await t.get("spendTags", job.$id)) ? "patch" : "add"](
    "spendTags",
    job.$id,
    data,
  );
}
export async function record(t, id, meter, valid, manual) {
  const tag = await t.get("spendTags", id);
  if (!tag) return;
  const outcome = manual
    ? "Reconciled"
    : !meter.input
      ? "No dispatch"
      : meter.truncated
        ? "Truncated"
        : valid && !meter.over
          ? "Accepted"
          : "Rejected";
  await t.patch("spendTags", id, {
    outcome,
    basis: manual
      ? "Receipt review"
      : !meter.input
        ? "No usage"
        : meter.reported
          ? "Provider usage"
          : "Token estimate",
  });
  if (!meter.input || manual) return;
  const q = await t.get("spendQuality", tag.module);
  if (q && q.stop !== "-") return;
  const samples = (
    (q?.samples || "") +
    (outcome === "Accepted" ? "A" : outcome === "Truncated" ? "T" : "R")
  ).slice(-20);
  const stop = samples.endsWith("TT")
    ? "Two consecutive truncations"
    : /[RT]{3}$/.test(samples)
      ? "Three consecutive invalid results"
      : samples.length === 20 && samples.replaceAll("A", "").length > 4
        ? "Over 20% invalid in last 20"
        : "-";
  await t[q ? "patch" : "add"]("spendQuality", tag.module, { samples, stop });
  if (stop !== "-")
    await t.add("events", key("quality", id), {
      actor: "worker",
      action: "Quality stop " + tag.module + " " + stop,
      subject: id,
    });
}
