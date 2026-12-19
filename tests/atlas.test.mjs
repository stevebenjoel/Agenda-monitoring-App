import test from "node:test";
import assert from "node:assert/strict";
import {
  countries,
  years,
  metrics,
  value,
  median,
  summarize,
  seriesFor,
  regions,
  paint,
} from "../src/atlasData.ts";
import { members } from "../data/members.mjs";
import { target } from "../research/connectors.mjs";
import { plan } from "../research/plan.mjs";
test("atlas is consistent with 55 AU members and five geographical groupings", () => {
  assert.equal(countries.length, 55);
  assert.deepEqual(
    countries.map(({ path, x, y, ...c }) => c),
    members,
  );
  assert.deepEqual(
    regions.map((r) => seriesFor(r).length),
    [9, 14, 7, 10, 15],
  );
  assert.equal(new Set(countries.map((c) => c.code)).size, 55);
  for (const { x, y, path } of countries) {
    assert.ok(x > 0 && x < 770 && y > 0 && y < 624);
    assert.match(path, /^M[MLZ0-9.,-]+Z$/);
  }
  assert.equal(seriesFor("North Africa").includes("ESH"), true);
  assert.equal(seriesFor("Central Africa").includes("BDI"), true);
});
test("ten years of observations, missing values remain null and no silent territory substitution", () => {
  assert.equal(years.length, 10);
  assert.deepEqual(
    metrics.map(
      (_, i) => countries.filter((c) => value(c.code, i, 2024) != null).length,
    ),
    [54, 50, 51],
  );
  for (const [i, m] of metrics.entries()) {
    assert.match(m.sha256, /^[a-f0-9]{64}$/);
    for (const c of countries)
      for (const y of years) {
        const v = value(c.code, i, y);
        assert.ok(v === null || (Number.isFinite(v) && v >= 0 && v <= 100));
      }
    assert.equal(value("ESH", i, 2024), null);
  }
  assert.equal(value("NGA", 0, 2024), 62.5);
  assert.equal(value("NGA", 0, 2025), null);
  assert.notEqual(paint(0), paint(null));
});
test("scenario shortfalls are nonnegative, preserve missing and use percentage points", () => {
  assert.equal(median([10, 90, 20, 60]), 40);
  assert.equal(median([]), null);
  const n = summarize(["NGA", "NGA"], 0, 2024, 2019, 80);
  assert.equal(n.count, 1);
  assert.equal(n.gap, 17.5);
  assert.ok(Math.abs(n.change - 7.1) < 1e-6);
  assert.equal(summarize(["NGA"], 0, 2024, 2019, 50).gap, 0);
  const absent = summarize(["ESH"], 0, 2024, 2019, 80);
  assert.equal(absent.gap, null);
  assert.equal(absent.below, 0);
  const r = summarize(seriesFor("East Africa"), 1, 2024, 2019, 80);
  assert.equal(r.count, 11);
  assert.equal(r.paired, 11);
  assert.ok(Math.abs(r.change - 11.18379974) < 1e-6);
});
test("new local geographies do not expand the external provider allowlist", () => {
  const m = plan({
    country: "UGA",
    objective: "Rural broadband rollout",
    year: 2024,
    region: "East Africa",
    depth: "Rapid",
    cap: 10,
  });
  assert.equal(m.country, "UGA");
  assert.equal(target(m), null);
  assert.throws(() => plan({ ...m, region: "West Africa" }));
});
