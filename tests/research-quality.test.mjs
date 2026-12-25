import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { newsView, newsTick } from "../backend/news.mjs";
import { analysisTick, extract } from "../backend/news-analysis.mjs";
import { reserve } from "../backend/spending.mjs";
import { countKey, corroborationTick } from "../backend/corroboration.mjs";
import { news, analysis, result, answer } from "./news-analysis-fixture.mjs";
import { refreshAudit } from "../backend/research-quality.mjs";

async function setup() {
  const f = fixture();
  await f.act({
    action: "newsRegister",
    kind: "Feed",
    name: "Test agency",
    country: "SEN",
    url: "https://press.example/feed",
  });
  const [s] = await f.db.list("newsSources");
  await f.act({
    action: "newsApprove",
    id: s.$id,
    state: s.state,
    language: "French",
    rights: "Permitted fixture",
    consent: true,
  });
  await f.act({ action: "ai", value: true });
  await newsTick(f.db, news, f.clock(), analysis);
  return {
    ...f,
    source: s.$id,
    view: (actor = f.admin, query = "view=quality") =>
      newsView(f.db, actor, new URLSearchParams(query), f.clock()),
  };
}
test("diagnostics expose the first failure without persisting rejected content", async () => {
  for (const [patch, reason] of [
    [{}, "Missing required field"],
    [
      { ...result, goals: [{ id: 77, quote: "private" }] },
      "Unknown or duplicate goal",
    ],
    [
      { ...result, translation: "private 13 30" },
      "Translation number mismatch",
    ],
    [
      { ...result, facts: { project: ["private"] } },
      "Quote mismatch · project",
    ],
    [null, "Malformed JSON"],
  ]) {
    const f = await setup();
    await analysisTick(
      f.db,
      { ...analysis },
      async () =>
        patch
          ? answer(patch)
          : Response.json({
              usage: { prompt_tokens: 42, completion_tokens: 34 },
              choices: [{ message: { content: "private" } }],
            }),
      f.clock,
    );
    const [record] = await f.db.list("newsAnalyses");
    assert.equal(record.reason, reason);
    assert.equal(record.body, "-");
    const page = await f.view();
    assert.equal(page.counts.Rejected, 1);
    assert.equal(page.items[0].charge, "Metered");
    assert(!JSON.stringify(page).includes("private"));
    const item = (await f.view(f.staff)).items[0];
    assert.equal(item.cost, undefined);
    assert.equal(item.charge, undefined);
    await assert.rejects(
      f.view({ permissions: [] }),
      (e) => e.status === 403 || e.code === 403,
    );
    await assert.rejects(f.view(f.admin, "view=quality&analysis=bogus"));
  }
});
test("strict JSON fence handling, evidence follow-up and inactive source suppression", async () => {
  const f = await setup();
  const reply = await answer().json();
  reply.choices[0].message.content =
    "```json\n" + JSON.stringify(result) + "\n```";
  await analysisTick(
    f.db,
    { ...analysis },
    async () => Response.json(reply),
    f.clock,
  );
  const page = await f.view();
  assert.equal(page.items[0].disposition, "Indexed · Automatic");
  assert.equal(page.items[0].target, "ar");
  const sweep = { next: 0 };
  await corroborationTick(f.db, sweep, f.clock());
  assert(sweep.summary.gaps.period > 0);
  assert.equal(sweep.summary.supported, 0);
  assert.equal(await f.db.count("publicSelections"), 0);
  await f.db.patch("newsSources", f.source, { state: "Suspended" });
  assert.equal((await f.view()).items[0].title, null);
});
test("shared call pause defers queue scans and resumes once at UTC reset after restart", async () => {
  const f = await setup();
  const cfg = { ...analysis, policy: { ...analysis.policy, calls: 1 } };
  assert.equal(
    await reserve(
      f.db,
      { $id: "mission", actor: "another" },
      f.clock(),
      cfg.policy,
    ),
    "Reserved",
  );
  await analysisTick(f.db, cfg, assert.fail, f.clock);
  assert.equal(cfg.wait.limit, "Daily calls");
  assert.equal(
    new Date(cfg.wait.until).toISOString(),
    "2026-12-21T00:00:00.000Z",
  );
  await analysisTick({ ...f.db, due: assert.fail }, cfg, assert.fail, f.clock);
  await analysisTick(
    f.db,
    { ...analysis, policy: cfg.policy },
    assert.fail,
    f.clock,
  );
  f.advance(86400000);
  await analysisTick(f.db, cfg, assert.fail, f.clock);
  assert.equal(await f.db.count("charges"), 1);
  await f.act({ action: "ai", value: false });
  await f.act({ action: "costRelease", consent: true, revision: 1, count: 1 });
  await f.act({ action: "ai", value: true });
  await analysisTick(f.db, cfg, async () => answer(), f.clock);
  assert.equal((await f.view()).counts.Draft, 1);
  assert.equal(await f.db.count("charges"), 2);
});
test("spent monthly budget takes precedence over a daily gate and no charge is created", async () => {
  const f = await setup();
  const cfg = {
    ...analysis,
    policy: { ...analysis.policy, daily: 1, monthly: 1 },
  };
  await analysisTick(f.db, cfg, assert.fail, f.clock);
  assert.equal(cfg.wait.limit, "Monthly spend");
  assert.equal(
    new Date(cfg.wait.until).toISOString(),
    "2027-01-01T00:00:00.000Z",
  );
  assert.equal(await f.db.count("charges"), 0);
});
test("the statistical audit enumerates each code once and distinguishes overdue and empty data", async () => {
  const f = fixture();
  const { metrics } = await refreshAudit(f.db, f.clock());
  assert.equal(new Set(metrics.map((m) => m.code)).size, 827);
  assert.equal(metrics.filter((m) => m.provider === "WDI").length, 819);
  for (const [i, state] of [
    "Current",
    "No observations",
    "Refreshing",
    "Retry",
    "Current",
  ].entries()) {
    await f.db.add("indicatorJobs", metrics[i].code, {
      state,
      wake: new Date(f.clock() - 1).toISOString(),
      updated: i === 4 ? "-" : new Date(f.clock()).toISOString(),
      attempts: 0,
      digest: "a".repeat(64),
      lease: "-",
    });
  }
  const audit = await refreshAudit(f.db, f.clock());
  assert.deepEqual(
    audit.metrics.slice(0, 6).map((m) => m.state),
    [
      "Refresh due",
      "No observations",
      "Lease expired",
      "Retry due",
      "Invalid checkpoint",
      "Unscheduled",
    ],
  );
});

