import assert from "node:assert/strict";
import test from "node:test";
import { fixture, ticks } from "./hosted-fixture.mjs";
import { publishing, draft } from "./publication-fixture.mjs";
import { registry, registryTick } from "../backend/registry.mjs";
import { indicators, observe, studies } from "../backend/studies.mjs";
import { design, metrics } from "../backend/intelligence.mjs";
import { study, studyLines, matchSeries } from "../src/study.ts";
import { questionScope } from "../research/briefing.mjs";
import { pdf } from "../backend/render-publication.mjs";
import { buildEdition, exportData } from "../backend/editions.mjs";
import { options } from "../backend/director.mjs";
const metric = indicators.get("SP.POP.TOTL");
test("all registered series are selectable by code and supported by research, Ask and editions", async () => {
  assert.equal(metrics.length, indicators.size);
  assert.ok(metrics.length >= 827);
  let editions = 0;
  for (const m of indicators.values()) {
    const x = {
      country: "NGA",
      region: "West Africa",
      metric: m.code,
      objective: "Study this series",
      period: 2024,
    };
    const cp = design(x, options(x));
    assert.deepEqual(cp.goals, [m.goal]);
    assert.equal(cp.series.code, m.code);
    assert.equal(matchSeries("Show " + m.code + " in Nigeria", [m]), m.code);
    const data = await registry(null, m.code);
    const [iso, obs] = Object.entries(data.values)[0] ?? ["NGA", {}];
    const year = Number(Object.keys(obs).at(-1) ?? 2024);
    const base = Math.max(2000, year - 5);
    const [row] = await studies(null, {
      code: m.code,
      places: [iso],
      lang: "fr",
      year,
      base,
      revision: data.revision,
    });
    assert.equal(row.level, obs[year] ?? null);
    if (row.level !== null && year > base) {
      const d = await buildEdition(
        null,
        { place: iso, metric: m.code, year, base },
        1,
        Date.now(),
      );
      assert.equal(d.indicators[0].level, row.level);
      assert.ok(JSON.stringify(d, null, 2).length < 9000);
      assert.equal(
        JSON.parse(exportData(d, "json")).indicators[0].level,
        row.level,
      );
      assert.ok(exportData(d, "csv").toString().includes(m.code));
      assert.equal(
        (await pdf(d)).toString("latin1").match(/\/Type \/Page\b/g).length,
        2,
        m.code,
      );
      editions++;
    }
  }
  assert.ok(editions > 800);
});
test("annual projection requires a stable consecutive cohort, respects bounds and separates source units", () => {
  const trend = { 2020: 0, 2021: 2, 2022: 4, 2023: 6 };
  const get = (values, m = metric) =>
    study(m, { values, unit: "" }, "AFR", ["NGA", "GHA"], 2020, 2023);
  const r = get({ NGA: trend });
  assert.equal(r.forecast.estimate, 8);
  assert.equal(r.forecast.error, 0);
  assert.equal(r.change, 6);
  assert.doesNotMatch(studyLines(r).join(" "), /%| pp/);
  assert.equal(get({ NGA: trend, GHA: { 2022: 1 } }).forecast, null);
  assert.equal(get({ NGA: { 2020: 2, 2022: 4, 2023: 7 } }).forecast, null);
  assert.equal(
    get({ NGA: trend }, indicators.get("NY.GDP.PCAP.CN")).level,
    null,
  );
  assert.equal(
    get(
      { NGA: { 2020: 70, 2021: 80, 2022: 90, 2023: 100 } },
      indicators.get("IT.NET.USER.ZS"),
    ).forecast,
    null,
  );
  assert.equal(
    get({ NGA: trend }, indicators.get("SG_NHR_CMPLNC")).forecast,
    null,
  );
});
test("Director reads the worker revision and rejects stale Ask bindings", async () => {
  const f = fixture();
  const seed = await registry(f.db, metric.code);
  await registryTick(
    f.db,
    { queue: [metric], hours: 20, next: 0 },
    () =>
      Response.json([
        { page: 1, pages: 1, total: 1 },
        [
          {
            indicator: { id: metric.code },
            countryiso3code: "NGA",
            date: "2024",
            value: 123456789,
          },
        ],
      ]),
    f.clock,
  );
  await assert.rejects(
    studies(f.db, {
      code: metric.code,
      revision: seed.revision,
      year: 2024,
      base: 2019,
      places: ["NGA"],
      lang: "en",
    }),
  );
  await f.request("population", { metric: metric.code });
  await ticks(f.run());
  const j = (await f.view()).jobs[0];
  assert.equal(j.state, "Review required");
  assert.equal(j.cp.refs[0].value, 123456789);
  assert.equal(j.cp.refs[0].origin, "Worker");
  assert.doesNotMatch(j.cp.summary.findings[0], /%/);
  assert.equal((await observe(f.db, metric.code, "NGA")).level, 123456789);
});
test("question scope and named aliases resolve without mixing competing indicators", () => {
  assert.equal(
    matchSeries("GDP per capita in Nigeria", Array.from(indicators.values())),
    "NY.GDP.PCAP.CD",
  );
  assert.equal(
    matchSeries("unemployment and inflation", Array.from(indicators.values())),
    null,
  );
  assert.deepEqual(
    questionScope("Population in Nigeria and Ghana, 2019 to 2024"),
    { places: ["NGA", "GHA"], dates: [2019, 2024] },
  );
});
test("reviewed annual edition freezes observations and projections across all export formats", async () => {
  const f = publishing();
  await f.act(f.staff, { ...draft, metric: metric.code, base: 2000 });
  await f.tick();
  const [e] = (await f.read(f.admin)).items;
  assert.equal(e.state, "Review");
  await f.act(f.admin, {
    id: e.id,
    version: e.version,
    digest: e.digest,
    action: "publish",
    consent: true,
    reason: "Checked published measurements",
  });
  const old = await f.read(null, e.id, "json");
  const d = JSON.parse(old);
  assert.equal(d.indicators[0].forecast.year, 2025);
  assert.doesNotMatch(d.finding, /%/);
  assert.match((await f.read(null, e.id, "csv")).toString(), /forecast_year/);
  assert.equal(
    (await f.read(null, e.id, "pdf")).subarray(0, 4).toString(),
    "%PDF",
  );
  assert.equal(
    (await f.read(null, e.id, "pptx")).subarray(0, 2).toString(),
    "PK",
  );
  await registryTick(
    f.db,
    { queue: [metric], hours: 12, next: 0 },
    () =>
      Response.json([
        { page: 1, pages: 1, total: 1 },
        [
          {
            indicator: { id: metric.code },
            countryiso3code: "NGA",
            date: "2024",
            value: 999,
          },
        ],
      ]),
    f.clock,
  );
  assert.deepEqual(await f.read(null, e.id, "json"), old);
});
