// Build only from local files. No fetch, environment secrets or runtime provider.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { members } from "./members.mjs";
const input = (name) => readFileSync(".local/" + name);
const hash = (name) => createHash("sha256").update(input(name)).digest("hex");
const features = JSON.parse(input("boundaries.json")).features;
import { archiveSources, years } from "./archive-sources.mjs";
import seed from "./indicator-seed.json" with { type: "json" };
import provenance from "./indicator-provenance.json" with { type: "json" };
const sources = archiveSources(seed, provenance);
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
