import test from "node:test";
import assert from "node:assert/strict";
import definitions from "../data/indicators.json" with { type: "json" };
import {
  mapping,
  currentMapping,
  projectReading,
} from "../backend/indicator-links.mjs";
import { awardCard } from "../backend/impact.mjs";
import { matches } from "../backend/awards.mjs";
import { lab, doc, moderate, editor, citizen } from "./impact-fixture.mjs";
import { automaticAwards } from "./automatic-awards-fixture.mjs";
import { review } from "./awards-fixture.mjs";
import { dispatchFixture } from "./dispatch-fixture.mjs";
import { progressView } from "../backend/progress.mjs";

const series = "EG.FEC.RNEW.ZS",
  other = "EG.ELC.RNEW.ZS";
const link = {
  series,
  linkConfirmed: true,
  contribution: "Reviewed household access to renewable energy.",
};
test("all registered definitions support reviewed project readings with a versioned mapping", () => {
  assert.equal(new Set(definitions.map((m) => m.code)).size, 827);
  for (const m of definitions) {
    const link = mapping(m.code);
    assert.ok(currentMapping(link, m.goal));
    assert.ok(!currentMapping({ ...link, fingerprint: "changed" }, m.goal));
    const fields = { baseline: 1, target: 2, unit: "project units" };
    assert.equal(
      projectReading(
        { ...doc(0), ...fields, series: m.code },
        { link, ...fields },
      ).series,
      m.code,
    );
  }
});
test("assessment freezes a decreasing decimal target, requires independent evidence and checks nomination scope", async () => {
  const fields = {
    series: "EG.ELC.ACCS.ZS",
    baseline: 10.5,
    target: 0.5,
    unit: "hours",
  };
  await assert.rejects(lab(fields));
  await assert.rejects(lab({ ...fields, ...link }));
  const f = await lab({ ...fields, linkConfirmed: true });
  const entry = { ...doc(0), ...fields, actual: 5.5 };
  for (const change of [{ baseline: 0 }, { unit: "days" }, { series: other }])
    await assert.rejects(f.act({ ...entry, ...change }, citizen));
  for (let i = 0; i < 6; i++) {
    await f.act(i ? doc(i) : entry, citizen);
    await f.act(moderate((await f.view()).inbox[0].id));
  }
  const { card, outcome } = await f.view();
  assert.equal(outcome.reference.country, "NGA");
  assert.equal(card.rows[0].value, 50);
  assert.equal(card.score, 71);
  await f.act({ action: "issue", hash: card.hash, consent: true }, editor);
  const saved = await awardCard(f.db, (await f.db.list("scorecards"))[0].$id);
  const rules = {
    series: fields.series,
    period: saved.card.period,
    threshold: 70,
    category: "Development impact",
    area: "Continental",
  };
  assert.ok(matches(rules, saved.card));
  assert.ok(!matches({ ...rules, series }, saved.card));
});
test("project performance is filtered before aggregation and publishes only the reviewed indicator code", async () => {
  for (const change of [
    { linkConfirmed: false },
    { contribution: "short" },
    { series: "EG.ELC.ACCS.ZS" },
    { series: "unknown" },
  ])
    await assert.rejects(dispatchFixture({ ...link, ...change }));
  const f = await dispatchFixture(link);
  const progress = (code) =>
    progressView(f.db, f.staff, "2026", "GHA", false, code);
  assert.equal((await progress(series)).projects.length, 1);
  assert.equal((await progress(other)).projects.length, 0);
  await f.publish();
  const { items } = await f.desk();
  assert.equal(items[0].series, series);
  assert.doesNotMatch(
    JSON.stringify(items),
    /Reviewed household|national|fingerprint/,
  );
});
test("automatic nominations exclude unrelated projects and recheck withdrawn benchmarks", async () => {
  await assert.rejects(automaticAwards({ series: "unknown" }, link));
  for (const code of [other, series]) {
    const a = await automaticAwards({ series: code }, link);
    a.go("start");
    await a.tick();
    const round = (await a.view(review)).round;
    assert.equal(round.series, code);
    assert.equal(round.entries.length, code === series ? 1 : 0);
    if (code !== series) continue;
    assert.equal(round.entries[0].card.score, 50);
    await a.f.act({ ...a.f.verify, version: 1, withdraw: true });
    assert.equal((await a.view(review)).round.entries[0].current, false);
  }
});
