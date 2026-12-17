export type Metric = {
  code: string;
  name: string;
  provider: string;
  goal: number;
  context: boolean;
  sample: boolean;
};
export type Series = {
  code: string;
  values: Record<string, Record<number, number>>;
  updated?: string;
  unit: string;
  origin: string;
  state: string;
};
export type Direction = "higher" | "lower";
type Member = { code: string; name: string; region: string };
const number = new Intl.NumberFormat("en", { maximumSignificantDigits: 7 });
export function display(v: number | null, suffix = "") {
  return v === null ? "No data" : number.format(v) + suffix;
}
export function describe(m: Pick<Metric, "code" | "name">, unit: string) {
  // Relative changes allow comparisons without ranking different national currencies by face value.
  const relative = /\bLCU\b|local currency/i.test(m.name);
  const percent = m.name.includes("%") || unit === "PERCENT";
  const lower =
    /mortality|unemployment|homicide|poverty (headcount|gap)|deaths|undernourishment|prevalence of (stunting|wasting)|out of school|incidence of (tuberculosis|malaria)|particulate matter exposure/i.test(
      m.name,
    );
  const direction: Direction = lower ? "lower" : "higher";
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
  const sign = direction === "higher" ? 1 : -1;
  const ranked = rows
    .filter((r) => r.level !== null)
    .sort(
      (a, b) =>
        sign * (b.level! - a.level!) ||
        a.member.name.localeCompare(b.member.name, "en"),
    );
  const n = ranked.length;
  const median = n
    ? (ranked[Math.floor(n / 2)].level! +
        ranked[Math.floor((n - 1) / 2)].level!) /
      2
    : null;
  const benchmark = target === undefined ? median : target;
  for (const [i, row] of ranked.entries()) {
    row.rank =
      i && row.level === ranked[i - 1].level ? ranked[i - 1].rank : i + 1;
    row.gap =
      benchmark === null ? null : Math.max(0, sign * (benchmark - row.level!));
  }
  return {
    rows,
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
