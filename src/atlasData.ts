import snapshot from "./atlas.json" with { type: "json" };
export const { countries, years } = snapshot;
export type Country = (typeof countries)[number];
export const regions = [...new Set(countries.map((c) => c.region))].sort();
export const metrics = [
  {
    name: "Electricity access",
    publisher: "World Bank · SDG 7.1.1 Electrification Dataset",
    definition:
      "Population with access to electricity. This measure does not establish reliability or the energy source.",
    question: "Which districts face connection or reliability constraints?",
    action:
      "Compare local grid coverage, outage records and household affordability before evaluating grid extensions or off-grid options.",
  },
  {
    name: "Internet use",
    publisher: "International Telecommunication Union",
    definition:
      "People who used the internet from any location in the last three months. This does not measure connection speed.",
    question: "Where do network availability and actual use diverge?",
    action:
      "Compare coverage maps with household surveys on device prices, data costs and digital skills.",
  },
  {
    name: "Basic drinking water",
    publisher: "WHO / UNICEF Joint Monitoring Programme",
    definition:
      "Population using an improved drinking water source with a round trip of at most 30 minutes including waiting. This does not establish safely managed service.",
    question: "Which communities have the longest collection times?",
    action:
      "Check district water-point functionality and collection times before proposing service improvements.",
  },
].map((m, i) => ({
  ...m,
  ...snapshot.sources[i],
  url: "https://data.worldbank.org/indicator/" + snapshot.sources[i].code,
}));
export function value(
  code: string,
  metric: number,
  year: number,
): number | null {
  const values = metrics[metric].values as Record<string, (number | null)[]>;
  return values[code]?.[years.indexOf(year)] ?? null;
}
export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return (
    (sorted[Math.floor((sorted.length - 1) / 2)] +
      sorted[Math.floor(sorted.length / 2)]) /
    2
  );
}
export function summarize(
  codes: string[],
  metric: number,
  year: number,
  base: number,
  target: number,
) {
  const rows = [...new Set(codes)].map((c) => ({
    end: value(c, metric, year),
    start: value(c, metric, base),
  }));
  const levels = rows.flatMap((r) => (r.end === null ? [] : [r.end]));
  const changes = rows.flatMap((r) =>
    r.end === null || r.start === null || base >= year ? [] : [r.end - r.start],
  );
  const level = median(levels);
  return {
    level,
    count: levels.length,
    change: median(changes),
    paired: changes.length,
    gap: level === null ? null : Math.max(0, target - level),
    below: levels.filter((v) => v < target).length,
  };
}
export function seriesFor(id: string) {
  return countries
    .filter((c) => c.code === id || c.region === id)
    .map((c) => c.code);
}
export function nameOf(id: string) {
  return countries.find((c) => c.code === id)?.name ?? id;
}
export function fmt(x: number | null) {
  return x == null ? "No data" : x.toFixed(1) + "%";
}
export function delta(x: number | null) {
  return x == null ? "No data" : (x > 0 ? "+" : "") + x.toFixed(1) + " pp";
}
export const ramp = ["#d5eee4", "#96d4bd", "#50ad92", "#20846e", "#075442"];
export function paint(x: number | null) {
  return x === null ? "#d9dedd" : ramp[Math.min(4, Math.floor(x / 20))];
}
