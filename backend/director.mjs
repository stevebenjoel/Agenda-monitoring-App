import { archiveTick } from "./metadata-archive.mjs";
import { deskTick } from "./desk-worker.mjs";
import { enabled, configure } from "./economy.mjs";
import { registryTick } from "./registry.mjs";
import { dispatchTick } from "./dispatches.mjs";
import { briefingTick } from "./outlook.mjs";
import { randomUUID } from "node:crypto";
import { newsCommand, newsTick } from "./news.mjs";
import { corroborationTick } from "./corroboration.mjs";
import { analysisTick, backlogTick, localTick } from "./news-analysis.mjs";
import { tavilyTick } from "./tavily.mjs";
import { publicationTick } from "./publications.mjs";
import { notificationTick, notify } from "./notifications.mjs";
import { release } from "./public.mjs";
import { questionTick } from "./questions.mjs";
import { feedbackTick } from "./feedback.mjs";
import { surveyTick } from "./survey-worker.mjs";
import atlas from "../src/atlas.json" with { type: "json" };
import {
  decide,
  discover,
  intelligence,
  decode,
  intact,
  active,
  profiles,
} from "./discovery.mjs";
import { attach, report, library } from "./briefs.mjs";
import {
  design,
  lookup,
  verify,
  online,
  metrics,
  registry,
} from "./intelligence.mjs";
import {
  key,
  iso,
  controls,
  switchboard,
  windows,
  reserve,
  settle,
  infer,
} from "./spending.mjs";
const never = "9999-12-31T23:59:59.999Z";
const interval = 86400000;
const running = ["Queued", "Running", "Retry"];
const permitted = (p) =>
  p && !p.disabled && ["Administrator", "Researcher"].includes(p.role);