test("canonical accents map back to original quotes and signed quantities survive translation", () => {
  const s = { title: "École −٣٫٥٪", summary: "-", published: "2025" };
  const r = {
    ...result,
    english: "School -3.5%",
    translation: "École −3.5 %",
    facts: { project: ["École".normalize("NFD")] },
    stage: "Unknown",
    goals: [],
  };
  assert.equal(extract(s, r, "fr").facts.project[0], "École");
  for (const english of [
    "School 3.5%",
    "School -5.3%",
    "School -3.5",
    "School -3 5%",
  ])
    assert.throws(() => extract(s, { ...r, english }, "fr"), /number mismatch/);
  assert.equal(countKey("output", "٣٠ مدارس"), "30 schools");
  assert.notEqual(countKey("output", "٣٠٪ مدارس"), "30 schools");
});
test("deep refresh audit verifies persisted observations and detects corrupted chunks without writes", async () => {
  const { auditIndicators } = await import("../backend/audit-indicators.mjs");
  const { createHash } = await import("node:crypto");
  const { db, clock } = fixture(),
    series = "SP.POP.TOTL",
    body = JSON.stringify({ values: { SEN: { 2020: 12 } }, unit: "" });
  await db.add("indicatorJobs", series, {
    wake: new Date(clock() + 60000).toISOString(),
    updated: new Date(clock()).toISOString(),
    state: "Current",
    attempts: 0,
    lease: "-",
    digest: createHash("sha256").update(body).digest("hex"),
  });
  await db.add("indicatorChunks", series + "-0", { series, body, part: 0 });
  const audit = await auditIndicators({ list: db.list }, clock());
  assert.equal(audit.storedObservations, 1);
  assert.equal(Object.keys(audit.countries).length, 55);
  assert.equal(audit.countries.SEN.latestYear, 2020);
  assert.equal(audit.countries.ESH.missing, audit.catalogue);
  assert.equal(audit.editions[0].missing.length, 54);
  assert.equal(audit.complete, false);
  assert.deepEqual(audit.investigate, []);
  await db.patch("indicatorChunks", series + "-0", { body: "{}" });
  assert.deepEqual(
    (await auditIndicators({ list: db.list }, clock())).investigate,
    [series],
  );
});
