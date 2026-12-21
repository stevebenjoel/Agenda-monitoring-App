import test from "node:test";
import assert from "node:assert/strict";
import {
  extract,
  difference,
  mapping,
  resultURL,
  matchingRevision,
  planFor,
} from "../src/interpretation.ts";
import { visibility } from "../backend/visibility.mjs";
import { registry } from "../backend/registry.mjs";
import { countries } from "../src/atlasData.ts";
import { analyze } from "../src/indicatorAnalysis.ts";
test("All provider definitions have a unique editorial disposition, known framework and original source", async () => {
  const { series } = await registry(null);
  assert.equal(new Set(series.map((m) => m.code)).size, 827);
  assert.equal(series.filter((m) => m.sample).length, 822);
  const records = series.map((m) => mapping(m));
  assert.equal(new Set(records.map((r) => r.theme.id)).size, 7);
  assert.equal(new Set(records.map((r) => r.goal.id)).size, 20);
  for (const r of records) {
    assert.ok(r.theme.moonshot && r.sector && r.url.startsWith("https://"));
    assert.match(r.status, /^Editorial/);
  }
});
test("Interpretation distinguishes a plan target from an observation and rejects changed editions", async () => {
  const data = await registry(null, "EG.ELC.ACCS.ZS");
  const link = new URL(
    resultURL(data, "NGA", 2024, 2019, "Western", 0),
    "https://example.org",
  );
  assert.equal(link.searchParams.get("target"), "0");
  assert.ok(matchingRevision(data, link.searchParams));
  assert.ok(
    !matchingRevision({ ...data, revision: "changed" }, link.searchParams),
  );
  assert.equal(planFor("NGA", data.code).year, 2025);
  assert.equal(planFor("GHA", data.code), undefined);
  assert.ok(!link.searchParams.has("value"));
  const result = analyze(
    countries,
    { NGA: { 2024: 62.5 }, GHA: { 2024: 91.9 } },
    2024,
    2019,
    "higher",
    false,
  );
  assert.equal(result.missing.length, 53);
  assert.equal(result.ranked[0].change, null);
  assert.equal(result.median, 77.2);
  assert.equal(difference(100, 62.5), 37.5);
});
test("Private extraction preserves source lines, excludes ambiguous comparisons and computes pp", () => {
  const rows = extract(
    "Nigeria 62.5% (2024). Ghana 91,9% (2024). Change +7.1 pp.",
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[1].year, 2024);
  assert.equal(difference(rows[1].value, rows[0].value), 29.4);
  for (const invalid of [
    "-2%",
    "10–20%",
    "2020 2021 75%",
    "22% / 43%",
    "110%",
    "2e3%",
    "growth 3%",
    "<script>",
  ])
    assert.deepEqual(extract(invalid), []);
});
test("Private story counts cannot populate an empty public directory", async () => {
  const db = {
    count: async (table) => (table === "newsStories" ? 5 : 0),
    list: async (table) =>
      table === "newsFindings" ? [{ caseId: "a" }, { caseId: "a" }] : [],
  };
  const report = await visibility(db);
  assert.equal(report.indexedCases, 1);
  assert.equal(report.visibleInstitutions, 0);
  assert.equal(report.visibleProjects, 0);
  assert.match(report.projectGate, /No project leads/);
});
