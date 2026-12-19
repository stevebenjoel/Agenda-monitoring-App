import assert from "node:assert/strict";
import test from "node:test";
import { verifyData } from "../backend/verify-data.mjs";
import { registry, pull } from "../backend/registry.mjs";
import { validateObservation } from "../data/observations.mjs";
import { analyze, describe } from "../src/indicatorAnalysis.ts";
test("all code policies and archived observations reconcile with the release", () =>
  assert.equal(verifyData(), 680050));
test("adverse series, descriptive totals, missing peers and parity", () => {
  for (const code of [
    "SH.STA.ODFC.ZS",
    "SH.ANM.CHLD.ZS",
    "EN.ATM.PM25.MC.M3",
    "SH.DYN.AIDS.ZS",
    "SI.POV.GINI",
    "VC_DTH_TOTR",
  ])
    assert.equal(describe({ code, name: "" }, "").direction, "lower", code);
  for (const code of ["EG.ELC.ACCS.ZS", "IT.NET.USER.ZS", "SH.H2O.BASW.ZS"])
    assert.equal(describe({ code, name: "" }, "").direction, "higher");
  for (const code of ["SP.POP.TOTL", "unknown", "NY.GDP.MKTP.CN"])
    assert.equal(describe({ code, name: "" }, "").direction, "context");
  const members = ["A", "B", "C"].map((code) => ({ code, name: code }));
  const values = { A: { 2024: 0.9 }, B: { 2024: 1.1 }, C: { 2024: 1 } };
  const model = analyze(members, values, 2024, 2020, "parity", false, 0);
  assert.deepEqual(
    model.rows.map((r) => [r.rank, r.gap]),
    [
      [2, 0.1],
      [2, 0.1],
      [1, 0],
    ],
  );
  assert.equal(model.median, 1);
  assert.equal(
    analyze(members, { A: values.A }, 2024, 2020, "higher", false).rows[0].rank,
    null,
  );
  assert.equal(
    analyze(members, values, 2024, 2020, "context", false, 0).benchmark,
    null,
  );
});
test("stale releases cannot displace snapshots and invalid measurements fail", async () => {
  assert.throws(() => validateObservation("EG.ELC.ACCS.ZS", 101));
  assert.throws(() => validateObservation("SG_NHR_CMPLNC", 1.5));
  assert.throws(() => validateObservation("SP.POP.TOTL", -1));
  validateObservation("SE.PRM.ENRR", 105);
  const code = "SP.POP.TOTL";
  assert.equal(
    (await registry({ get: async () => ({ updated: "2020-01-01" }) }, code))
      .origin,
    "Snapshot",
  );
  await assert.rejects(
    pull(
      { provider: "WDI", code },
      async () => Response.json([{ lastupdated: "2020-01-01" }, []]),
      Date.now(),
    ),
    /Stale/,
  );
});
