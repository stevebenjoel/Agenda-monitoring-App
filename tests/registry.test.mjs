import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import {
  registry,
  registrySettings,
  registryTick,
  pull,
} from "../backend/registry.mjs";
import { m49, wdiCodes, normalize } from "../data/observations.mjs";
import { members } from "../data/members.mjs";
const metric = { provider: "WDI", code: "SP.POP.TOTL" };
const observation = (value, date = "2023") => ({
  countryiso3code: "NGA",
  indicator: { id: metric.code },
  date,
  value,
});
const response = (rows) =>
  Response.json([{ page: 1, pages: 1, total: rows.length }, rows]);
test("unique registry codes, valid goals, geographies and public sample", async () => {
  const { series, goals } = await registry(null);
  assert.ok(series.length >= 300);
  assert.equal(new Set(series.map((x) => x.code)).size, series.length);
  assert.equal(new Set(series.map((x) => x.goal)).size, 20);
  assert.equal(
    new Set(series.map((x) => goals.find((g) => g.id === x.goal).aspiration))
      .size,
    7,
  );
  assert.deepEqual(Object.keys(m49).sort(), members.map((m) => m.code).sort());
  assert.equal(new Set(Object.values(m49)).size, 55);
  assert.ok(!wdiCodes.includes("ESH"));
  assert.equal(await registry(null, "constructor"), null);
  assert.ok((await registry(null, metric.code)).values.NGA[2020] > 0);
  assert.ok((await registry(null, "SG_NHR_CMPLNC")).values.NGA);
  assert.ok(series.filter((x) => x.goal === 8).every((x) => x.context));
});
test("UN pages keep global totals only and retain reported zeros", async () => {
  const m = { provider: "UN", code: "VC_DTH_TOTR" };
  const row = {
    series: m.code,
    geoAreaCode: "566",
    timePeriodStart: 2023,
    dimensions: { "Reporting Type": "G", Sex: "BOTHSEX" },
    attributes: { Units: "PER_100000_POP" },
    value: "0",
  };
  const result = await pull(
    m,
    (url) => {
      const u = new URL(url);
      assert.equal(u.hostname, "unstats.un.org");
      const pageNumber = Number(u.searchParams.get("page"));
      return Response.json({
        pageNumber,
        totalPages: 2,
        totalElements: 2,
        data: [
          pageNumber === 1
            ? row
            : { ...row, dimensions: { ...row.dimensions, Sex: "FEMALE" } },
        ],
      });
    },
    Date.now(),
  );
  assert.deepEqual(result.values, { NGA: { 2023: 0 } });
  assert.throws(() => normalize(m, [row, row], 2025));
  assert.throws(() =>
    normalize(
      m,
      [row, { ...row, timePeriodStart: 2024, attributes: { Units: "NUMBER" } }],
      2025,
    ),
  );
});
test("scheduled refresh leases exclude replicas, preserve last success and retry incomplete pages", async () => {
  const { db, clock, advance } = fixture();
  let calls = 0;
  const settings = () => ({ queue: [metric], next: 0, hours: 12 });
  const run = () =>
    registryTick(
      db,
      settings(),
      (url) => {
        assert.equal(new URL(url).hostname, "api.worldbank.org");
        calls++;
        return calls === 1
          ? response([observation(0), observation(null, "2022")])
          : Response.json([{ page: 1, pages: 1, total: 2 }, [observation(1)]]);
      },
      clock,
    );
  await Promise.all([run(), run()]);
  assert.equal(calls, 1);
  assert.deepEqual((await registry(db, metric.code)).values, {
    NGA: { 2023: 0 },
  });
  advance(12 * 3600000);
  await run();
  const last = await registry(db, metric.code);
  assert.equal(last.state, "Retry");
  assert.equal(last.values.NGA[2023], 0);
  await run();
  assert.equal(calls, 2);
});
test("worker is opt-in and observes global pause", async () => {
  assert.equal(registrySettings({}), null);
  assert.throws(() =>
    registrySettings({ ARD_REGISTRY_SOURCES: "https://example.org" }),
  );
  const { run, act, db } = fixture();
  const config = registrySettings({ ARD_REGISTRY_SOURCES: "WDI,UN" });
  assert.equal(config.queue.length, (await registry(null)).series.length);
  const worker = run({ registry: config, send: () => response([]) });
  await act({ action: "pauseAll", value: true });
  await worker.tick();
  assert.equal(await db.count("indicatorJobs"), 0);
  await act({ action: "pauseAll", value: false });
  await worker.tick();
  assert.equal(await db.count("indicatorJobs"), 1);
});
