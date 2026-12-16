import { countries, years, value } from "../src/atlasData.ts";

// One-nearest-neighbour retrieval over complete annual series. No interpolation.
// A match describes similar indicator levels, not similar institutions or causes.
export function nearestSeries(place, index, base, end) {
  const window = years.filter((y) => y >= base && y <= end);
  if (window.length < 3 || !countries.some((c) => c.code === place))
    return null;
  const vector = (code) => window.map((y) => value(code, index, y));
  const target = vector(place);
  if (target.includes(null)) return null;
  const peers = [];
  for (const c of countries) {
    if (c.code === place) continue;
    const series = vector(c.code);
    if (series.includes(null)) continue;
    const distance = Math.sqrt(
      series.reduce((sum, n, i) => sum + (n - target[i]) ** 2, 0) /
        window.length,
    );
    peers.push({ code: c.code, distance });
  }
  peers.sort((a, b) => a.distance - b.distance || a.code.localeCompare(b.code));
  if (!peers.length || peers[0].distance === peers[1]?.distance) return null;
  return { ...peers[0], count: peers.length };
}
