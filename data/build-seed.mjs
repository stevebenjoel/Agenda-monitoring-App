import { readFileSync, writeFileSync } from "node:fs";
import { crc32, inflateRawSync, gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { normalize, wdiCodes } from "./observations.mjs";
import metrics from "./indicators.json" with { type: "json" };

// Verify the complete WDICSV entry independently of the other ZIP members.
const archive = readFileSync(".local/phase37-WDI.zip");
assert.equal(archive.readUInt32LE(0), 0x04034b50);
assert.equal(archive.toString("ascii", 30, 40), "WDICSV.csv");
const offset = 30 + archive.readUInt16LE(26) + archive.readUInt16LE(28);
const { buffer, engine } = inflateRawSync(archive.subarray(offset), {
  info: true,
});
const trailer = offset + engine.bytesWritten;
assert.equal(archive.readUInt32LE(trailer), 0x08074b50);
assert.equal(archive.readUInt32LE(trailer + 4), crc32(buffer));
assert.equal(archive.readUInt32LE(trailer + 8), engine.bytesWritten);
assert.equal(archive.readUInt32LE(trailer + 12), buffer.length);
const data = new Map(
  metrics.filter((m) => m.provider === "WDI").map((m) => [m.code, []]),
);
const lines = buffer.toString().split(/\r?\n/);
const years = lines[0].split(",").slice(4);
assert.equal(years[40], "2000");
const coverage = new Map();
for (const line of lines.slice(1)) {
  const record =
    /^"(?:[^"]|"")*","([A-Z]{3})","(?:[^"]|"")*","([^"]+)",(.*)$/.exec(line);
  if (!record) continue;
  const [, countryiso3code, id, cells] = record;
  if (!wdiCodes.includes(countryiso3code) || !data.has(id)) continue;
  const found = coverage.get(id) ?? new Set();
  found.add(countryiso3code);
  coverage.set(id, found);
  const values = cells.split(",");
  for (let i = 40; i < values.length; i++) {
    const v = values[i].replaceAll('"', "");
    if (v)
      data
        .get(id)
        .push({
          countryiso3code,
          indicator: { id },
          date: years[i],
          value: Number(v),
        });
  }
}
const files = { VC_DTH_TOTR: "conflict", GB_XPD_CULNAT_PBPV: "cul" };
const seed = {};
let count = 0;
for (const m of metrics) {
  const { code } = m;
  let rows = data.get(code);
  if (m.provider === "UN") {
    const payload = JSON.parse(
      readFileSync(".local/phase37-" + (files[code] ?? code) + ".json"),
    );
    assert.equal(payload.totalElements, payload.data.length);
    rows = payload.data;
  } else assert.equal(coverage.get(code)?.size, 54, code);
  const result = normalize(m, rows, 2026);
  if (!Object.keys(result.values).length) continue;
  count += Object.values(result.values).reduce(
    (s, r) => s + Object.keys(r).length,
    0,
  );
  const updated = m.provider === "UN" ? "2026-12-17" : "2026-12-16";
  seed[code] = gzipSync(JSON.stringify({ ...result, updated })).toString(
    "base64",
  );
}
console.log(Object.keys(seed).length, count);
writeFileSync("data/indicator-seed.json", JSON.stringify(seed, null, 1) + "\n");
