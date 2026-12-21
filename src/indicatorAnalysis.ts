export type Metric = {
  code: string;
  name: string;
  provider: string;
  goal: number;
  context: boolean;
  sample: boolean;
};
export type Series = {
  revision?: string;
  code: string;
  values: Record<string, Record<number, number>>;
  updated?: string;
  release?: string;
  method?: string;
  attempts?: number;
  nextRetry?: string;
  unit: string;
  origin: string;
  state: string;
};
import policy from "./indicatorPolicy.json" with { type: "json" };
export type Direction = keyof typeof policy;
const methods = new Map<string, Direction>();
for (const direction of Object.keys(policy) as Direction[])
  for (const code of policy[direction]) methods.set(code, direction);
export const labels = {
  higher: "Higher first",
  lower: "Lower first",
  parity: "Closest to parity (1)",
  context: "Descriptive only",
};
type Member = { code: string; name: string; region: string };
const number = new Intl.NumberFormat("en", { maximumSignificantDigits: 7 });
export function display(v: number | null, suffix = "") {
  return v === null ? "No data" : number.format(v) + suffix;
}
export function describe(m: Pick<Metric, "code" | "name">, unit: string) {
  // Relative changes allow comparisons without ranking different national currencies by face value.
  const relative = /\bLCU\b|local currency/i.test(m.name);
  const percent = m.name.includes("%") || unit === "PERCENT";
  const direction = methods.get(m.code) ?? "context";
  return {
    relative,
    direction,
    raw: percent ? "%" : relative ? " LCU" : "",
    suffix: relative || percent ? "%" : "",
    difference: relative || percent ? " pp" : "",
  };
}
export function preferredYear(values: Series["values"], fallback: number) {
  const counts = new Map<number, number>();
  for (const history of Object.values(values))
    for (const key of Object.keys(history)) {
      const year = Number(key);
      counts.set(year, (counts.get(year) ?? 0) + 1);
    }
  const peak = Math.max(0, ...counts.values());
  return (
    [...counts.keys()]
      .sort((a, b) => b - a)
      .find((y) => counts.get(y)! >= peak / 2) ?? fallback
  );
}
export function analyze<T extends Member>(
  members: T[],
  values: Series["values"],
  year: number,
  base: number,
  direction: Direction,
  relative: boolean,
  target?: number | null,
) {
  const rows = members.map((member) => {
    const history = values[member.code];
    const end = history?.[year] ?? null;
    const start = base < year ? (history?.[base] ?? null) : null;
    const change = end === null || start === null ? null : end - start;
    const level = relative
      ? change !== null && start !== null && start > 0
        ? (100 * change) / start
        : null
      : end;
    return {
      member,
      end,
      start,
      change,
      level,
      rank: null as number | null,
      gap: null as number | null,
    };
  });
  const ranked = rows.filter((r) => r.level !== null);
  const levels = ranked.map((r) => r.level!).sort((a, b) => a - b);
  const n = levels.length;
  const median = n
    ? (levels[Math.floor(n / 2)] + levels[Math.floor((n - 1) / 2)]) / 2
    : null;
  const comparable = n >= 2 && direction !== "context";
  const benchmark = !comparable
    ? null
    : direction === "parity"
      ? 1
      : target === undefined
        ? median
        : target;
  // Reduce floating-point noise for symmetric distances from parity.
  const distance = (v: number) => Number(Math.abs(v - 1).toFixed(12));
  const order = (v: number) =>
    !comparable
      ? 0
      : direction === "parity"
        ? distance(v)
        : direction === "lower"
          ? v
          : -v;
  ranked.sort(
    (a, b) =>
      order(a.level!) - order(b.level!) ||
      a.member.name.localeCompare(b.member.name, "en"),
  );
  if (comparable)
    for (const [i, row] of ranked.entries()) {
      row.rank =
        i && order(row.level!) === order(ranked[i - 1].level!)
          ? ranked[i - 1].rank
          : i + 1;
      row.gap =
        benchmark === null
          ? null
          : Math.max(0, order(row.level!) - order(benchmark));
    }
  return {
    rows,
    comparable,
    ranked,
    median,
    benchmark,
    missing: rows.filter((r) => r.level === null),
    shortfalls: ranked
      .filter((r) => r.gap !== null && r.gap > 0)
      .sort((a, b) => b.gap! - a.gap!),
  };
}
// Five equal-width intervals. Color encodes magnitude only, independent of the ranking order.
export function scaleFor(levels: number[], suffix: string) {
  const min = Math.min(...levels),
    max = Math.max(...levels);
  const scale = (v: number | null) =>
    v === null || !levels.length
      ? null
      : max === min
        ? 50
        : Math.max(0, Math.min(100, (100 * (v - min)) / (max - min)));
  const labels = Array.from({ length: 5 }, (_, i) => {
    if (!levels.length) return "";
    if (max === min) return i === 2 ? display(min, suffix) : "";
    return (
      display(min + ((max - min) * i) / 5, suffix) +
      (i === 4 ? " – " : " – <") +
      display(i === 4 ? max : min + ((max - min) * (i + 1)) / 5, suffix)
    );
  });
  return { scale, labels: [...labels, "No data"] };
}
