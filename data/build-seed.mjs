import { readFileSync, writeFileSync } from "node:fs";
import { crc32, inflateRawSync, gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { normalize, wdiCodes } from "./observations.mjs";
import metrics from "./indicators.json" with { type: "json" };

// Verify the complete WDICSV entry independently of the other ZIP members.
import { createHash } from "node:crypto";
import atlas from "../src/atlas.json" with { type: "json" };
import { archiveSources } from "./archive-sources.mjs";
const provenance = { inputs: {}, series: {} };
const sha = (s) => createHash("sha256").update(s).digest("hex");
function input(id) {
  const file = ".local/phase44-" + id + (id === "WDI" ? ".zip" : ".json");
  const bytes = readFileSync(file),
    meta = JSON.parse(readFileSync(file + ".meta"));
  const updated = new Date(meta.modified || meta.retrieved)
    .toISOString()
    .slice(0, 10);
  provenance.inputs[id] = { ...meta, updated, sha256: sha(bytes) };
  return bytes;
}
const archive = input("WDI");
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
      data.get(id).push({
        countryiso3code,
        indicator: { id },
        date: years[i],
        value: Number(v),
      });
  }
}
assert.equal(new Set(metrics.map((m) => m.code)).size, 827);
const seed = {};
let count = 0;
for (const m of metrics) {
  const { code } = m;
  let rows = data.get(code);
  if (m.provider === "UN") {
    const payload = JSON.parse(input(code));
    assert.equal(payload.totalElements, payload.data.length);
    rows = payload.data;
  } else assert.equal(coverage.get(code)?.size, 54, code);
  const result = normalize(
    m,
    rows,
    new Date(
      provenance.inputs[m.provider === "UN" ? code : "WDI"].retrieved,
    ).getUTCFullYear(),
  );
  if (!Object.keys(result.values).length) continue;
  count += Object.values(result.values).reduce(
    (s, r) => s + Object.keys(r).length,
    0,
  );
  const source = m.provider === "UN" ? code : "WDI";
  const updated = provenance.inputs[source].updated;
  provenance.series[code] = {
    source,
    count: Object.values(result.values).reduce(
      (n, h) => n + Object.keys(h).length,
      0,
    ),
    sha256: sha(JSON.stringify({ ...result, updated })),
  };
  seed[code] = gzipSync(JSON.stringify({ ...result, updated })).toString(
    "base64",
  );
}
assert(Object.keys(seed).length >= 822 && count > 670000);
atlas.sources = archiveSources(seed, provenance);
writeFileSync("src/atlas.json", JSON.stringify(atlas));
writeFileSync(
  "data/indicator-provenance.json",
  JSON.stringify(provenance, null, 2) + "\n",
);
console.log(Object.keys(seed).length, count);
writeFileSync("data/indicator-seed.json", JSON.stringify(seed, null, 1) + "\n");
