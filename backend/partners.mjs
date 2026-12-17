import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { countries } from "../src/atlasData.ts";
import { Failure, event } from "./administration.mjs";
import { key, iso, day } from "./spending.mjs";

const partners = {
  peace: ["Community Peace Monitor", "verifiedPeaceProjects"],
  pacsm: ["PAC-SM", "smesSupported"],
  contexim: ["Contexim Global Trade", "exportersSupported"],
  youth: ["YES I CAN", "youthTrained"],
  education: ["Agenda 2063 Orientation App", "learnersReached"],
  conference: ["Africa Unite Conference", "eventsHeld"],
  radio: ["Agenda 2063 Radio", "approvedBroadcasts"],
};
export function partnerSecrets(env, allowed, reserved) {
  const out = {};
  for (const id of Object.keys(partners)) {
    const name = "PARTNER_" + id.toUpperCase() + "_SECRET",
      value = env[name]?.trim();
    if (!value) continue;
    if (
      !allowed ||
      !/^[a-f0-9]{64}$/.test(value) ||
      [...reserved, ...Object.values(out)].includes(value)
    )
      throw Error("Invalid or reused " + name);
    out[id] = value;
  }
  return out;
}
export async function adapters(db, secrets) {
  const settings = await db.list("partnerSettings");
  return Object.entries(partners).map(([id, [name, metric]]) => {
    const r = settings.find((s) => s.$id === id);
    return {
      id,
      name,
      metric,
      configured: !!secrets?.[id],
      enabled: r?.enabled ?? false,
      version: r?.version ?? 0,
    };
  });
}
export async function switchPartner(t, a, x, secrets) {
  const { id, enabled } = x;
  if (
    typeof id !== "string" ||
    !Object.hasOwn(partners, id) ||
    typeof enabled !== "boolean" ||
    (enabled && (!secrets?.[id] || x.consent !== true))
  )
    throw new Failure(
      422,
      "Configure a dedicated secret and confirm data sharing approval.",
    );
  const prior = await t.get("partnerSettings", id);
  if (x.version !== (prior?.version ?? 0))
    throw new Failure(409, "Refresh partner settings.");
  const row = { enabled, version: x.version + 1 };
  await t.add("events", key("partner", id, row.version), {
    actor: a.account,
    subject: id,
    action: enabled ? "Approved partner feed" : "Disabled partner feed",
  });
  if (prior) await t.patch("partnerSettings", id, row);
  else await t.add("partnerSettings", id, row);
}
export async function receive(db, secrets, id, headers, raw, now) {
  const secret = secrets?.[id];
  if (!Object.hasOwn(partners, id) || !secret)
    throw new Failure(503, "Feed offline.");
  const ts = headers["x-agenda-timestamp"],
    sig = headers["x-agenda-signature"];
  if (
    !/^\d{10}$/.test(ts) ||
    Math.abs(now / 1000 - Number(ts)) > 300 ||
    !/^[a-f0-9]{64}$/.test(sig) ||
    !timingSafeEqual(
      Buffer.from(sig, "hex"),
      createHmac("sha256", Buffer.from(secret, "hex"))
        .update(id + "." + ts + ".")
        .update(raw)
        .digest(),
    )
  )
    throw new Failure(401, "Invalid partner signature.");
  let x;
  try {
    x = JSON.parse(raw.toString("utf8"));
  } catch {}
  if (
    !x ||
    Object.keys(x).sort().join() !==
      "country,eventId,metric,total,verified,year" ||
    typeof x.eventId !== "string" ||
    !/^[-a-zA-Z0-9_]{8,64}$/.test(x.eventId) ||
    x.verified !== true ||
    !countries.some((c) => c.code === x.country) ||
    x.metric !== partners[id][1] ||
    !Number.isInteger(x.year) ||
    x.year < 2013 ||
    x.year > new Date(now).getUTCFullYear() ||
    !Number.isInteger(x.total) ||
    x.total < 0 ||
    x.total > 1e9
  )
    throw new Failure(
      422,
      "Only verified national annual counts are accepted.",
    );
  return db.transaction(async (t) => {
    if (!(await t.get("partnerSettings", id))?.enabled)
      throw new Failure(403, "Feed disabled.");
    const rowId = key("aggregate", id, x.eventId),
      prior = await t.get("partnerImports", rowId),
      digest = createHash("sha256").update(raw).digest("hex");
    if (prior) {
      if (prior.digest !== digest)
        throw new Failure(409, "Event already recorded.");
      return { duplicate: true };
    }
    const period = day(now),
      n = await t.count("partnerImports", { partner: id, period });
    if (n >= 100) throw new Failure(429, "Daily feed limit reached.");
    await t.add("partnerImports", rowId, {
      ...x,
      partner: id,
      digest,
      received: iso(now),
      period,
      slot: key(id, period, n),
    });
    await event(t, "partner-" + id, "Received private aggregate", rowId);
    return { duplicate: false };
  });
}
