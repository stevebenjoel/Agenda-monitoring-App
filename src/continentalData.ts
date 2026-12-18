import framework from "./publicFramework.json" with { type: "json" };
export type Entry = {
  caseId: string;
  country: string;
  period: string;
  goal: number;
  series?: string;
  score: number;
  institution: { id: string; name: string; registry?: string } | null;
};
export type Snapshot = {
  year: string;
  framework: string;
  checked: string;
  withheld: number;
  items: Entry[];
};
const round = (value: number) => Math.round(value * 10) / 10;
function group(items: Entry[], pick: (r: Entry) => string) {
  const result = new Map<string, Entry[]>();
  for (const r of items) {
    const key = pick(r);
    if (!result.has(key)) result.set(key, []);
    result.get(key)!.push(r);
  }
  return result;
}
// Match the Phase 28 rounding and give every project one contribution.
export function summary(items: Entry[]) {
  const projects = group(items, (r) => r.caseId);
  let total = 0;
  for (const rows of projects.values())
    total += round(rows.reduce((s, r) => s + r.score, 0) / rows.length);
  return {
    projects: projects.size,
    indicators: items.length,
    score: projects.size ? round(total / projects.size) : null,
  };
}
function ranked(groups: Map<string, Entry[]>) {
  const rows = Array.from(groups, ([id, entries]) => ({
    id,
    entries,
    ...summary(entries),
  })).sort((a, b) => b.score! - a.score! || a.id.localeCompare(b.id));
  let rank = 0;
  return rows.map((r, i) => {
    if (!i || r.score !== rows[i - 1].score) rank = i + 1;
    return { ...r, rank };
  });
}
export function periods(year: string) {
  return [
    year,
    ...Array.from({ length: 4 }, (_, i) => year + "-Q" + (i + 1)),
    ...Array.from(
      { length: 12 },
      (_, i) => year + "-" + String(i + 1).padStart(2, "0"),
    ),
  ];
}
export function analyze(
  data: Snapshot,
  period: string,
  goal: number,
  country: string,
) {
  const candidates = data.items.filter((r) => !goal || r.goal === goal);
  const current = candidates.filter((r) => r.period === period);
  const countries = ranked(group(current, (r) => r.country));
  const local = candidates.filter((r) => !country || r.country === country);
  const rows = local.filter((r) => r.period === period);
  const institutions = ranked(
    group(
      rows.filter((r) => r.institution),
      (r) => r.institution!.id,
    ),
  ).map((r) => ({
    ...r,
    ...r.entries[0].institution!,
    country: r.entries[0].country,
  }));
  const goals = framework.goals.map((g) => ({
    ...g,
    ...summary(rows.filter((r) => r.goal === g.id)),
  }));
  const aspirations = framework.themes.map((t) => ({
    ...t,
    ...summary(
      rows.filter(
        (r) =>
          framework.goals.find((g) => g.id === r.goal)?.aspiration === t.id,
      ),
    ),
  }));
  const trend = periods(data.year)
    .filter(
      (p) =>
        p.length === period.length && p.includes("Q") === period.includes("Q"),
    )
    .map((p) => ({
      period: p,
      ...summary(local.filter((r) => r.period === p)),
    }));
  return {
    countries,
    institutions,
    goals,
    aspirations,
    trend,
    scope: summary(current),
    focus: summary(rows),
  };
}
