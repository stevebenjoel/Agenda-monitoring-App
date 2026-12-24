import { randomUUID } from "node:crypto";
import { build } from "./worker-build.mjs";
import { Failure } from "./administration.mjs";
import { controls, iso, key } from "./spending.mjs";
import { plan } from "./pilot-review.mjs";
import { scope, readiness, scan, inspectStory } from "./preflight-news.mjs";
import { fullId } from "./news-projects.mjs";

const day = 86400000;
const valid = (run, fingerprint, now) =>
  run?.state === "Active" &&
  run.release === build &&
  run.scope === fingerprint &&
  run.expires > iso(now);
async function current(db, now) {
  const live = (await db.list("workers", {}, 20, "seen")).filter(
    (w) => w.status !== "Stopped" && Math.abs(now - Date.parse(w.seen)) < 90000,
  );
  if (live.length !== 1 || !["Idle", "Processing"].includes(live[0].status))
    return;
  const worker = JSON.parse(live[0].limits);
  if (worker.build === build && worker.scope) return worker;
}
function requireState(ok, message) {
  if (!ok) throw new Failure(409, message);
}
export async function command(t, actor, x, now) {
  if (!actor.permissions.includes("manage") || x.consent !== true)
    throw new Failure(403, "Administrator confirmation required.");
  const stop = x.action === "newsStopRun";
  const kind = stop
    ? x.kind
    : x.action === "newsStartPreview"
      ? "Preview"
      : "Pilot";
  requireState(["Pilot", "Preview"].includes(kind), "Choose a research run.");
  const previous = await t.get("researchRuns", kind);
  requireState(
    (previous?.token || "-") === x.token,
    "Reload batch to check the latest run.",
  );
  if (stop) {
    requireState(previous?.state === "Active", "Run already stopped.");
    await t.patch("researchRuns", kind, { state: "Stopped" });
    return t.add("events", key("stop-run", previous.token), {
      actor: actor.account,
      subject: previous.token,
      action: "Stopped " + kind,
    });
  }
  const gate = await controls(t),
    agent = await current(t, now);
  requireState(
    !gate.paused && !gate.paid && agent && agent.scope === x.scope,
    "Require one matching worker, collection on and paid AI off.",
  );
  requireState(
    !(
      valid(previous, agent.scope, now) &&
      !(kind === "Preview" && previous.used >= previous.maximum)
    ),
    "Stop the active run first.",
  );
  const preview = kind === "Preview";
  requireState(
    agent.providers.includes("Original " + (preview ? "preview" : "pilot")),
    "Check the worker mode.",
  );
  const maximum = preview ? x.maximum : 100;
  requireState(
    [5, 10, 25, 100].includes(maximum),
    "Choose 5, 10, 25 or 100 checks.",
  );
  let estimate = 0;
  if (!preview) {
    const jobs = await t.list("fullResearch", { batch: "Pilot" }, 101);
    const pending = jobs.filter((j) =>
      ["Queued", "Retry", "Fetching", "Running"].includes(j.state),
    ).length;
    const grants = await t.list("publisherRights");
    const { ready } = await readiness(t, agent.scope, now, grants, true);
    requireState(
      jobs.length <= 100 &&
        jobs.length + ready.length >= 100 &&
        jobs.length - pending < 100,
      "Review the eligible pool and outstanding pilot jobs.",
    );
    const p = agent.policy;
    requireState(
      p &&
        [
          p.input,
          p.output,
          p.calls,
          p.perUser,
          p.daily,
          p.monthly,
          p.perRun,
        ].every((v) => Number.isFinite(v) && v > 0),
      "Check pricing and limits.",
    );
    // Include outstanding work in the cost check without counting queued articles twice.
    const review = await plan(
      t,
      agent,
      gate,
      true,
      "pilot",
      ready.concat(
        jobs.filter((j) =>
          ["Queued", "Retry", "Fetching", "Running"].includes(j.state),
        ),
      ),
      jobs.length - pending,
      now,
      true,
    );
    const blockers = review.blockers.filter((s) => s !== "Paid AI disabled");
    requireState(
      !blockers.length && review.cost?.projected > 0,
      blockers.join(". ") || "Budget unavailable.",
    );
    estimate = review.cost.projected;
  }
  const token = randomUUID();
  const run = {
    token,
    scope: agent.scope,
    release: build,
    actor: actor.account,
    started: iso(now),
    expires: iso(now + day),
    state: "Active",
    maximum,
    used: 0,
    estimate,
  };
  await t[previous ? "patch" : "add"]("researchRuns", kind, run);
  await t.add("events", key("start-run", token), {
    actor: actor.account,
    subject: token,
    action: preview
      ? "Started preview of " + maximum
      : "Authorized pilot within limits " + estimate + " micro USD",
  });
}
export async function authorized(db, cfg, now, batch = "Pilot") {
  if (!["pilot", "backlog"].includes(cfg.mode)) return false;
  const fingerprint = scope(cfg);
  if (batch === "Backlog") {
    if (
      cfg.mode !== "backlog" ||
      !(await db.get("events", key("accept-pilot", "v1")))
    )
      return false;
  } else if (!valid(await db.get("researchRuns", "Pilot"), fingerprint, now))
    return false;
  const worker = await current(db, now);
  return (
    worker?.scope === fingerprint &&
    worker.providers.includes("Original " + cfg.mode)
  );
}
export async function previewTick(db, cfg, clock, order) {
  const now = clock(),
    fingerprint = scope(cfg);
  const run = await db.get("researchRuns", "Preview");
  if (
    !valid(run, fingerprint, now) ||
    run.used >= run.maximum ||
    now < cfg.defer
  )
    return;
  const agent = await current(db, now);
  if (
    agent?.scope !== fingerprint ||
    !agent.providers.includes("Original preview")
  )
    return;
  if (cfg.session !== run.token)
    Object.assign(cfg, {
      session: run.token,
      page: [],
      cursor: undefined,
      scan: 0,
    });
  const check = async (s, prior) => {
    const id = key(run.token, fullId(s)),
      host =
        new URL(s.url).hostname === "news.google.com"
          ? new URL(s.publisherUrl).hostname
          : new URL(s.url).hostname;
    const pace = await db.get("publisherPace", key("pace", host));
    if (pace?.nextRead > iso(clock())) {
      cfg.page.unshift([s, prior]);
      cfg.defer = Date.parse(pace.nextRead);
      return;
    }
    const claim = await db.transaction(async (t) => {
      const active = await t.get("researchRuns", "Preview"),
        gate = await controls(t);
      if (
        !valid(active, fingerprint, clock()) ||
        active.token !== run.token ||
        gate.paid ||
        gate.paused ||
        active.used >= active.maximum ||
        (await t.get("previewSamples", id))
      )
        return;
      // Claim before any network access. An interrupted read still consumes a slot.
      await t.add("previewSamples", id, {
        run: run.token,
        story: s.$id,
        host,
        country: s.country,
        outcome: "Pending",
        size: 0,
        credit: "Unchecked",
        checked: iso(clock()),
      });
      await t.patch("researchRuns", "Preview", { used: active.used + 1 });
      return true;
    });
    if (!claim) return;
    const checked = {
      ...cfg,
      read: async (...args) => {
        const active = await db.get("researchRuns", "Preview"),
          gate = await controls(db);
        if (
          gate.paid ||
          gate.paused ||
          active?.token !== run.token ||
          !valid(active, fingerprint, clock())
        )
          throw Error("Preview stopped");
        return cfg.read(...args);
      },
    };
    const outcome = await inspectStory(db, checked, s, clock(), prior);
    const record = await db.get("articleChecks", fullId(s));
    const credit = await db.get("articleCredits", fullId(s));
    const cache =
      outcome === "Eligible" && record
        ? await db.get("researchCache", key("article-v1", record.url, s.digest))
        : null;
    await db.transaction(async (t) => {
      await t.patch("previewSamples", id, {
        outcome,
        size: cache ? Buffer.byteLength(cache.content) : 0,
        credit:
          outcome === "Attribution incomplete"
            ? "Incomplete"
            : outcome === "Eligible" && credit?.url === record?.url
              ? "Credit saved"
              : "Unchecked",
      });
      const active = await t.get("researchRuns", "Preview");
      if (
        active?.token === run.token &&
        active.state === "Active" &&
        active.used >= active.maximum
      )
        await t.patch("researchRuns", "Preview", { state: "Complete" });
    });
  };
  await scan(db, cfg, now, order, check);
  if (!cfg.page?.length && !cfg.cursor)
    await db.transaction(async (t) => {
      const active = await t.get("researchRuns", "Preview");
      if (active?.token === run.token && active.state === "Active")
        await t.patch("researchRuns", "Preview", { state: "Exhausted" });
    });
}
export async function supervision(db, agent, now) {
  const result = {};
  for (const kind of ["Preview", "Pilot"]) {
    const run = await db.get("researchRuns", kind);
    if (!run) continue;
    const { token, maximum, used, started, expires, estimate } = run;
    const state =
      run.state !== "Active"
        ? run.state
        : expires <= iso(now)
          ? "Expired"
          : !valid(run, agent?.scope, now)
            ? "Scope changed"
            : kind === "Preview" && used >= maximum
              ? "Limit reached"
              : "Active";
    result[kind] = { token, maximum, used, started, expires, state, estimate };
    if (kind === "Preview")
      result.samples = (
        await db.list("previewSamples", { run: token }, 100)
      ).map(({ host, country, size, credit, outcome }) => ({
        host,
        country,
        size,
        credit,
        outcome,
      }));
  }
  return { ...result, scope: agent?.scope };
}
