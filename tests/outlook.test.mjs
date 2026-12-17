import test from "node:test";
import assert from "node:assert/strict";
import { evidenceLab } from "./project-fixture.mjs";
import { answer, settings } from "./news-analysis-fixture.mjs";
import { newsView } from "../backend/news.mjs";
import { outlook, briefingTick } from "../backend/outlook.mjs";
import { key } from "../backend/spending.mjs";
const cfg = {
  ...settings,
  policy: { ...settings.policy, calls: 15, ceiling: 4352 },
};
const response = {
  refs: ["goal-7", "portfolio"],
  priority: 0,
  followup: "What supporting records are available?",
  report: {
    title: "Coverage review",
    overview: "Review current targets and the available evidence.",
  },
};
async function setup() {
  const f = await evidenceLab();
  for (const r of (await f.read()).reports)
    await f.rate(r, { documented: ["stage", "beneficiaries", "implementer"] });
  const institution = key("institution", "GHA", "EN-01");
  await f.db.add("institutions", institution, {
    state: "Indexed",
    country: "GHA",
    name: "Énergie Ltd",
    registry: "EN-01",
    category: "Energy",
  });
  const [c] = (await f.read()).indicators;
  const verify = {
    action: "newsImpact",
    caseId: f.caseId,
    id: c.id,
    revision: c.revision,
    version: 0,
    confirmed: true,
    reference: "https://record.example/plan",
    goal: 7,
    baseline: 10,
    target: 50,
    registry: "EN-01",
    note: "Confirmed household delivery against the register",
  };
  await f.act(verify);
  const scope = { country: "GHA", period: "2026", institution };
  const view = (s = scope, a = f.staff) =>
    newsView(f.db, a, new URLSearchParams({ view: "briefing", ...s }));
  const report = await view();
  const draft = {
    action: "newsDraft",
    ...scope,
    consent: true,
    binding: report.binding,
  };
  const watch = { ...draft, action: "newsWatch", threshold: 60 };
  const tick = (send) => briefingTick(f.db, cfg, send, f.clock);
  return { ...f, view, scope, draft, watch, tick, verify, report };
}
test("quarter, month and year forecasts require stable, contiguous coverage and clamp extrapolation", () => {
  const periods = (labels, values = [30, 50, 70]) =>
    labels.map((period, i) => ({ period, score: values[i], cohort: "a" }));
  assert.deepEqual(outlook(periods(["2026-Q3", "2026-Q4", "2027-Q1"])), {
    period: "2027-Q2",
    slope: 20,
    score: 90,
    backtest: 0,
  });
  assert.equal(
    outlook(periods(["2026-10", "2026-11", "2026-12"])).period,
    "2027-01",
  );
  const rows = periods(["2024", "2025", "2026"], [50, 70, 99]);
  assert.equal(outlook(rows).score, 100);
  assert.equal(outlook(rows).backtest, 9);
  for (const change of [{ cohort: "b" }, { score: null }, { period: "2023" }])
    assert.equal(outlook([rows[0], { ...rows[1], ...change }, rows[2]]), null);
});
test("three annual verified benchmarks yield an institutional projection and a projected-shortfall alert", async () => {
  const f = await setup();
  for (const [period, quantity] of [
    ["2024", 46],
    ["2025", 38],
  ]) {
    await f.publish("a" + period + ".example", {
      date: period + "-02-04",
      quantity,
      headline: "Opening ceremony",
      extra:
        "Local residents welcomed new panels during the public inauguration on Friday",
    });
    await f.publish("b" + period + ".example", {
      date: period + "-02-05",
      quantity,
      headline: "Measurements",
      extra:
        "Engineers measured household consumption before and after construction using detailed logs",
    });
    for (const r of (await f.read()).reports.filter((r) => !r.rating))
      await f.rate(r, {
        period,
        documented: ["stage", "beneficiaries", "implementer"],
      });
    const c = (await f.read()).indicators.find((r) => r.period === period);
    await f.act({ ...f.verify, id: c.id, revision: c.revision });
  }
  const report = await f.view();
  assert.deepEqual(
    report.history.map((h) => h.score),
    [90, 70, 50],
  );
  assert.equal(report.prediction.score, 30);
  await f.act({ ...f.watch, threshold: 40, binding: report.binding }, f.staff);
  await f.tick();
  assert.equal((await f.view()).watches[0].status, "Projected shortfall");
  assert.equal((await f.view()).score, 50);
});
test("country and registry reports expose supported facts and reject stale, unauthorized or unconfirmed commands", async () => {
  const f = await setup();
  assert.equal(f.report.title, "Énergie Ltd");
  assert.equal(f.report.score, 50);
  assert.equal(f.report.sources[0].sources.length, 2);
  assert.equal(f.report.prediction, null);
  assert.equal(
    (await f.view({ period: "2026", country: "GHA" })).title,
    "Ghana",
  );
  assert.equal((await f.view({ period: "2026" })).title, "Africa");
  assert.equal((await f.view({ ...f.scope, goal: "8" })).score, null);
  await assert.rejects(f.view({ ...f.scope, period: "2026-Q5" }));
  await assert.rejects(f.act(f.draft, { account: "member", permissions: [] }));
  await assert.rejects(f.act({ ...f.draft, consent: false }, f.staff));
  await assert.rejects(f.act({ ...f.draft, binding: "x" }, f.staff));
  await assert.rejects(f.act({ ...f.watch, threshold: 101 }, f.staff));
});
test("AI drafts use aggregate-only inputs, are metered once and become inaccessible on revision", async () => {
  const f = await setup();
  await f.act(f.draft, f.staff);
  await assert.rejects(f.act(f.draft, f.staff));
  let calls = 0,
    input;
  const worker = f.run({
    settings: cfg,
    send: async (_, req) => {
      calls++;
      input = req.body;
      return answer(response, 80);
    },
  });
  await worker.tick();
  await worker.tick();
  assert.equal(calls, 1);
  assert.doesNotMatch(input, /nergie|Tema|example|author|EN-01/);
  const report = await f.view();
  assert.equal(report.draft.text.report.title, response.report.title);
  const [job] = await f.db.list("intelligenceTasks");
  assert.equal((await f.db.get("charges", job.$id)).state, "Metered");
  assert.equal((await f.view(f.scope, f.admin)).draft, null);
  await f.act({ ...f.verify, version: 1, target: 60 });
  assert.equal((await f.view()).draft, null);
});
test("invalid provider output, unconfirmed dispatch and interrupted work never generate a second paid call", async () => {
  for (const mode of ["invalid", "unknown", "access", "budget"]) {
    const f = await setup();
    await f.act(f.draft, f.staff);
    let calls = 0;
    if (mode === "access")
      await f.db.patch("profiles", "author", { disabled: true });
    const send = async () => {
      calls++;
      if (mode === "unknown") throw Error("timeout");
      return answer({ ...response, refs: ["untrusted"] }, 80);
    };
    const local =
      mode === "budget" ? { ...cfg, policy: { ...cfg.policy, daily: 1 } } : cfg;
    for (let i = 0; i < 2; i++) await briefingTick(f.db, local, send, f.clock);
    assert.equal(calls, ["access", "budget"].includes(mode) ? 0 : 1);
    const [job] = await f.db.list("intelligenceTasks");
    assert.equal(
      job.state,
      {
        invalid: "Rejected",
        unknown: "Interrupted",
        access: "Blocked",
        budget: "Queued",
      }[mode],
    );
    if (mode === "unknown") {
      assert.equal((await f.db.get("charges", job.$id)).state, "Reserved");
      await f.act({
        action: "reconcile",
        id: job.$id,
        amount: 10,
        consent: true,
      });
      assert.equal((await f.db.get("charges", job.$id)).state, "Reconciled");
    }
  }
});
test("hourly alerts deduplicate unchanged states, notify on recovery and evidence loss, and stop by owner", async () => {
  const f = await setup();
  await f.act(f.watch, f.staff);
  await f.tick();
  const notices = () => f.db.list("notifications", { account: "author" });
  assert.equal((await notices())[0].state, "Inbox");
  assert.match((await notices())[0].title, /Below threshold/);
  assert.doesNotMatch(JSON.stringify(await notices()), /nergie|GHA|EN-01/);
  f.advance(3600000);
  await f.tick();
  assert.equal((await notices()).length, 1);
  await f.act({ ...f.verify, version: 1, target: 35 });
  f.advance(3600000);
  await f.tick();
  assert.match((await notices())[0].title, /On track/);
  await f.rate((await f.read()).reports[0], { kind: "Syndicated" });
  f.advance(3600000);
  await f.tick();
  assert.match((await notices())[0].title, /Evidence unavailable/);
  const [w] = (await f.view()).watches;
  const stop = { action: "newsStop", id: w.id, version: w.version };
  await assert.rejects(f.act(stop, f.admin));
  await f.act(stop, f.staff);
  assert.deepEqual((await f.view()).watches, []);
});
