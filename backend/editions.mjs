import { createHash } from "node:crypto";
import {
  countries,
  regions,
  metrics,
  years,
  nameOf,
} from "../src/atlasData.ts";
import { briefData } from "../research/briefing.mjs";
import { iso, key } from "./spending.mjs";
export const sha = (v) => createHash("sha256").update(v).digest("hex");
export const percent = (v) => (v === null ? "No data" : v.toFixed(1) + "%");
export const movement = (v) =>
  v === null ? "No comparison" : (v > 0 ? "+" : "") + v.toFixed(1) + " pp";
export const seriesFor = (x) =>
  key("edition", x.place, x.metric, x.base, x.year);
export function snapshot(x, edition, now) {
  const { place, metric, base, year } = x;
  const geography = place === "AFR" ? "Africa" : nameOf(place);
  const single = countries.some((c) => c.code === place);
  const index = metrics.findIndex((m) => m.code === metric);
  if (
    !(single || regions.includes(place) || place === "AFR") ||
    !(metric === "all" || index >= 0) ||
    !years.includes(base) ||
    !years.includes(year) ||
    base >= year
  )
    return null;
  const data = briefData({
    places: [place],
    lang: "en",
    metrics: metric === "all" ? [0, 1, 2] : [index],
    year,
    base,
  });
  if (!data.rows.some((r) => r.level !== null)) return null;
  const indicators = data.rows.map(
    ({
      index,
      points,
      total,
      level,
      count,
      change,
      paired,
      gap,
      code,
      publisher,
      url,
      updated,
      hash,
    }) => ({
      name: metrics[index].name,
      definition: metrics[index].definition,
      points,
      total,
      level,
      count,
      change,
      paired,
      gap,
      code,
      publisher,
      url,
      updated,
      hash,
    }),
  );
  const topic =
    metric === "all" ? "Development indicators" : indicators[0].name;
  const strongest = indicators
    .filter((i) => i.change !== null)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
  const finding = strongest
    ? strongest.name +
      " " +
      (Math.abs(strongest.change) < 0.05
        ? "changed by less than 0.1 percentage points"
        : (strongest.change > 0 ? "rose" : "fell") +
          " by " +
          Math.abs(strongest.change).toFixed(1) +
          " percentage points") +
      (single
        ? ""
        : " at the median across " +
          strongest.paired +
          " countries reporting in both years") +
      "."
    : "No indicator has observations for both comparison years.";
  return {
    place,
    geography,
    single,
    metric,
    topic,
    base,
    year,
    edition,
    created: iso(now),
    snapshot: data.snapshot,
    title: geography + " · " + topic,
    finding,
    method: single
      ? "Levels show the share of the population. Change is the difference between the two endpoint years."
      : "Levels are unweighted medians of reporting countries. Change is the median of country differences for countries reporting in both endpoint years. Reporting groups may vary by year.",
    limitations:
      "Missing observations remain blank. Changes are in percentage points (pp). The gap measures distance from 100% coverage. These statistics cannot establish causes or institutional impact.",
    indicators,
  };
}
export const types = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  json: "application/json",
  csv: "text/csv; charset=utf-8",
};
function cell(v) {
  if (v === null) return "";
  if (typeof v === "number") return String(v);
  const text = String(v);
  return (
    '"' +
    (/^[\s]*[=+@-]/.test(text) ? "'" : "") +
    text.replaceAll('"', '""') +
    '"'
  );
}
export function exportData(d, format) {
  if (format === "json") return Buffer.from(JSON.stringify(d, null, 2));
  if (format !== "csv") throw Error("Unsupported export");
  const rows = [
    [
      "edition",
      "created",
      "geography",
      "place",
      "indicator",
      "code",
      "year",
      "level_pct",
      "reporting",
      "eligible",
      "base_year",
      "change_pp",
      "paired",
      "gap_pp",
      "aggregation",
      "publisher",
      "updated",
      "url",
      "sha256",
    ],
  ];
  for (const r of d.indicators)
    for (const p of r.points)
      rows.push([
        d.edition,
        d.created,
        d.geography,
        d.place,
        r.name,
        r.code,
        p.year,
        p.level,
        p.count,
        r.total,
        d.base,
        p.year === d.year ? r.change : null,
        p.year === d.year ? r.paired : null,
        p.year === d.year ? r.gap : null,
        d.single ? "national" : "median",
        r.publisher,
        r.updated,
        r.url,
        r.hash,
      ]);
  return Buffer.from(
    "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n",
  );
}
