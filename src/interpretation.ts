import rules from "./mandates.json" with { type: "json" };
import framework from "./publicFramework.json" with { type: "json" };
import { describe, type Metric, type Series } from "./indicatorAnalysis.ts";
export function mapping(metric: Metric, unit = "") {
  const goal = framework.goals.find((g) => g.id === metric.goal)!;
  const theme = framework.themes.find((a) => a.id === goal.aspiration)!;
  const sector = Object.entries(rules.sectors).find(([, ids]) =>
    ids.includes(goal.id),
  )![0];
  const publisher =
    rules.sources[metric.provider as keyof typeof rules.sources];
  return {
    goal,
    theme,
    sector,
    publisher,
    url: publisher.url + encodeURIComponent(metric.code),
    status: metric.context ? "Editorial context" : "Editorial proxy",
    direction: describe(metric, unit).direction,
  };
}
export function resultURL(
  data: Series,
  country: string,
  year?: number,
  base?: number,
  region = "",
  target?: number | null,
) {
  const q = new URLSearchParams({
    series: data.code,
    country,
    revision: data.revision ?? "",
  });
  if (year) q.set("year", String(year));
  if (base) q.set("base", String(base));
  if (region) q.set("region", region);
  if (target != null) q.set("target", String(target));
  return "/interpret?" + q;
}
export function extract(text: string) {
  // Only plain percentages. Reject ranges, exponent notation and changes as levels.
  return text.split(/\n|;|。|(?<=\.)\s+/u).flatMap((line) => {
    const normalized = line
      .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
      .replaceAll("٪", "%")
      .replaceAll("٫", ".");
    const values = [
      ...normalized.matchAll(/(?<![\d.,+\-–/eE])\b(\d+(?:[.,]\d+)?)\s*%/gu),
    ];
    if (
      values.length !== 1 ||
      /\d\s*[-–/]\s*\d|percentage points|\bpp\b|change|increase|decrease|growth|median/i.test(
        normalized,
      )
    )
      return [];
    const value = Number(values[0][1].replace(",", "."));
    const years = normalized.match(/\b(?:19|20)\d{2}\b/g) ?? [];
    if (value > 100 || years.length > 1) return [];
    return [
      { line: line.trim(), value, year: years[0] ? Number(years[0]) : null },
    ];
  });
}
export const difference = (a: number, b: number) => Number((a - b).toFixed(10));
export const planFor = (country: string, code: string) =>
  rules.plans.find((p) => p.country === country && p.code === code);
export function matchingRevision(series: Series, q: URLSearchParams) {
  return !q.get("revision") || series.revision === q.get("revision");
}
