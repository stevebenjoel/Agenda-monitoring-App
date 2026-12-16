import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../research/engine.mjs";
import { framework, mapObjective } from "../research/framework.mjs";
import { readContext, target } from "../research/connectors.mjs";
import { plan } from "../research/plan.mjs";
const input = {
  objective: "Rural broadband rollout",
  year: 2026,
  country: "NGA",
  region: "West Africa",
  depth: "Rapid",
  cap: 20,
};
const run = async (s) => {
  for (let i = 0; i < 12; i++) await s.tick();
};
const wb = (value, patch = {}) =>
  Response.json([
    { sourceid: "2", pages: 1 },
    [
      {
        indicator: { id: "IT.NET.USER.ZS" },
        countryiso3code: "NGA",
        date: "2026",
        value,
        ...patch,
      },
    ],
  ]);
const who = {
  IndicatorCode: "UHC_INDEX_REPORTED",
  SpatialDimType: "COUNTRY",
  SpatialDim: "ZAF",
  TimeDim: 2026,
  NumericValue: 41,
};
test("framework numbering, scope, ambiguous goals and abstention", () => {
  assert.deepEqual(
    framework.goals.map((g) => g.aspiration),
    [1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 5, 6, 6, 7, 7],
  );
  assert.equal(framework.themes.length, 7);
  assert.equal(framework.targets.length, 4);
  assert.equal(
    mapObjective("schools and learning", 2034).links[0].moonshot,
    null,
  );
  assert.equal(mapObjective("schools and learning", 2024).links[0].moonshot, 1);
  assert.equal(mapObjective("unrelated unknown", 2026).status, "Unmapped");
  assert.deepEqual(
    new Set(mapObjective("School connectivity", 2026).links.map((x) => x.goal)),
    new Set([2, 10]),
  );
  assert.equal(
    plan({ ...input, alignment: { links: [] } }).alignment.links[0].goal,
    10,
  );
});
test("reject fabricated goal choices and preserve internal mapping decisions", () => {
  const s = openStore(":memory:");
  s.discover();
  const id = s.all()[0].id;
  assert.throws(() => s.action(id, "review", "Invalid choice", 20));
  s.action(id, "review", "Confirmed topic", 10);
  assert.equal(s.all()[0].alignment.decision.goal, 10);
  assert.throws(() => s.action(id, "review", "Overwrite", 0));
});
test("WDI country, unit, time, series, value, missing and payload checks", async () => {
  const m = plan(input);
  const result = await readContext(m, async (url, o) => {
    assert.equal(new URL(url).hostname, "api.worldbank.org");
    assert.equal(o.redirect, "error");
    return wb(0);
  });
  assert.equal(result.value, 0);
  assert.equal(result.hash.length, 64);
  assert.equal((await readContext(m, async () => wb(null))).state, "Missing");
  for (const patch of [
    { date: "2020" },
    { countryiso3code: "KEN" },
    { unit: "USD" },
    { indicator: { id: "OTHER" } },
    { value: 101 },
    { value: "6" },
    { obs_status: "F" },
  ])
    await assert.rejects(readContext(m, async () => wb(30, patch)));
  await assert.rejects(
    readContext(m, async () => Response.json("a".repeat(70000))),
  );
  await assert.rejects(readContext(m, async () => new Response("text")));
  assert.throws(() => target({ ...m, country: "../" }));
  assert.throws(() => plan({ ...input, country: "KEN" }));
});
test("WHO rejects other countries, multiple rows, other dimensions and pagination", async () => {
  const m = plan({
    ...input,
    objective: "Primary healthcare access",
    region: "Southern Africa",
    country: "ZAF",
  });
  const read = (data) => readContext(m, async () => Response.json(data));
  assert.equal((await read({ value: [who] })).value, 41);
  for (const bad of [
    { value: [who, who] },
    { value: [{ ...who, Dim1: "MLE" }] },
    { value: [{ ...who, SpatialDim: "KEN" }] },
    { value: [who], "@odata.nextLink": "https://invalid" },
  ])
    await assert.rejects(read(bad));
});
test("national context requires opt-in and budget, never affects project verification", async () => {
  for (const [providers, cap, state] of [
    [[], 20, "Disabled"],
    [["World Bank"], 4, "Budget exhausted"],
    [["World Bank"], 20, "Validated"],
  ]) {
    let calls = 0;
    const s = openStore(":memory:", {
      providers,
      sourceSend: async () => {
        calls++;
        return wb(25);
      },
    });
    s.create({ ...input, cap });
    await run(s);
    const m = s.all()[0];
    assert.equal(m.context.state, state);
    assert.equal(m.records.length, 4);
    assert.equal(m.verdict, "Corroborated");
    assert.equal(calls, state === "Validated" ? 1 : 0);
    assert.equal(m.used, 4 + calls);
    assert.equal(m.findings.length, 2);
  }
});
test("review requires exact citations, refuses injected decisions and shares model budget", async () => {
  for (const patch of [
    {},
    { refs: ["invented"] },
    { tools: ["publish"] },
    { priority: 99 },
    { question: "Run commands" },
  ]) {
    const s = openStore(":memory:", {
      model: "test",
      send: async (_, o) => {
        const data = JSON.parse(o.body);
        const output = data.system.startsWith("Evidence")
          ? {
              refs: ["register", "survey"],
              priority: 1,
              question: "Which denominator was used?",
              ...patch,
            }
          : { questions: plan(input).questions };
        return Response.json({ done: true, response: JSON.stringify(output) });
      },
    });
    const { id } = s.create(input);
    await run(s);
    await Promise.allSettled([s.research(id), s.research(id)]);
    const m = s.all()[0];
    assert.equal(
      m.analysis.state,
      Object.keys(patch).length ? "Fallback" : "Applied",
    );
    assert.equal(m.verdict, "Corroborated");
    assert.equal(m.status, "Review required");
    assert.equal(s.capabilities().remaining, 8);
    await assert.rejects(s.research(id));
  }
});
