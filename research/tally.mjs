const accepted = (c) => c.entries.filter((e) => e.status === "Shortlisted");
export function tally(c, ballots) {
  const valid = ballots.filter((b) => b.status === "Valid"),
    r = c.config;
  const entries = accepted(c);
  if (!entries.length) return { issue: "No eligible shortlist." };
  if (ballots.some((b) => b.status === "Held"))
    return { issue: "Resolve suspended ballots." };
  if (valid.length < r.quorum)
    return { issue: "Public quorum unmet. No award." };
  const counts = entries.map(
    (e) => valid.filter((b) => b.choice === e.card.id).length,
  );
  const max = Math.max(...counts);
  if (!max) return { issue: "No valid votes." };
  const rows = [];
  for (const [i, e] of entries.entries()) {
    const reviews = c.reviews.filter(
      (j) => !j.recused && j.entry === e.card.id,
    );
    if (reviews.length < r.judges)
      return { issue: "Jury quorum pending for " + e.card.title };
    const jury =
      reviews.reduce((s, j) => s + j.points.reduce((a, b) => a + b), 0) /
      (3 * reviews.length);
    const popularity = (100 * counts[i]) / max,
      impact = e.card.score;
    const total =
      (impact * r.weights[0] +
        jury * r.weights[1] +
        popularity * r.weights[2]) /
      100;
    rows.push({
      id: e.card.id,
      title: e.card.title,
      impact,
      jury: +jury.toFixed(6),
      votes: counts[i],
      popularity,
      total: +total.toFixed(6),
    });
  }
  rows.sort(
    (a, b) => b.total - a.total || b.impact - a.impact || b.jury - a.jury,
  );
  const top = rows[0],
    ties = rows
      .filter(
        (r) =>
          r.total === top.total &&
          r.impact === top.impact &&
          r.jury === top.jury,
      )
      .map((r) => r.id);
  return { rows, ties, winner: ties.length === 1 ? top.id : null };
}
