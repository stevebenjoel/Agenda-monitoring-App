import { indicators, observe, studyLines } from "./studies.mjs";
import { framework } from "../research/framework.mjs";
import { scopes } from "../research/briefing.mjs";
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
export function editionCodes(x) {
  const extra = x.additional ?? [];
  if (!Array.isArray(extra) || extra.length > 2) return null;
  const codes = [x.metric, ...extra];
  if (
    extra.length &&
    (new Set(codes).size !== codes.length ||
      !codes.every((code) => indicators.has(code)))
  )
    return null;
  return codes;
}
export const seriesFor = (x) =>
  key(
    "edition",
    x.place,
    x.metric,
    x.base,
    x.year,
    ...(editionCodes(x)?.slice(1) ?? []),
  );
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
export async function buildEdition(db, x, edition, now) {
  const { place, metric, base, year } = x;
  const codes = editionCodes(x);
  if (!codes) return null;
  if (metric === "all") return snapshot(x, edition, now);
  if (
    !indicators.has(metric) ||
    !scopes.includes(place) ||
    !Number.isInteger(base) ||
    !Number.isInteger(year) ||
    base < 2000 ||
    year > new Date(now).getUTCFullYear() ||
    base >= year
  )
    return null;
  const rows = [];
  for (const code of codes) {
    const r = await observe(db, code, place, base, year);
    if (r.level === null) return null;
    const aspiration = framework.goals[r.goal - 1].aspiration;
    rows.push({
      ...r,
      aspiration,
      provider: indicators.get(code).provider,
      definition:
        "Aspiration " +
        aspiration +
        " · Goal " +
        r.goal +
        " · " +
        (r.context ? "Contextual series" : "Editorial mapping") +
        " · " +
        r.code,
      gap: null,
    });
  }
  const r = rows[0],
    multi = rows.length > 1;
  const topic = multi ? codes.join(" · ") : r.name;
  const geography = place === "AFR" ? "Africa" : nameOf(place);

  return {
    registry: true,
    place,
    geography,
    single: countries.some((c) => c.code === place),
    metric,
    topic,
    ...(multi ? { additional: codes.slice(1) } : {}),
    base,
    year,
    edition,
    created: iso(now),
    snapshot: multi ? "See individual sources" : r.updated,
    title: geography + " · " + topic,
    finding: multi
      ? rows
          .map(
            (i) =>
              i.code +
              " · " +
              i.level.toLocaleString("en", { maximumSignificantDigits: 8 }) +
              i.suffix +
              " (" +
              i.count +
              "/" +
              i.total +
              " reporting)",
          )
          .join(" / ")
      : studyLines(r).join(". "),
    method:
      "Geographic summaries use unweighted member medians and paired differences. A one-year linear projection requires four to six consecutive years with identical reporting members. Test error is the absolute error predicting the last year from earlier observations.",
    limitations:
      "Missing observations are omitted. Projections are exploratory, cannot establish causality and do not count toward performance scores.",
    indicators: rows,
  };
}
export const types = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  json: "application/json",
  csv: "text/csv; charset=utf-8",
};
export function cell(v) {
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
      d.registry ? "level" : "level_pct",
      "reporting",
      "eligible",
      "base_year",
      d.registry ? "change" : "change_pp",
      "paired",
      d.registry ? "unit" : "gap_pp",
      "aggregation",
      "publisher",
      "updated",
      "url",
      "sha256",
      ...(d.registry
        ? [
            "forecast_year",
            "projection",
            "holdout_error",
            "change_unit",
            "aspiration",
            "goal",
            "context_only",
            "provider",
            "origin",
            "status",
          ]
        : []),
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
        d.registry ? r.unit : p.year === d.year ? r.gap : null,
        d.single ? "national" : "median",
        r.publisher,
        r.updated,
        r.url,
        r.hash,
        ...(d.registry
          ? [
              p.year === d.year ? (r.forecast?.year ?? null) : null,
              p.year === d.year ? (r.forecast?.estimate ?? null) : null,
              p.year === d.year ? (r.forecast?.error ?? null) : null,
              r.changeUnit || r.unit,
              r.aspiration ?? null,
              r.goal,
              r.context,
              r.provider ?? null,
              r.origin,
              r.state,
            ]
          : []),
      ]);
  return Buffer.from(
    "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n",
  );
}
