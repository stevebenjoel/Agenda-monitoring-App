import { definition } from "./indicator-links.mjs";
import { check, digest } from "../research/assessment.mjs";
import { releasedMeasures } from "./dispatches.mjs";
import { aggregate } from "./progress.mjs";
import { rows } from "./news-projects.mjs";
import { key } from "./spending.mjs";

// Annual results alone avoid counting the same project again in monthly and quarterly releases.
export async function developmentCards(db, period, series = "") {
  check(!series || definition(series), "Unknown registry series.");
  const releases = await db.list(
    "publicSelections",
    { state: "Public", kind: "Indicator" },
    301,
  );
  check(releases.length <= 300, "Too many public indicators to verify.");
  const eligible = (
    await releasedMeasures(
      db,
      releases.filter((r) => {
        const d = JSON.parse(r.body);
        return d.period === String(period) && (!series || d.series === series);
      }),
    )
  )
    .filter((item) => item.data.institution && item.institutionId)
    .sort((a, b) => a.data.id.localeCompare(b.data.id));
  const orgs = await rows(
    db,
    "institutions",
    eligible.map((i) => i.institutionId),
  );
  const corrections = await rows(
    db,
    "requests",
    eligible.flatMap((i) => (i.correctionRequest ? [i.correctionRequest] : [])),
  );
  const groups = new Map();
  for (const item of eligible) {
    const id = item.data.institution.id;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  const cards = new Map();
  if (!groups.size) return cards;
  const claims = await db.list(
    "requests",
    { kind: "Claim", state: "Approved" },
    5001,
  );
  check(
    claims.length <= 5000,
    "Representative conflict check capacity exceeded.",
  );
  for (const [org, items] of groups) {
    const first = items[0],
      registry = orgs.get(first.institutionId);
    if (!registry?.category) continue;
    const { country, institution, reference } = first.data;
    const { score, projects, indicators } = aggregate(items.map((i) => i.data));
    const id = series
      ? key("annual-series", period, org, series)
      : key("annual-development", period, org);
    const card = {
      id,
      org,
      name: institution.name,
      title: institution.name + " · " + period + " development performance",
      country,
      type: registry.category,
      period,
      score,
      ...(series ? { series } : {}),
      method: 1,
      criteria: [],
      source: reference,
      locator: "Annual verified indicators",
      projects,
      indicators,
      hash: digest([
        "annual-development-v1",
        ...(series ? [series] : []),
        period,
        org,
        registry.category,
        items.map((i) => [i.binding, i.released]),
      ]),
    };
    const involved = new Set(
      claims
        .filter((c) => c.org === org || c.org === first.institutionId)
        .map((c) => c.account),
    );
    for (const i of items) {
      involved.add(i.benchmarkActor);
      involved.add(i.publisher);
      const correction = corrections.get(i.correctionRequest);
      if (correction) {
        involved.add(correction.account);
        involved.add(correction.reviewer);
      }
    }
    cards.set(id, { card, involved: [...involved] });
  }
  return cards;
}

export function shortlistPool(cards, eligible) {
  const ranked = [...cards.values()]
    .filter(({ card }) => eligible(card))
    .sort(
      (a, b) =>
        b.card.score - a.card.score || a.card.id.localeCompare(b.card.id),
    );
  let count = Math.min(25, ranked.length);
  // Never break a tie on an opaque institution ID.
  while (count && ranked[count]?.card.score === ranked[count - 1].card.score)
    count--;
  return { selected: ranked.slice(0, count), qualified: ranked.length };
}
