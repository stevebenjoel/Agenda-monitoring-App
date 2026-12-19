import test from "node:test";
import assert from "node:assert/strict";
import {
  analyze,
  describe,
  preferredYear,
  scaleFor,
} from "../src/indicatorAnalysis.ts";
import { registry } from "../backend/registry.mjs";
import { members } from "../data/members.mjs";

const sample = members.slice(0, 5);
const values = Object.fromEntries(
  sample.map(({ code }, i) => [
    code,
    i === 4
      ? { 2020: 7 }
      : { 2020: [0, 10, 10, -1][i], 2025: [0, 5, 5, -2][i] },
  ]),
);
test("competition ranking, negative amounts, zeros and one-sided gaps", () => {
  const low = analyze(sample, values, 2025, 2020, "lower", false, 0);
  assert.deepEqual(
    low.rows.map((r) => r.rank),
    [2, 3, 3, 1, null],
  );
  assert.deepEqual(
    low.rows.map((r) => r.gap),
    [0, 5, 5, 0, null],
  );
  assert.equal(low.median, 2.5);
  const high = analyze(sample, values, 2025, 2020, "higher", false);
  assert.deepEqual(
    high.rows.map((r) => r.rank),
    [3, 1, 1, 4, null],
  );
  assert.equal(high.shortfalls[0].gap, 4.5);
  assert.equal(high.rows[4].change, null);
  assert.equal(
    analyze(sample, values, 2024, 2020, "higher", false).median,
    null,
  );
  assert.equal(
    analyze(sample, values, 2025, 2020, "higher", false, null).rows[0].gap,
    null,
  );
});
test("local currencies compare only paired changes from positive baselines", () => {
  const model = analyze(sample, values, 2025, 2020, "higher", true);
  assert.deepEqual(
    model.rows.map((r) => r.level),
    [null, -50, -50, null, null],
  );
  assert.equal(model.rows[3].end, -2);
  assert.equal(
    describe({ name: "GDP (current LCU)", code: "NY.GDP.MKTP.CN" }, "")
      .relative,
    true,
  );
  assert.equal(
    describe({ name: "Mortality rate", code: "SH.DYN.MORT" }, "").direction,
    "lower",
  );
  assert.equal(
    describe({ name: "Population", code: "SP.POP.TOTL" }, "").suffix,
    "",
  );
});
test("suggested year ignores sparse releases and map supports arbitrary ranges", () => {
  assert.equal(preferredYear({ ...values, extra: { 2026: 10 } }, 2026), 2025);
  assert.equal(preferredYear({}, 2024), 2024);
  const map = scaleFor([-100, 100], "");
  assert.deepEqual([-100, 0, 100, null].map(map.scale), [0, 50, 100, null]);
  assert.equal(scaleFor([2, 2], "").scale(2), 50);
  assert.equal(scaleFor([], "").scale(null), null);
});
test("every registry series yields a 55-member dashboard, bounded map and consistent ranks", async () => {
  const { series } = await registry(null);
  assert.ok(series.length >= 827);
  let populated = 0;
  for (const metric of series) {
    const data = await registry(null, metric.code);
    const style = describe(metric, data.unit);
    const year = preferredYear(data.values, 2026);
    const result = analyze(
      members,
      data.values,
      year,
      Math.max(year - 5, 2000),
      style.direction,
      style.relative,
    );
    const { scale } = scaleFor(
      result.ranked.map((r) => r.level),
      style.suffix,
    );
    assert.equal(result.rows.length, 55);
    assert.equal(result.missing.length + result.ranked.length, 55);
    if (result.ranked.length) populated++;
    for (const r of result.rows) {
      if (
        r.level === null ||
        style.direction === "context" ||
        result.ranked.length < 2
      ) {
        assert.equal(r.gap, null);
        assert.equal(r.rank, null);
        continue;
      }
      assert.ok(Number.isFinite(r.gap) && r.gap >= 0);
      assert.ok(scale(r.level) >= 0 && scale(r.level) <= 100);
      assert.ok(r.rank >= 1 && r.rank <= result.ranked.length);
    }
  }
  assert.ok(populated >= 800);
});
