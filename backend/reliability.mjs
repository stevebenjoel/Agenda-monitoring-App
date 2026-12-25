import { probe, accessState } from "./openai.mjs";
import { randomUUID } from "node:crypto";
import { controls, switchboard, iso, key } from "./spending.mjs";
import { notify } from "./notifications.mjs";
import { build } from "./worker-build.mjs";

const pending = "Worker deployment pending";
export function deploymentReminder(status) {
  return status === pending
    ? "The website has been updated. Deploy the private AU55 worker in Coolify using the same release (" +
        build +
        "). Check Research Director → Operations for Matching before starting a pilot."
    : undefined;
}
export function deploymentStatus(workers, now) {
  const active = workers.filter(
    (w) =>
      w.status !== "Stopped" &&
      Date.parse(w.seen) <= now + 5000 &&
      now - Date.parse(w.seen) < 90000,
  );
  if (!active.length) return "No fresh worker heartbeat";
  if (active.length > 1) return "Multiple active workers";
  const worker = active[0];
  let actual;
  try {
    actual = JSON.parse(worker.limits).build;
  } catch {}
  if (!actual) return "Worker build unreported";
  if (worker.status === "Degraded") return "Worker degraded";
  if (actual !== build) {
    const release = /^(\d+)\.(\d+)-[a-f0-9]{12}(?:@[a-f0-9]{7,12})?$/i;
    const running = release.exec(actual),
      website = release.exec(build);
    if (
      running &&
      website &&
      (+running[1] < +website[1] ||
        (+running[1] === +website[1] && +running[2] <= +website[2]))
    )
      return pending;
    return "Worker and website builds differ";
  }
  return "Matching";
}
async function alertAdmins(t, ref, title, body, now, kind = "Alert") {
  for (const p of await t.list("profiles", { role: "Administrator" })) {
    if (!p.disabled && !p.removal)
      await notify(t, p.$id, ref, kind, title, body, "/admin", now);
  }
}
// The web process detects missing and obsolete workers even if they cannot report their own version.
export async function deploymentTick(db, now = Date.now()) {
  const status = deploymentStatus(
    await db.list("workers", {}, 20, "seen"),
    now,
  );
  await db.transaction(async (t) => {
    const prior = await t.get("deploymentSignals", "au55");
    if (prior?.status === status && prior.expected === build) return;
    const revision = (prior?.revision || 0) + 1;
    const ref = key("deployment", revision);
    await t.add("events", ref, {
      subject: "au55",
      actor: "system",
      action: status,
    });
    await t[prior ? "patch" : "add"]("deploymentSignals", "au55", {
      status,
      checked: iso(now),
      revision,
      expected: build,
    });
    if (
      status === pending ||
      (status === "Matching" && prior?.status === pending)
    ) {
      await alertAdmins(
        t,
        ref,
        status === pending
          ? "Next step · Deploy the AU55 worker"
          : "AU55 deployment complete",
        deploymentReminder(status) ??
          "The AU55 worker and website now match " + build + ".",
        now,
        "Deployment",
      );
      return;
    }
    if (status !== "Matching" || (prior && prior.status !== "Matching"))
      await alertAdmins(
        t,
        ref,
        "AU55 deployment · " + status,
        "Expected " +
          build +
          ". Check Research Director → Operations before authorizing paid research.",
        now,
      );
  });
}
export const router = (s) =>
  s?.url && new URL(s.url).origin === "https://openrouter.ai";
