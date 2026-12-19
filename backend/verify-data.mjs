import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import metrics from "../data/indicators.json" with { type: "json" };
import seed from "../data/indicator-seed.json" with { type: "json" };
import provenance from "../data/indicator-provenance.json" with { type: "json" };
import atlas from "../src/atlas.json" with { type: "json" };
import policy from "../src/indicatorPolicy.json" with { type: "json" };
import { archiveSources, years } from "../data/archive-sources.mjs";
import {
  start,
  m49,
  wdiCodes,
  validateObservation,
} from "../data/observations.mjs";
export function verifyData() {
  const codes = metrics.map((m) => m.code).sort();
  assert.equal(new Set(codes).size, 827);
  assert.deepEqual(Object.values(policy).flat().sort(), codes);
  assert.deepEqual(
    Object.keys(seed).sort(),
    Object.keys(provenance.series).sort(),
  );
  assert.deepEqual(
    codes.filter((code) => !seed[code]),
    [
      "DC.ODA.TLDC.CD",
      "DC.ODA.TLDC.GN.ZS",
      "DC.ODA.TOTL.CD",
      "DC.ODA.TOTL.GN.ZS",
      "DC.ODA.TOTL.KD",
    ],
  );
  let total = 0;
  for (const { code, provider } of metrics) {
    const source = provider === "UN" ? code : "WDI";
    const input = provenance.inputs[source];
    assert.equal(
      new URL(input.url).origin,
      provider === "UN"
        ? "https://unstats.un.org"
        : "https://databank.worldbank.org",
    );
    assert.match(input.sha256, /^[a-f0-9]{64}$/);
    assert.equal(
      input.updated,
      new Date(input.modified || input.retrieved).toISOString().slice(0, 10),
    );
    if (!seed[code]) continue;
    const record = provenance.series[code];
    assert.equal(record.source, source);
    const bytes = gunzipSync(Buffer.from(seed[code], "base64"));
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      record.sha256,
      code,
    );
    const { values, updated, unit } = JSON.parse(bytes);
    assert.equal(updated, input.updated);
    assert.equal(!!unit, provider === "UN");
    let count = 0;
    for (const [iso, h] of Object.entries(values)) {
      assert(
        provider === "UN" ? Object.hasOwn(m49, iso) : wdiCodes.includes(iso),
        iso,
      );
      for (const [year, value] of Object.entries(h)) {
        assert(
          /^\d{4}$/.test(year) &&
            +year >= start &&
            +year <= Number(input.retrieved.slice(0, 4)),
          code,
        );
        validateObservation(code, value);
        count++;
      }
    }
    assert(count > 0 && count === record.count, code);
    total += count;
  }
  assert.equal(Object.keys(seed).length, 822);
  assert.deepEqual(atlas.years, years);
  assert.deepEqual(atlas.sources, archiveSources(seed, provenance));
  return total;
}
