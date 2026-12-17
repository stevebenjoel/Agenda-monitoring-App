import definitions from "../data/indicators.json" with { type: "json" };
import { registry } from "./registry.mjs";
import { study, studyLines } from "../src/study.ts";
import { countries, seriesFor } from "../src/atlasData.ts";
import { scopes, languages } from "../research/briefing.mjs";
export const indicators = new Map(definitions.map((m) => [m.code, m]));
export function validateStudy(s) {
  if (
    !indicators.has(s?.code) ||
    !languages.includes(s.lang) ||
    !Array.isArray(s.places) ||
    s.places.length < 1 ||
    s.places.length > 5 ||
    !s.places.every((p) => scopes.includes(p)) ||
    !Number.isInteger(s.base) ||
    !Number.isInteger(s.year) ||
    s.base < 2000 ||
    s.base > s.year ||
    s.year > new Date().getUTCFullYear() ||
    typeof s.revision !== "string" ||
    !/^[a-f0-9]{64}$/.test(s.revision)
  )
    throw Error("Invalid series request");
  return {
    code: s.code,
    lang: s.lang,
    places: [...new Set(s.places)],
    year: s.year,
    base: s.base,
    revision: s.revision,
  };
}
export function codesFor(place) {
  return place === "AFR" ? countries.map((c) => c.code) : seriesFor(place);
}
export async function studies(db, s) {
  const spec = validateStudy(s);
  const data = await registry(db, spec.code);
  if (data.revision !== spec.revision) throw Error("Series changed");
  return spec.places.map((place) =>
    study(
      indicators.get(spec.code),
      data,
      place,
      codesFor(place),
      spec.base,
      spec.year,
    ),
  );
}
export async function observe(db, code, place, base, year) {
  const metric = indicators.get(code);
  if (!metric || !scopes.includes(place))
    throw Error("Unknown indicator or geography");
  const data = await registry(db, code);
  const codes = codesFor(place);
  if (year === undefined) {
    const years = codes.flatMap((id) =>
      Object.keys(data.values[id] ?? {}).map(Number),
    );
    year = years.length ? Math.max(...years) : new Date().getUTCFullYear();
    base = Math.max(2000, year - 5);
  }
  return {
    ...study(metric, data, place, codes, base, year),
    hash: data.revision,
  };
}
export { studyLines };