const brief = (j) => JSON.parse(j.checkpoint);
function validate(ok) {
  if (!ok)
    throw Object.assign(Error("Invalid research action"), { director: true });
}
export function options(x) {
  const country = x.country || "",
    metric = x.metric || "",
    days = Number(x.days || 0);
  validate(
    [0, 1, 7, 30].includes(days) &&
      (!metric || metrics.some((v) => v.code === metric)) &&
      atlas.countries.some(
        (c) => c.region === x.region && (!country || country === c.code),
      ),
  );
  return {
    country,
    metric,
    days,
    ai: x.ai === true,
    external: x.external === true,
    discovery: x.discovery === true,
  };
}
const clean = (m) => ({
  objective: m.objective,
  actor: m.actor,
  period: m.period,
  region: m.region,
  depth: m.depth,
  cap: m.cap,
});
export async function enqueue(t, id, m, opt, at, legacy = false) {
  if (legacy) await t.patch("missions", id, { state: "Queued" });
  else await t.add("missions", id, { ...clean(m), state: "Queued" });
  await t.add("jobs", id, {
    actor: m.actor,
    state: "Queued",
    stage: "Plan",
    wake: iso(at),
    deadline: iso(at + 3600000),
    lease: "-",
    version: 0,
    retries: 0,
    attempts: 0,
    options: JSON.stringify(opt),
    checkpoint: "{}",
  });
  if (opt.days)
    await t.add("schedules", id, {
      actor: m.actor,
      template: id,
      days: opt.days,
      nextRun: iso(at + opt.days * interval),
      active: true,
      version: 0,
    });
}
async function transition(t, j, patch, actor, action) {
  await t.add("events", key("job", j.$id, j.version), {
    actor,
    subject: j.$id,
    action,
  });
  await t.patch("jobs", j.$id, { ...patch, version: j.version + 1 });
  if (patch.state && patch.state !== j.state)
    await t.patch("missions", j.$id, { state: patch.state });
  if (
    patch.state !== j.state &&
    ["Failed", "Blocked", "Expired", "Review required", "Reviewed"].includes(
      patch.state,
    )
  )
    await notify(
      t,
      j.actor,
      j.$id + "-" + j.version,
      "Research",
      "Research · " + patch.state,
      "A research mission has changed status. Review its current record in Research Director.",
      "/admin",
    );
}
async function scheduleChange(t, row, patch, actor, action) {
  await t.add("events", key("schedule", row.$id, row.version), {
    actor,
    subject: row.$id,
    action,
  });
  await t.patch("schedules", row.$id, { ...patch, version: row.version + 1 });
}
export async function command(t, actor, x, now) {
  if (typeof x.action === "string" && x.action.startsWith("cost"))
    return configure(t, actor, x, now);
  if (typeof x.action === "string" && x.action.startsWith("news"))
    return newsCommand(t, actor, x, now);
  const { account, permissions } = actor;
  const admin = permissions.includes("manage"),
    manage = (o) =>
      admin || (permissions.includes("research") && o.actor === account);
  if (x.action === "pauseAll" || x.action === "ai") {
    validate(admin && typeof x.value === "boolean");
    const cfg = await controls(t);
    if (x.action === "ai") {
      const kind = x.value ? "Preview" : "Pilot";
      const run = await t.get("researchRuns", kind);
      if (run?.state === "Active")
        await t.patch("researchRuns", kind, { state: "Stopped" });
    }
    await switchboard(
      t,
      cfg,
      x.action === "ai" ? { paid: x.value } : { paused: x.value },
      account,
      x.action + " " + x.value,
    );
    return;
  }
  validate(typeof x.id === "string" && /^[a-zA-Z0-9_-]{1,36}$/.test(x.id));
  if (x.action === "evidence") return decide(t, actor, x, now);
  if (["publishSource", "withdrawSource"].includes(x.action))
    return release(t, actor, x, now);
  if (x.action === "reconcile") {
    validate(admin && x.consent === true);
    const c = await t.get("charges", x.id),
      j =
        (await t.get("jobs", x.id)) ??
        (await t.get("surveys", x.id)) ??
        (await t.get("questions", x.id)) ??
        (await t.get("newsAnalyses", x.id)) ??
        (await t.get("fullResearch", x.id)) ??
        (await t.get("intelligenceTasks", x.id));
    validate(
      c?.state === "Reserved" &&
        j &&
        !(j.state === "Running" && j.wake > iso(now)) &&
        Number.isInteger(x.amount) &&
        x.amount >= 0 &&
        (x.amount <= c.ceiling || (c.actor === "news-desk" && x.amount <= 1e9)),
    );
    if (x.recover === true) {
      validate(
        c.actor === "news-desk" &&
          x.amount === 0 &&
          x.noGeneration === true &&
          !/^gen-/i.test(x.reference) &&
          j.state === "Interrupted" &&
          x.dispatched === (c.$updatedAt || c.$createdAt),
      );
      const receipt = await t.get("providerReceipts", x.id);
      validate(
        !receipt ||
          receipt.state === "Requeued" ||
          (receipt.state === "Unmatched" && receipt.reference !== x.reference),
      );
      await confirmReceipt(t, x, account, now);
      await recover(t, j, c, account, x.reference, j.reason, now);
      return;
    }
    if (c.actor === "news-desk") await confirmReceipt(t, x, account, now);
    await settle(t, x.id, { cost: x.amount, input: 0, output: 0 }, account);
    await t.add("events", randomUUID(), {
      actor: account,
      subject: x.id,
      action: "Confirmed AI charge " + x.amount + " micro USD",
    });
    return;
  }
  if (x.action === "schedule") {
    const row = await t.get("schedules", x.id);
    validate(
      row &&
        manage(row) &&
        typeof x.value === "boolean" &&
        x.value !== row.active,
    );
    await scheduleChange(
      t,
      row,
      {
        active: x.value,
        nextRun: x.value ? iso(now + row.days * interval) : never,
      },
      account,
      x.value ? "Schedule resumed" : "Schedule stopped",
    );
    return;
  }
  const j = await t.get("jobs", x.id);
  validate(j);
  let patch;
  if (x.action === "review") {
    validate(
      permissions.includes("review") &&
        j.actor !== account &&
        j.state === "Review required" &&
        typeof x.note === "string" &&
        x.note.trim().length >= 8 &&
        x.note.length <= 400,
    );
    const draft = { id: j.$id, cp: brief(j), stage: j.stage };
    await library(t, [draft]);
    validate(!draft.stale);
    patch = {
      state: "Reviewed",
      checkpoint: JSON.stringify({
        ...brief(j),
        review: { by: account, at: iso(now), note: x.note.trim() },
      }),
    };
  } else {
    validate(manage(j));
    if (x.action === "pause" && running.includes(j.state))
      patch = { state: "Paused", wake: never, lease: "-" };
    if (x.action === "cancel" && [...running, "Paused"].includes(j.state))
      patch = { state: "Cancelled", wake: never, lease: "-" };
    if (
      x.action === "resume" &&
      ["Paused", "Failed", "Expired"].includes(j.state)
    )
      patch = {
        state: "Queued",
        lease: "-",
        wake: iso(now),
        deadline: iso(now + 3600000),
        attempts: 0,
      };
  }
  validate(patch);
  await transition(t, j, patch, account, x.action);
}
async function schedule(db, now) {
  const [s] = await db.due("schedules", "nextRun", iso(now), 1);
  if (!s) return;
  await db.transaction(async (t) => {
    const r = await t.get("schedules", s.$id);
    if (
      !r?.active ||
      r.version !== s.version ||
      r.nextRun > iso(now) ||
      (await controls(t)).paused
    )
      return;
    const template = await t.get("missions", r.template),
      job = await t.get("jobs", r.template);
    if (!template || !job || !permitted(await t.get("profiles", r.actor))) {
      await scheduleChange(
        t,
        r,
        { active: false, nextRun: never },
        "scheduler",
        "Schedule blocked",
      );
      return;
    }
    const start = Date.parse(r.nextRun),
      every = r.days * interval,
      nextRun = iso(start + (Math.floor((now - start) / every) + 1) * every);
    const id = key("scheduled", r.$id, r.nextRun);
    await enqueue(
      t,
      id,
      template,
      { ...JSON.parse(job.options), days: 0, parent: r.template },
      now,
    );
    await scheduleChange(t, r, { nextRun }, "scheduler", "Created " + id);
  });
}
async function claim(db, id, at, settings) {
  return db.transaction(async (t) => {
    const j = await t.get("jobs", id);
    if (
      !j ||
      !running.includes(j.state) ||
      j.wake > iso(at) ||
      (await controls(t)).paused
    )
      return null;
    const m = await t.get("missions", id);
    let stop;
    if (!permitted(await t.get("profiles", j.actor))) stop = "Blocked";
    else if (j.deadline <= iso(at)) stop = "Expired";
    else if (j.attempts >= 3) stop = "Failed";
    else if (
      (brief(j).used || 0) + (j.stage === "Discovery" ? 4 : 1) > m.cap &&
      ["Snapshot", "Registry", "Connector", "Discovery"].includes(j.stage)
    )
      stop = "Budget exhausted";
    if (stop) {
      await transition(
        t,
        j,
        { wake: never, lease: "-", state: stop },
        "worker",
        stop,
      );
      return null;
    }
    const opt = JSON.parse(j.options),
      cp = brief(j),
      lease = randomUUID();
    const dispatch =
      j.stage === "Synthesis" &&
      opt.ai &&
      (cp.summary.findings.length || cp.institutions?.count)
        ? await reserve(t, j, at, settings?.policy)
        : null;
    if (["Snapshot", "Registry", "Connector"].includes(j.stage))
      cp.used = (cp.used || 0) + 1;
    if (j.stage === "Discovery") cp.used = (cp.used || 0) + 4;
    await transition(
      t,
      j,
      {
        state: "Running",
        lease,
        wake: iso(at + 90000),
        attempts: j.attempts + 1,
        checkpoint: JSON.stringify(cp),
      },
      "worker",
      "Claimed " + j.stage,
    );
    return { j, m, opt, cp, lease, dispatch };
  });
}
import { recover } from "./news-recovery.mjs";
import { receiptTick, confirmReceipt } from "./receipts.mjs";
import { scope as articleScope } from "./preflight-news.mjs";
import {
  guarded,
  checkCredits,
  deploymentReminder,
  deploymentStatus,
} from "./reliability.mjs";
import { build } from "./worker-build.mjs";
import { researchTick } from "./full-research.mjs";
import { requestTick } from "./retrieval.mjs";
export function director(
  db,
  {
    clock = Date.now,
    settings = null,
    email = null,
    storage = null,
    providers = [],
    catalogue = null,
    news = null,
    tavily = null,
    registry: indicatorConfig = null,
    analysis = null,
    full = null,
    send = fetch,
    agent = randomUUID(),
    deskEnabled = false,
  } = {},
) {
  const reports = settings?.reportPolicy
    ? guarded({ ...settings, policy: settings.reportPolicy }, db, clock)
    : null;
  settings = guarded(settings, db, clock);
  const reportSettings = reports ?? settings;
  analysis = guarded(analysis, db, clock);
  full = guarded(full, db, clock);
  let nextCredit = 0;
  const sweep = { next: 0 };
  const localCursor = {};
  let registered = false;
  let failures = 0,
    nextReceipt = 0,
    nextArchive = 0,
    nextNews = 0,
    nextTavily = 0,
    lastBeat = 0;
  const policy = settings?.policy;
  async function heartbeat(status, current = "-", force = false) {
    const now = clock();
    if (!force && lastBeat && now - lastBeat < 20000) return;
    const row = {
      seen: iso(now),
      status,
      current,
      errors: failures,
      limits: JSON.stringify({
        build,
        ...(full ? { scope: articleScope(full) } : {}),
        policy: policy ?? null,
        ...(analysis?.wait?.until > now
          ? {
              newsWait: {
                limit: analysis.wait.limit,
                until: iso(analysis.wait.until),
              },
            }
          : {}),
        ...(sweep.summary ? { screen: sweep.summary } : {}),
        ...(indicatorConfig?.bulk
          ? {
              wdi: indicatorConfig.bulk.pending
                ? "Downloading archive"
                : indicatorConfig.bulk.failed
                  ? "Archive retry pending"
                  : indicatorConfig.bulk.archive
                    ? "Bulk " + indicatorConfig.bulk.archive.release
                    : "API",
            }
          : {}),
        email: !!email,
        providers: [
          ...providers,
          ...(catalogue ? ["Catalogue"] : []),
          ...(news ? ["News"] : []),
          ...(tavily ? ["Tavily"] : []),
          ...(indicatorConfig ? ["Indicator registry"] : []),
          ...(analysis ? ["News AI"] : []),
          ...(full ? ["Original " + full.mode] : []),
        ],
      }),
    };
    if (await db.get("workers", agent)) await db.patch("workers", agent, row);
    else await db.add("workers", agent, row);
    lastBeat = now;
  }
  async function work(id) {
    const task = await claim(db, id, clock(), reportSettings);
    if (!task) return;
    const { j, m, opt, lease, dispatch } = task;
    let cp = task.cp,
      stage = j.stage,
      meter,
      leads = [],
      draft,
      failed = false;
    try {
      if (stage === "Plan") {
        cp = design(m, opt);
        stage = "Snapshot";
      } else if (stage === "Snapshot") {
        cp.refs = await lookup(cp, db);
        stage = "Registry";
      } else if (stage === "Registry") {
        cp.refs.push(...(await registry(db, cp)));
        const enabled =
          cp.remote && opt.external && providers.includes(cp.remote);
        cp.connector = enabled
          ? "Pending"
          : opt.external
            ? "Not authorized or out of scope"
            : "Off";
        stage = enabled
          ? "Connector"
          : opt.discovery
            ? "Discovery"
            : "Verification";
      } else if (stage === "Connector") {
        if (providers.includes(cp.remote) && opt.external) {
          cp.refs.push(await online(cp, send));
          cp.connector = "Checked";
        } else cp.connector = "Disabled before retrieval";
        stage = opt.discovery ? "Discovery" : "Verification";
      } else if (stage === "Discovery") {
        if (opt.discovery) {
          const result = await discover(db, cp, catalogue, send, j, clock());
          cp.discovery = result.status;
          cp.used -= 4 - result.calls;
          leads = result.leads;
        } else cp.discovery = "Insufficient retrieval budget";
        stage = "Verification";
      } else if (stage === "Verification") {
        const registered = cp.refs.find((r) => r.id === "registry");
        if (registered) {
          const source = await db.get("sources", registered.source);
          if (source?.state !== "Allowed" || source.digest !== registered.hash)
            cp.refs = cp.refs.filter((r) => r !== registered);
        }
        cp.summary = verify(cp);
        attach(cp, await intelligence(db, cp));
        stage = "Synthesis";
      } else if (stage === "Synthesis") {
        const records = await intelligence(db, cp);
        attach(cp, records);
        const existing = cp.refs.find((r) => r.id === "registry");
        if (existing) {
          const current = (await registry(db, cp))[0];
          if (
            !current ||
            current.hash !== existing.hash ||
            current.value !== existing.value ||
            current.url !== existing.url
          ) {
            cp.refs = cp.refs.filter((r) => r !== existing);
            cp.summary = verify(cp);
          }
        }
        cp.ai =
          dispatch ?? (opt.ai ? "No usable observations" : "Not requested");
        if (dispatch === "Reserved") {
          try {
            const cfg = await controls(db);
            const current = await db.get("jobs", id);
            if (
              (!cp.institutions.count && !cp.summary.findings.length) ||
              !cfg.paid ||
              !(await enabled(db, "reports")) ||
              cfg.paused ||
              current.lease !== lease ||
              current.wake <= iso(clock()) ||
              current.deadline <= iso(clock())
            ) {
              meter = { cost: 0, input: 0, output: 0 };
              cp.ai = "Stopped before dispatch";
            } else {
              const result = await infer(cp, reportSettings, send);
              meter = result.meter;
              cp.ai = result.suggestion ? "Applied" : "Rejected output";
              if (result.suggestion) cp.suggestion = result.suggestion;
            }
          } catch {
            cp.ai = "Unconfirmed usage · reservation retained";
          }
        }
        draft = report(cp, records, id, clock());
        stage = "Review";
      } else throw Error("Unknown step");
    } catch {
      failed = true;
    }
    return db.transaction(async (t) => {
      const latest = await t.get("jobs", id),
        now = clock();
      if (meter)
        await settle(t, id, meter, "worker", false, cp?.ai === "Applied");
      if (latest.lease !== lease || latest.state !== "Running") return;
      const expired = latest.deadline <= iso(now);
      if (!failed && !expired) {
        for (const lead of leads)
          if (!(await t.get("leads", lead.id)))
            await t.add("leads", lead.id, lead.data);
        if (draft) await t.add("briefs", id, draft);
      }
      const state = expired
        ? "Expired"
        : failed
          ? latest.attempts >= 3
            ? "Failed"
            : "Retry"
          : stage === "Review"
            ? "Review required"
            : "Queued";
      const wait = failed ? Math.pow(2, latest.attempts) * 5000 : 0;
      await transition(
        t,
        latest,
        {
          state,
          lease: "-",
          wake: running.includes(state) ? iso(now + wait) : never,
          stage: expired || failed ? j.stage : stage,
          attempts: failed ? latest.attempts : 0,
          retries: latest.retries + (failed ? 1 : 0),
          checkpoint:
            failed || expired ? latest.checkpoint : JSON.stringify(cp),
        },
        "worker",
        j.stage + " · " + state,
      );
    });
  }
  async function tick() {
    const at = clock();
    try {
      const cfg = await controls(db);
      if (cfg.paused) {
        await heartbeat("Paused");
        return;
      }
      if (settings && at >= nextCredit) {
        await checkCredits(
          db,
          settings,
          send,
          at,
          full?.policy.ceiling ??
            analysis?.policy.ceiling ??
            settings.policy.ceiling,
        );
        nextCredit = at + 60000;
      }
      if (!registered && news?.bootstrap) {
        registered = await news.bootstrap(db, at);
        if (!registered) return;
      }
      await schedule(db, at);
      if(deskEnabled) await deskTick(db,indicatorConfig,clock);
      const [legacy] = await db.list(
        "missions",
        { state: "Awaiting worker" },
        1,
      );
      if (legacy)
        await db.transaction(async (t) => {
          if (!(await t.get("jobs", legacy.$id)))
            await enqueue(t, legacy.$id, legacy, options(legacy), at, true);
        });
      const [next] = await db.due("jobs", "wake", iso(at), 1);
      await heartbeat(next ? "Processing" : "Idle", next?.$id);
      if (next) await work(next.$id);
      await surveyTick(db, settings, send, clock);
      await feedbackTick(db, settings, send, clock);
      await questionTick(db, settings, send, clock);
      await dispatchTick(db, clock());
      await briefingTick(db, reportSettings, send, clock);
      await notificationTick(db, email, clock);
      if (storage) await publicationTick(db, storage, clock);
      if (news && clock() >= nextNews) {
        nextNews = clock() + 30000;
        await newsTick(db, news, clock(), full ? null : analysis);
      }
      if (tavily && clock() >= nextTavily) {
        nextTavily = clock() + 3600000;
        await tavilyTick(db, tavily, full ? null : analysis, send, clock());
      }
      if (settings && clock() >= nextReceipt) {
        nextReceipt = clock() + 30000;
        await receiptTick(db, settings, send, clock());
      }
      if (analysis) await localTick(db, analysis, localCursor, clock());
      if (full) await researchTick(db, full, send, clock);
      else if (analysis) {
        await backlogTick(db, analysis, clock());
        await analysisTick(db, analysis, send, clock);
      }
      if (indicatorConfig || news)
        await requestTick(db, indicatorConfig, news, clock());
      if (indicatorConfig) await registryTick(db, indicatorConfig, send, clock);
      if (news) await corroborationTick(db, sweep, clock());
      if (news && clock() >= nextArchive) {
        nextArchive = clock() + 30000;
        const priority = await archiveTick(db, news, clock());
        if (indicatorConfig && priority?.size) {
          indicatorConfig.priority ??= new Set();
          for (const code of priority) indicatorConfig.priority.add(code);
        }
      }
    } catch (e) {
      if (e.code === 409) return;
      failures++;
      await heartbeat("Degraded", "-", true).catch(() => {});
      throw e;
    }
  }
  return { tick, heartbeat, agent };
}

