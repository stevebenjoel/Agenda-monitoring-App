import atlas from "../src/atlas.json" with { type: "json" };
import { classify } from "../research/classify.mjs";
import { mapObjective } from "../research/framework.mjs";
import {
  target,
  readContext,
  series as connectors,
} from "../research/connectors.mjs";
import { indicators, observe, studyLines } from "./studies.mjs";
import { matchSeries } from "../src/study.ts";
const names = ["Electricity access", "Internet use", "Basic drinking water"];
const patterns = [
  /\b(electricity|electrification|solar|power|energy)\b/i,
  /\b(internet|broadband|connectivity|telecom|online|digital)\b/i,
  /\b(water|drinking)\b/i,
];
const legacy = atlas.sources.map((s, i) => ({
  code: s.code,
  title: names[i],
}));
export const metrics = [
  ...legacy,
  ...Array.from(indicators.values())
    .filter((m) => !legacy.some((v) => v.code === m.code))
    .map((m) => ({ code: m.code, title: m.name })),
];
export function design(m, options) {
  const mapping = mapObjective(m.objective, m.period);
  const selected =
    options.metric || matchSeries(m.objective, Array.from(indicators.values()));
  const matches = selected
    ? metrics.filter((m) => m.code === selected)
    : legacy.filter((v, i) => patterns[i].test(m.objective));
  const topic =
    matches.length === 1
      ? connectors.find((c) => c.code === matches[0].code)?.topic
      : (classify(m.objective) ?? undefined);
  const scope = {
    country: options.country,
    region: m.region,
    year: m.period,
    topic,
  };
  const remote = target(scope);
  const compatible =
    remote &&
    (!matches.length ||
      (matches.length === 1 && matches[0].code === remote.code));
  const series = matches.length === 1 ? matches[0] : null;
  const name =
    series?.title ?? (compatible ? remote.title : "Unresolved indicator");
  return {
    version: mapping.version,
    goals: series
      ? [indicators.get(series.code).goal]
      : mapping.links.map((l) => l.goal),
    mapping: series ? "Registry mapping" : mapping.status,
    scope,
    series,
    remote: compatible ? remote.provider : null,
    name,
    questions: [
      "Which sources cover " +
        (options.country || m.region) +
        " in " +
        m.period +
        "?",
      "What is the reported level for " + name.toLowerCase() + "?",
      "How complete is the reporting coverage?",
      "What has changed for comparable observations?",
      "Which gaps require independent follow-up?",
    ],
    refs: [],
    ai: "Not requested",
  };
}
export async function lookup(cp, db) {
  if (!cp.series) return [];
  const { country, region, year } = cp.scope;
  const row = await observe(
    db,
    cp.series.code,
    country || region,
    year - 5,
    year,
  );
  const {
    publisher,
    code,
    url,
    hash,
    updated,
    level,
    count,
    total,
    paired,
    change,
    suffix,
    forecast,
    origin,
    state,
  } = row;
  return [
    {
      id: "snapshot",
      provider: publisher,
      code,
      period: year,
      unit: suffix || " " + row.unit,
      url,
      hash,
      updated,
      value: level,
      reported: count,
      eligible: total,
      paired,
      change,
      forecast,
      origin,
      state,
      lines: studyLines(row),
    },
  ];
}
export async function online(cp, send) {
  const s = await readContext(cp.scope, send);
  return {
    id: "connector",
    provider: s.provider,
    code: s.code,
    period: cp.scope.year,
    value: s.value,
    unit: s.provider === "WHO" ? " / 100" : "%",
    url: s.url,
    hash: s.hash,
    updated: new Date(s.fetched).toISOString(),
    locator: s.locator,
  };
}
// Only country-level readings are directly comparable. No registry URL is fetched.
export async function registry(db, cp) {
  if (!cp.scope.country || !legacy.some((m) => m.code === cp.series?.code))
    return [];
  const rows = await db.list(
    "observations",
    {
      country: cp.scope.country,
      metric: cp.series.code,
      period: cp.scope.year,
    },
    101,
  );
  if (!rows.length) return [];
  if (rows.length > 100) throw Error("Revision review required");
  const latest = rows.sort((a, b) => b.revision - a.revision)[0];
  const source = await db.get("sources", latest.source);
  if (source?.state !== "Allowed") return [];
  const link = new URL(source.url);
  if (
    link.protocol !== "https:" ||
    link.username ||
    link.password ||
    link.search ||
    link.href.length > 512 ||
    !/^([a-f0-9]{64})$/i.test(source.digest) ||
    !Number.isFinite(latest.reading) ||
    latest.reading < 0 ||
    latest.reading > 100 ||
    !Number.isInteger(latest.revision)
  )
    throw Error("Invalid registry reading");
  return [
    {
      id: "registry",
      provider: source.publisher,
      code: latest.metric,
      period: latest.period,
      value: latest.reading,
      unit: "%",
      url: link.href,
      hash: source.digest,
      updated: latest.$updatedAt,
      revision: latest.revision,
      source: source.$id,
      locator: latest.$id,
    },
  ];
}
export function verify(cp) {
  const usable = cp.refs.filter((r) => r.value !== null);
  const conflict = usable.some((r) =>
    usable.some((s) => r.code === s.code && r.value !== s.value),
  );
  const gaps = cp.refs.some((r) => r.reported < r.eligible);
  const verdict = conflict
    ? "Conflicting editions"
    : !usable.length
      ? "Insufficient evidence"
      : gaps
        ? "Partial coverage"
        : "Single series";
  const findings = usable.map((r) =>
    r.id === "snapshot"
      ? (cp.scope.country ? "Reported level " : "Regional median ") +
        r.value +
        (r.unit === " source units" ? "" : r.unit) +
        " · " +
        r.period +
        " · " +
        cp.name +
        ". " +
        (r.lines?.slice(1).join(". ") ?? "Historical snapshot") +
        " [snapshot]"
      : "Reported level " + r.value + r.unit + " [" + r.id + "]",
  );
  const next = conflict
    ? "Reconcile the conflicting editions before drawing conclusions."
    : !cp.series && !cp.remote
      ? "Choose an indicator or clarify the research objective."
      : !usable.length
        ? "Obtain a dated observation for this period."
        : gaps
          ? "Investigate missing reporting members."
          : "Seek independent evidence for local outcomes.";
  return {
    verdict,
    findings,
    next,
    limitation:
      "National statistics provide context only. Editions of one series do not establish independent corroboration, institutional impact or causation.",
  };
}