const empty = (now, timeout) => ({
  state: "Unchecked",
  account: "-",
  headroom: "0",
  remaining: "-",
  until: iso(now),
  failures: 0,
  timeout,
  checked: iso(now),
});
async function saveHealth(t, old, h, halt, now) {
  await t[old ? "patch" : "add"]("aiHealth", "provider", h);
  if (!halt) return;
  const cfg = await controls(t);
  if (!cfg.paid) return;
  await switchboard(
    t,
    cfg,
    { paid: false },
    "worker",
    "AI stopped · " + h.state,
  );
}
async function metadata(path, settings, send) {
  const r = await send("https://openrouter.ai/api/v1/" + path, {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: { Authorization: "Bearer " + settings.secret },
  });
  if (!r.ok)
    throw Object.assign(Error("Credit check failed"), { status: r.status });
  return (await r.json()).data;
}
export async function checkCredits(db, settings, send, now, ceiling) {
  if (settings.policy?.direct) {
    const h = empty(now, settings.timeoutMs);
    let halt = false;
    try {
      await probe(settings, send);
      h.state = accessState(settings.policy);
    } catch (e) {
      h.state = [401, 403, 404].includes(e.status)
        ? "OpenAI model access denied"
        : "OpenAI access unavailable";
      halt = [401, 402, 403, 404].includes(e.status);
    }
    await db.transaction(async (t) => {
      const old = await t.get("aiHealth", "provider");
      if (old?.checked > h.checked) return;
      h.failures = old?.failures || 0;
      if (old?.until > h.until) h.until = old.until;
      // A new direct route must not inherit an existing paid authorization.
      const active = accessState(settings.policy);
      if (h.state === active && old?.state !== active) halt = true;
      await saveHealth(t, old, h, halt, now);
    });
    return;
  }
  if (!router(settings)) return;
  const h = empty(now, settings.timeoutMs || 45000);
  let halt = false;
  try {
    const [a, k] = await Promise.all(
      ["credits", "key"].map((path) => metadata(path, settings, send)),
    );
    if (
      !Number.isFinite(a?.total_credits) ||
      !Number.isFinite(a.total_usage) ||
      a.total_usage < 0 ||
      a.total_credits < 0
    )
      throw Error();
    const balance = a.total_credits - a.total_usage;
    h.account = String(balance);
    const uncapped = k?.limit === null && k.limit_remaining === null;
    if (
      !uncapped &&
      (!Number.isFinite(k?.limit_remaining) || !Number.isFinite(k.limit))
    )
      throw Error();
    h.remaining = uncapped ? "Uncapped" : String(k.limit_remaining);
    h.headroom = String(
      Math.max(
        0,
        Math.floor(
          1e6 * Math.min(balance, uncapped ? balance : k.limit_remaining),
        ),
      ),
    );
    const needed = Math.max(1, ceiling ?? settings.policy.ceiling);
    h.state =
      balance * 1e6 < needed
        ? "Insufficient account credit"
        : !uncapped && k.limit_remaining * 1e6 < needed
          ? "Insufficient key allowance"
          : "Ready";
    halt = h.state !== "Ready";
  } catch (e) {
    h.state =
      e.status === 401
        ? "Credit check authentication failed"
        : e.status === 403
          ? "Credit access denied"
          : e.status === 402
            ? "Insufficient account credit"
            : "Credit check unavailable";
    halt = [401, 402, 403].includes(e.status);
  }
  await db.transaction(async (t) => {
    const old = await t.get("aiHealth", "provider");
    if (old?.checked > h.checked) return;
    h.failures = old?.failures || 0;
    if (old?.until > h.until) h.until = old.until;
    await saveHealth(t, old, h, halt, now);
  });
}
export async function observe(db, s, incident, now) {
  await db.transaction(async (t) => {
    const old = await t.get("aiHealth", "provider");
    const h = old
      ? Object.fromEntries(Object.keys(empty(now, 0)).map((k) => [k, old[k]]))
      : empty(now, s.timeoutMs || 45000);
    if (!incident) {
      if (old?.failures) await t.patch("aiHealth", "provider", { failures: 0 });
      return;
    }
    h.failures++;
    const halt =
      incident.category === "Insufficient quota" ||
      [401, 402, 403].includes(incident.status) ||
      h.failures >= 3;
    const backoff = Math.max(
      incident.retryMs || 0,
      incident.status === 429
        ? 60000
        : Math.min(300000, 15000 * 2 ** Math.min(5, h.failures - 1)),
    );
    h.until = iso(Math.max(Date.parse(h.until), now + backoff));
    if (halt) h.state = incident.category;
    await t.add("aiIncidents", randomUUID(), {
      job: incident.job,
      at: iso(now),
      category: incident.category,
      status: incident.status,
      elapsed: incident.elapsed,
      model: s.policy.model,
      action: halt
        ? "Paid AI stopped"
        : incident.safe
          ? "Connection failed"
          : "Review usage",
    });
    await saveHealth(t, old, h, halt, now);
  });
}
export function guarded(settings, db, clock) {
  return (
    settings && {
      ...settings,
      observe: (incident) => observe(db, settings, incident, clock()),
    }
  );
}