export async function monitor(db, actor, now = Date.now()) {
  const { account, permissions } = actor;
  const privileged =
    permissions.includes("manage") || permissions.includes("audit");
  const scope = permissions.includes("review") ? {} : { actor: account };
  const [cfg, workers, rows, charges, budgets, jobs, schedules, history] =
    await Promise.all([
      controls(db),
      db.list("workers", {}, 20, "seen"),
      Promise.all(
        [
          "Queued",
          "Running",
          "Retry",
          "Failed",
          "Expired",
          "Review required",
          "Blocked",
        ].map((s) => db.count("jobs", { state: s })),
      ),
      privileged ? db.list("charges", { state: "Reserved" }, 30) : [],
      windows(db, now, account),
      permissions.includes("research") || permissions.includes("review")
        ? db.list("jobs", scope, 50)
        : [],
      permissions.includes("research") ? db.list("schedules", scope, 50) : [],
      privileged ? db.list("charges", {}, 20) : [],
    ]);
  const agents = workers
    .map((w) => ({
      id: w.$id,
      seen: w.seen,
      started: w.$createdAt,
      expectedBuild: build,
      status: now - Date.parse(w.seen) > 90000 ? "Stale" : w.status,
      errors: w.errors,
      current: w.current,
      ...JSON.parse(w.limits),
    }))
    .sort((a, b) => b.seen.localeCompare(a.seen));
  const missions = new Map(
    (jobs.length
      ? await db.list("missions", { $id: jobs.map((j) => j.$id) }, jobs.length)
      : []
    ).map((m) => [m.$id, m]),
  );
  const details = [];
  for (const j of jobs) {
    const m = missions.get(j.$id);
    if (!m) continue;
    details.push({
      id: j.$id,
      actor: j.actor,
      objective: m.objective,
      region: m.region,
      period: m.period,
      stage: j.stage,
      state: j.state,
      retries: j.retries,
      deadline: j.deadline,
      wake: j.wake,
      options: JSON.parse(j.options),
      cp: brief(j),
    });
  }
  const [queued, running, retry, failed, expired, review, blocked] = rows;
  await library(db, details);
  for (const j of details) if (j.stale) j.cp = { discovery: j.cp.discovery };
  const reviewer = permissions.includes("review");
  const [pending, approved, closed] = await Promise.all([
    reviewer ? db.list("leads", { state: "Pending" }, 50) : [],
    reviewer || permissions.includes("research")
      ? db.list("leads", { state: "Verified" }, 50)
      : [],
    reviewer ? db.list("leads", { state: ["Rejected", "Revoked"] }, 20) : [],
  ]);
  const published = new Set(
    reviewer
      ? (await db.list("releases", { state: "Public" })).map((r) => r.$id)
      : [],
  );
  const older = [...published].filter(
    (id) => !approved.some((r) => r.$id === id),
  );
  for (let i = 0; i < older.length; i += 50) {
    const ids = older.slice(i, i + 50);
    approved.push(...(await db.list("leads", { $id: ids }, ids.length)));
  }
  const current = [];
  for (let i = 0; i < approved.length; i += 50)
    current.push(...(await active(db, approved.slice(i, i + 50))));
  const show = (r) => ({
    publishedPublicly: published.has(r.$id),
    ...decode(r),
    id: r.$id,
    url: r.url,
    digest: r.digest,
    state: r.state,
    found: r.found,
    ...(reviewer ? { actor: r.actor, note: r.note, reviewer: r.reviewer } : {}),
  });
  const deployment = deploymentStatus(workers, now);
  return {
    candidates: pending.filter(intact).map(show),
    historyOfEvidence: closed.filter(intact).map(show),
    invalidEvidence: [...pending, ...approved, ...closed].filter(
      (r) => !intact(r),
    ).length,
    institutions: profiles(current.map(show)),
    deployment,
    deploymentReminder: deploymentReminder(deployment),
    ...(privileged
      ? {
          health: await db.get("aiHealth", "provider"),
          incidents: await db.list("aiIncidents", {}, 15, "at"),
          recoveries: await db.list("aiRecovery", {}, 10, "at"),
        }
      : {}),
    paused: cfg.paused,
    paid: cfg.paid,
    agents,
    counts: { queued, running, retry, failed, expired, review, blocked },
    metrics,
    budgets: budgets.map(({ period, service, reserved, spent }) => ({
      period,
      service: service.split("-")[0],
      reserved,
      spent,
    })),
    charges: charges.map((r) => ({
      news: r.actor === "news-desk",
      id: r.$id,
      day: r.day,
      ceiling: r.ceiling,
    })),
    history: history.map((r) => ({
      id: r.$id,
      provider: r.provider,
      day: r.day,
      state: r.state,
      cost: r.cost,
      tokens: r.inputTokens + r.outputTokens,
    })),
    jobs: details,
    schedules: schedules.map((r) => ({
      id: r.$id,
      days: r.days,
      nextRun: r.nextRun,
      active: r.active,
      actor: r.actor,
    })),
  };
}
