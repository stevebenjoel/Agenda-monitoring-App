// Build only from local files. No fetch, environment secrets or runtime provider.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { members } from "./members.mjs";
const input = (name) => readFileSync(".local/" + name);
const hash = (name) => createHash("sha256").update(input(name)).digest("hex");
const features = JSON.parse(input("boundaries.json")).features;
const years = Array.from({ length: 10 }, (_, i) => 2015 + i);
const indicators = ["EG.ELC.ACCS.ZS", "IT.NET.USER.ZS", "SH.H2O.BASW.ZS"];
const sources = indicators.map((code) => {
  const lines = input(code + ".csv")
    .toString()
    .replaceAll("\r", "")
    .split("\n");
  const cells = (line) =>
    [...line.matchAll(/"((?:[^"]|"")*)",/g)].map((x) =>
      x[1].replaceAll('""', '"'),
    );
  const [label, updated] = cells(lines[2]);
  assert.equal(label, "Last Updated Date");
  assert.match(updated, /^\d{4}-\d\d-\d\d$/);
  const header = cells(lines[4]);
  const rows = lines.slice(5).filter(Boolean).map(cells);
  const values = {};
  for (const member of members) {
    const found = rows.filter((r) => r[1] === member.seriesCode);
    if (member.seriesCode === null) continue;
    assert.equal(found.length, 1, member.code);
    const [r] = found;
    assert.equal(r[3], code);
    assert.equal(r.length, header.length);
    values[member.code] = years.map((y) => {
      const raw = r[header.indexOf(String(y))];
      if (raw === "") return null;
      const value = Number(raw);
      assert.ok(
        Number.isFinite(value) && value >= 0 && value <= 100,
        member.code + " " + code + " " + raw,
      );
      return value;
    });
  }
  console.log(
    code,
    years.map((y, i) => [
      y,
      Object.values(values).filter((v) => v[i] != null).length,
    ]),
  );
  return { code, updated, sha256: hash(code + ".zip"), values };
});
// Equirectangular display at the scale of the continent. Preserve interior rings.
function xy([lon, lat]) {
  return [Math.round((lon + 29) * 80) / 10, Math.round((41 - lat) * 80) / 10];
}
function shape({ geometry: g }) {
  const rings = g.type === "Polygon" ? g.coordinates : g.coordinates.flat();
  return rings.map((ring) => "M" + ring.map(xy).join("L") + "Z").join("");
}
const countries = members.map((m) => {
  const parts = features.filter(
    (f) =>
      f.properties.ISO_A3 === m.code ||
      (m.code === "SOM" && f.properties.ADM0_A3 === "SOL"),
  );
  const p = parts.find((f) => f.properties.ISO_A3 === m.code).properties;
  const [x, y] = xy([p.LABEL_X, p.LABEL_Y]);
  return { ...m, x, y, path: parts.map(shape).join("") };
});
assert.equal(new Set(countries.map((c) => c.code)).size, 55);
writeFileSync(
  "src/atlas.json",
  JSON.stringify({
    version: "2026-12-16",
    boundaryHash: hash("boundaries.json"),
    years,
    sources,
    countries,
  }),
);
