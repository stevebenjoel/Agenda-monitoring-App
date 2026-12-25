import { enabled } from "./economy.mjs";
import { members } from "../data/members.mjs";
import { framework } from "../research/framework.mjs";
import { progressView, summarizeProgress } from "./progress.mjs";
import { Failure, event, roles } from "./administration.mjs";
import { notify } from "./notifications.mjs";
import { controls, infer, iso, key, reserve, settle } from "./spending.mjs";

const never = "9999-12-31T23:59:59.999Z";
const hour = 3600000;
const validId = (v) => typeof v === "string" && /^[a-f0-9]{36}$/.test(v);
function check(
  ok,
  message = "Check reporting scope and refresh this briefing.",
) {
  if (!ok) throw new Failure(422, message);
}
function scopeOf({ period, country = "", institution = "", goal = 0 }) {
  check(
    typeof period === "string" &&
      /^(19|20)\d{2}(-Q[1-4]|-(0[1-9]|1[0-2]))?$/.test(period),
  );
  check(country === "" || members.some((m) => m.code === country));
  check(institution === "" || (country && validId(institution)));
  check(Number.isInteger(goal) && goal >= 0 && goal <= 20);
  return { period, country, institution, goal };
}
function offset(period, n) {
  const frequency = period.length === 4 ? 1 : period.includes("Q") ? 4 : 12;
  const index =
    Number(period.slice(0, 4)) * frequency +
    (Number(period.split(/-Q?/)[1] || 1) - 1) +
    n;
  const year = Math.floor(index / frequency),
    part = (index % frequency) + 1;
  return (
    String(year) +
    (frequency === 1
      ? ""
      : frequency === 4
        ? "-Q" + part
        : "-" + String(part).padStart(2, "0"))
  );
}
const round = (n) => Math.round(n * 10) / 10;
function reading(rows, period) {
  const { projects } = summarizeProgress(rows);
  const cohort = rows
    .map((r) =>
      JSON.stringify([
        r.caseId,
        r.country,
        r.field,
        r.reading.unit,
        r.baseline,
        r.target,
        r.goal.id,
      ]),
    )
    .sort();
  return {
    period,
    cohort: key(cohort),
    projects: projects.length,
    score: projects.length
      ? round(projects.reduce((sum, p) => sum + p.score, 0) / projects.length)
      : null,
  };
}
// Least-squares one-step extrapolation on three equally spaced observations.
// The final point is never replaced by a prediction or a missing-value estimate.
export function outlook(history) {
  if (
    history.length !== 3 ||
    history.some(
      (h, i) =>
        h.score === null ||
        h.cohort !== history[0].cohort ||
        h.period !== offset(history[0].period, i),
    )
  )
    return null;
  const [a, b, c] = history.map((h) => h.score);
  const slope = (c - a) / 2;
  const next = (a + b + c) / 3 + 2 * slope;
  return {
    period: offset(history[2].period, 1),
    score: round(Math.min(100, Math.max(0, next))),
    slope: round(slope),
    backtest: round(Math.abs(c - Math.min(100, Math.max(0, 2 * b - a)))),
  };
}
async function build(db, actor, scope) {
  const { country, institution, goal, period } = scope;
  const codes = new Set(
    members.filter((m) => !country || m.code === country).map((m) => m.code),
  );
  const periods = [-2, -1, 0].map((i) => offset(period, i));
  const entries = [];
  for (const year of new Set(
    periods.map((p) => p.slice(0, 4)).filter((y) => Number(y) >= 1900),
  )) {
    const v = await progressView(db, actor, year, codes, "brief");
    entries.push(
      ...v.items.filter(
        (r) => periods.includes(r.period) && (!goal || r.goal.id === goal),
      ),
    );
  }
  const options = [
    ...new Map(
      entries
        .filter((r) => country && r.period === period && r.institution)
        .map((r) => [r.institution.id, r.institution]),
    ).values(),
  ];
  const selected = entries
    .filter((r) => !institution || r.institution?.id === institution)
    .sort((a, b) => a.id.localeCompare(b.id));
  const history = periods.map((p) =>
    reading(
      selected.filter((r) => r.period === p),
      p,
    ),
  );
  const current = selected.filter((r) => r.period === period);
  const { goals, projects } = summarizeProgress(current);
  goals.sort((a, b) => a.score - b.score || a.id - b.id);
  const prediction = outlook(history);
  const score = history.at(-1).score;
  const binding = key(
    "outlook-v1",
    scope,
    framework.version,
    selected.map((r) => [
      r.id,
      r.version,
      r.revision,
      r.score,
      r.institution?.id,
    ]),
  );
  const title = institution
    ? options.find((o) => o.id === institution)?.name ||
      "Institution unavailable"
    : members.find((m) => m.code === country)?.name || "Africa";
  return {
    title,
    scope,
    options,
    history: history.map(({ period, projects, score }) => ({
      period,
      projects,
      score,
    })),
    prediction,
    binding,
    score,
    goals,
    projects: projects.length,
    indicators: current.length,
    sources: current.slice(0, 12).map((r) => ({
      title: r.title,
      country: r.country,
      field: r.field,
      reading: r.reading,
      baseline: r.baseline,
      target: r.target,
      goal: r.goal.id,
      score: r.score,
      reference: r.reference,
      sources: r.sources,
    })),
  };
}
const jobId = (actor, binding) => key("briefing", actor, binding);
const watchId = (actor, scope) => key("watch", actor, scope);
export async function briefingView(db, actor, query) {
  const scope = scopeOf({
    period: query.get("period"),
    country: query.get("country") || "",
    institution: query.get("institution") || "",
    goal: Number(query.get("goal") || 0),
  });
  const report = await build(db, actor, scope);
  const job = await db.get(
    "intelligenceTasks",
    jobId(actor.account, report.binding),
  );
  const watches = await db.list(
    "intelligenceTasks",
    { actor: actor.account, kind: "Watch" },
    21,
  );
  return {
    ...report,
    draft: job
      ? {
          state: job.state,
          reason: job.reason,
          model: job.model,
          updated: job.updated,
          text: job.state === "Draft" ? JSON.parse(job.body) : null,
        }
      : null,
    watches: watches.map((w) => ({
      id: w.$id,
      scope: JSON.parse(w.scope),
      updated: w.updated,
      version: w.version,
      reason: w.reason,
      ...JSON.parse(w.body),
      ...(w.state === "Blocked" ? { status: "Stopped", score: null } : {}),
    })),
  };
}
function evaluate(report, threshold) {
  if (report.score === null) return "Evidence unavailable";
  if (report.score < threshold) return "Below threshold";
  if (report.prediction?.score < threshold) return "Projected shortfall";
  return "On track";
}
export async function briefingCommand(db, actor, x, now) {
  const ai = x.action === "newsDraft";
  if (
    !actor.permissions.some((p) => ["manage", "research", "review"].includes(p))
  )
    throw new Failure(403, "Research access required.");
  if (x.action === "newsStop") {
    check(validId(x.id));
    const row = await db.get("intelligenceTasks", x.id);
    check(
      row?.kind === "Watch" &&
        row.actor === actor.account &&
        row.version === x.version,
    );
    await db.remove("intelligenceTasks", x.id);
    await event(db, actor.account, "Stopped intelligence watch", x.id);
    return;
  }
  const scope = scopeOf(x);
  const report = await build(db, actor, scope);
  check(x.binding === report.binding && report.score !== null);
  const id = ai
    ? jobId(actor.account, report.binding)
    : watchId(actor.account, scope);
  const existing = await db.get("intelligenceTasks", id);
  const gate = await controls(db);
  check(!gate.paused, "Research is paused.");
  let body = "-",
    reason = "Waiting for research worker";
  if (ai) {
    check(
      gate.paid && x.consent === true,
      "Enable paid AI and confirm aggregate sharing.",
    );
    check(
      !existing ||
        (existing.state === "Blocked" && !(await db.get("charges", id))),
      "This evidence revision has already been queued.",
    );
  } else {
    check(
      !existing &&
        Number.isInteger(x.threshold) &&
        x.threshold >= 1 &&
        x.threshold <= 100,
    );
    check(
      (await db.count("intelligenceTasks", {
        actor: actor.account,
        kind: "Watch",
      })) < 20,
      "Stop another watch first. Limit 20.",
    );
    body = JSON.stringify({
      threshold: x.threshold,
      status: "Pending",
      score: null,
      title: report.title,
    });
  }
  const row = {
    actor: actor.account,
    kind: ai ? "Draft" : "Watch",
    binding: report.binding,
    scope: JSON.stringify(scope),
    state: ai ? "Queued" : "Active",
    wake: iso(now),
    updated: iso(now),
    version: (existing?.version || 0) + 1,
    body,
    reason,
    model: "-",
  };
  if (existing) await db.patch("intelligenceTasks", id, row);
  else await db.add("intelligenceTasks", id, row);
  await event(
    db,
    actor.account,
    ai ? "Requested AI briefing" : "Started intelligence watch",
    id,
  );
}
async function allowed(db, id) {
  const p = await db.get("profiles", id);
  return (
    p &&
    !p.disabled &&
    !p.removal &&
    !(await db.get("sessionLocks", id)) &&
    roles[p.role]?.some((v) => ["research", "review", "manage"].includes(v))
  );
}
function context(report) {
  const refs = report.goals.slice(0, 5).map((g) => ({
    id: "goal-" + g.id,
    code: "attainment",
    period: g.period,
    value: g.score,
  }));
  refs.push({
    id: "portfolio",
    code: "target attainment",
    value: report.score,
    period: report.scope.period,
  });
  if (report.prediction)
    refs.push({
      id: "scenario",
      code: "linear projection only",
      value: report.prediction.score,
      period: report.prediction.period,
    });
  return {
    name: "Verified project target attainment in points",
    refs,
    questions: [
      "Which delivery gaps need primary evidence?",
      "How stable is the coverage across reporting periods?",
      "Which changes in scope could alter the comparison?",
    ],
    summary: {
      verdict: report.prediction
        ? "Exploratory trend only"
        : "Insufficient comparable history for projection",
    },
    institutions: { count: report.projects, conflicts: 0 },
  };
}
async function watch(db, row, report, now) {
  const prior = JSON.parse(row.body);
  const status = evaluate(report, prior.threshold);
  const changed = status !== prior.status;
  const alert =
    changed && !(prior.status === "Pending" && status === "On track");
  if (alert)
    await notify(
      db,
      row.actor,
      key(row.$id, row.version, row.updated, status),
      "Research",
      "Intelligence alert · " + status,
      "Watch " +
        row.$id.slice(0, 8) +
        " · Review the current evidence under Research Director → Intelligence briefings.",
      "/admin",
      now,
    );
  await db.patch("intelligenceTasks", row.$id, {
    body: JSON.stringify({ ...prior, status, score: report.score }),
    reason: alert ? "Inbox alert created" : "Checked",
    binding: report.binding,
    updated: iso(now),
    version: row.version + 1,
    wake: iso(now + hour),
  });
}
export async function briefingTick(db, settings, send, clock = Date.now) {
  const at = clock();
  const [job] = await db.due("intelligenceTasks", "wake", iso(at), 1);
  if (!job || (await controls(db)).paused) return;
  const id = job.$id;
  const eligible = await allowed(db, job.actor);
  let report;
  if (eligible && job.state !== "Running") {
    try {
      report = await build(
        db,
        { account: job.actor, permissions: [] },
        JSON.parse(job.scope),
      );
    } catch (error) {
      if (!(error instanceof Failure)) throw error;
    }
  }
  const ready = await db.transaction(async (t) => {
    const r = await t.get("intelligenceTasks", id);
    if (
      !r ||
      r.version !== job.version ||
      r.updated !== job.updated ||
      r.wake > iso(at) ||
      (await controls(t)).paused
    )
      return;
    const stop = (reason, state = "Blocked", wake = never) =>
      t.patch("intelligenceTasks", id, {
        version: r.version + 1,
        state,
        reason,
        wake,
        updated: iso(at),
      });
    if (r.state === "Running") return stop("Review reservation", "Interrupted");
    if (!eligible || !(await allowed(t, r.actor)))
      return stop("Access withdrawn");
    if (!report)
      return stop(
        "Scope unavailable. Check coverage.",
        r.state,
        iso(at + hour),
      );
    if (r.kind === "Watch") {
      await watch(t, r, report, at);
      return;
    }
    if (report.binding !== r.binding || report.score === null)
      return stop("Evidence changed");
    const status = await reserve(t, r, at, settings?.policy, undefined, {
      module: "reports",
    });
    if (status !== "Reserved")
      return status === "Budget exhausted"
        ? stop(status, "Queued", iso(at + hour))
        : stop(status);
    await t.patch("intelligenceTasks", id, {
      state: "Running",
      version: r.version + 1,
      model: settings.policy.model,
      wake: iso(at + 90000),
      reason: "Reserved",
    });
    return true;
  });
  if (ready !== true) return;
  let result;
  try {
    const gate = await controls(db);
    if (
      !gate.paid ||
      !(await enabled(db, "reports")) ||
      gate.paused ||
      clock() >= at + 90000 ||
      !(await allowed(db, job.actor))
    )
      result = { meter: { cost: 0, input: 0, output: 0 } };
    else result = await infer(context(report), settings, send);
  } catch {
    /* Unconfirmed provider usage remains reserved for reconciliation. */
  }
  await db.transaction(async (t) => {
    if (result?.meter)
      await settle(
        t,
        id,
        result.meter,
        "worker",
        false,
        !!result.suggestion?.report,
      );
    const r = await t.get("intelligenceTasks", id);
    if (
      r?.state !== "Running" ||
      r.version !== job.version + 1 ||
      r.wake <= iso(clock())
    )
      return;
    const text = result?.suggestion;
    const ok = text?.report && (await allowed(t, r.actor));
    const state = ok ? "Draft" : result?.meter ? "Rejected" : "Interrupted";
    await t.patch("intelligenceTasks", id, {
      state,
      body: ok ? JSON.stringify(text) : "-",
      reason: ok
        ? "AI-generated · review required"
        : result?.meter
          ? "Draft rejected"
          : "Review reservation",
      updated: iso(clock()),
      wake: never,
      version: r.version + 1,
    });
    await event(t, "worker", "Intelligence report " + state, id);
  });
}
