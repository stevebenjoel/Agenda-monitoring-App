import test from "node:test";
import { portfolioEvidence } from "../backend/corroboration.mjs";
import { key } from "../backend/spending.mjs";
import assert from "node:assert/strict";
import { analyze, periods } from "../src/continentalData.ts";
import { newsView } from "../backend/news.mjs";
import { evidenceLab } from "./project-fixture.mjs";
const base = {
  period: "2026",
  country: "GHA",
  caseId: "a",
  goal: 7,
  score: 100,
  institution: { id: "one", registry: "1", name: "Power" },
};
const data = {
  year: "2026",
  items: [
    base,
    { ...base, score: 50, goal: 1 },
    { ...base, caseId: "b", score: 25 },
    {
      ...base,
      caseId: "c",
      country: "SEN",
      score: 50,
      institution: { id: "two", name: "Power", registry: "2" },
    },
    { ...base, country: "NGA", caseId: "d", score: 0, institution: null },
    { ...base, period: "2026-Q1", score: 80 },
    { ...base, period: "2026-01", score: 20 },
  ],
};
test("country ranks give equal project weight, share ties and distinguish missing data from zero", () => {
  const model = analyze(data, "2026", 0, "");
  assert.deepEqual(
    model.countries.map((r) => [r.id, r.rank, r.score]),
    [
      ["GHA", 1, 50],
      ["SEN", 1, 50],
      ["NGA", 3, 0],
    ],
  );
  assert.deepEqual(model.scope, { projects: 4, indicators: 5, score: 37.5 });
  assert.equal(model.institutions.length, 2);
  assert.equal(model.institutions[0].score, 50);
  assert.equal(model.aspirations[0].score, 37.5);
  assert.equal(model.goals[1].score, null);
  assert.equal(model.goals.length, 20);
  assert.equal(model.aspirations.length, 7);
});
test("goal filtering precedes scoring and country focus preserves comparison ranks", () => {
  const model = analyze(data, "2026", 7, "GHA");
  assert.equal(model.countries.length, 3);
  assert.equal(model.focus.score, 62.5);
  assert.equal(model.institutions.length, 1);
  assert.equal(model.goals[6].score, 62.5);
  assert.equal(analyze(data, "2026", 7, "KEN").focus.score, null);
});
test("monthly, quarterly and annual scopes stay separate and trend gaps remain empty", () => {
  assert.equal(periods("2026").length, 17);
  const quarter = analyze(data, "2026-Q2", 0, "");
  assert.deepEqual(
    quarter.trend.map((t) => t.score),
    [80, null, null, null],
  );
  assert.equal(quarter.countries.length, 0);
  const month = analyze(data, "2026-01", 0, "");
  assert.equal(month.trend.length, 12);
  assert.equal(month.focus.score, 20);
});
test("large batches split without ranking oversized projects or skipping a smaller neighbor", async () => {
  const f = await evidenceLab();
  const [finding] = await f.db.list("newsFindings");
  const caseId = key("oversized");
  const row = Object.fromEntries(
    Object.entries(finding).filter(([k]) => !k.startsWith("$")),
  );
  for (let i = 0; i < 1000; i++)
    await f.db.add("newsFindings", key("archived", i), { ...row, caseId });
  const result = await portfolioEvidence(f.db, [caseId, f.caseId], f.staff);
  assert.deepEqual(
    result.map((v) => v.caseId),
    [f.caseId],
  );
  assert.equal(result[0].reports.length, 2);
});
test("staff snapshot rechecks evidence, rejects invalid filters and excludes private research material", async () => {
  const f = await evidenceLab();
  const read = (region = "", actor = f.staff) =>
    newsView(
      f.db,
      actor,
      new URLSearchParams({ view: "continental", year: "2026", region }),
    );
  await assert.rejects(read("", { account: "guest", permissions: [] }));
  await assert.rejects(read("bad"));
  for (const r of (await f.read()).reports)
    await f.rate(r, { documented: ["stage", "beneficiaries"] });
  const [c] = (await f.read()).indicators;
  await f.act({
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
    note: "Verified primary return",
  });
  const result = await read("West Africa");
  assert.deepEqual(result.items, [
    {
      caseId: f.caseId,
      country: "GHA",
      period: "2026",
      goal: 7,
      institution: null,
      score: 50,
    },
  ]);
  assert.equal((await read("East Africa")).items.length, 0);
  await f.rate((await f.read()).reports[0], { kind: "Syndicated" });
  assert.equal((await read()).withheld, 1);
  assert.equal((await read()).items.length, 0);
});
