import definitions from "../data/indicators.json" with { type: "json" };
import { digest, check, text, reading } from "../research/assessment.mjs";
import { registry } from "./registry.mjs";

const definitionsByCode = new Map(definitions.map((m) => [m.code, m]));
export const definition = (code) => definitionsByCode.get(code);
export function mapping(code) {
  const m = definition(code);
  if (!m) return null;
  return { code, goal: m.goal, context: m.context, fingerprint: digest(m) };
}
export function currentMapping(link, goal) {
  const live = mapping(link?.code);
  return (
    !!live &&
    live.goal === goal &&
    live.fingerprint === link.fingerprint &&
    live.goal === link.goal &&
    live.context === link.context
  );
}
// National data is a dated reference only. The scoring functions never read this value.
export async function contextFor(db, code, country, year) {
  const data = await registry(db, code);
  return {
    country,
    year,
    name: definition(code).name,
    unit: data.unit || "",
    origin: data.origin,
    level: data.values[country]?.[year] ?? null,
    revision: data.revision,
    updated: data.updated ?? null,
  };
}
const valid = (n) => Number.isFinite(n) && Math.abs(n) <= 1e15;
export async function outcomeRule(db, anchor, x) {
  if (x.series === undefined || x.series === "") return {};
  const link = mapping(x.series);
  check(
    link && link.goal === definition(anchor.metric)?.goal,
    "Choose a registry series under the verified project goal.",
  );
  const { baseline, target } = x;
  check(
    x.linkConfirmed === true &&
      valid(baseline) &&
      valid(target) &&
      baseline !== target,
    "Confirm the project indicator and supply distinct baseline and target values.",
  );
  const unit = text(x.unit, 1, 60);
  return {
    link,
    unit,
    baseline,
    target,
    reference: await contextFor(db, link.code, anchor.country, anchor.year),
  };
}
export function projectReading(x, rule) {
  if (!rule.link || x.criterion !== 0) return reading(x);
  check(
    currentMapping(rule.link, rule.link.goal) &&
      x.series === rule.link.code &&
      x.unit === rule.unit &&
      x.baseline === rule.baseline &&
      x.target === rule.target &&
      valid(x.actual),
    "Use the frozen project indicator, unit, baseline and target.",
  );
  return {
    criterion: 0,
    series: x.series,
    unit: x.unit,
    actual: x.actual,
    baseline: x.baseline,
    target: x.target,
    locator: text(x.locator, 3, 180),
  };
}
