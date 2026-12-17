import { read, slate, stale } from "./awards.mjs";
import { certifiedResults } from "./award-view.mjs";
import { key } from "./spending.mjs";
import { Failure } from "./administration.mjs";

export async function honours(db, secret, citation) {
  if (!secret) return { enabled: false, winners: [] };
  let rounds;
  if (citation) {
    const [ref] = await db.list("citations", { digest: citation }, 1);
    const row =
      ref?.status === "Published" && (await db.get("rounds", ref.roundId));
    rounds = row ? [row] : [];
  } else {
    rounds = await db.list("rounds", { state: "Published" }, 501);
    if (rounds.length > 500)
      throw new Failure(503, "Recognition archive needs pagination.");
  }
  const winners = [],
    cache = new Map();
  for (const row of rounds) {
    try {
      const r = read(row, secret);
      if (r.state !== "Published" || (citation && r.citation !== citation))
        continue;
      const results = await certifiedResults(db, r);
      const entries = await slate(db, r, secret, cache);
      if (stale(entries)) continue;
      const eligible = entries.filter((e) => e.status === "Shortlisted");
      const winner = eligible.find((e) => e.card.id === r.pick)?.card;
      const score = results.find((s) => s.id === r.pick);
      if (!winner || !score) continue;
      const org = r.automatic ? winner.org : key("public-org", winner.org);
      winners.push({
        citation: r.citation,
        year: r.year,
        period: r.period,
        area: r.area,
        category: r.category,
        published: r.published,
        org,
        country: winner.country,
        name: winner.name,
        title: winner.title,
        score: score.total,
        annual: !!r.automatic,
        ...(citation
          ? {
              weights: r.weights,
              results: results.map((s) => {
                const entry = eligible.find((e) => e.card.id === s.id);
                return {
                  name: entry.card.name,
                  country: entry.card.country,
                  winner: s.id === r.pick,
                  impact: s.impact,
                  jury: s.jury,
                  votes: s.votes,
                  popularity: s.popularity,
                  total: s.total,
                };
              }),
            }
          : {}),
      });
    } catch (error) {
      // A failed signature must not make an unrelated certified award disappear.
      if (error.name !== "ImpactError") throw error;
    }
  }
  winners.sort(
    (a, b) =>
      b.published.localeCompare(a.published) ||
      a.citation.localeCompare(b.citation),
  );
  return { enabled: true, winners };
}

const xml = (s) =>
  String(s)
    .replace(
      /[\u0000-\u001f\u007f\ufffe\uffff\u202a-\u202e\u2066-\u2069]/g,
      " ",
    )
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function announcements(winners, origin) {
  const base = xml(origin) + "/hall-of-fame";
  return (
    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Agenda 2063 Monitor · Award announcements</title><link>' +
    base +
    "</link><description>Independent development recognition</description>" +
    winners
      .map((w) => {
        const url = base + "/" + w.citation;
        return (
          "<item><title>" +
          xml(
            w.year + " · " + w.name + " wins " + w.category + " · " + w.area,
          ) +
          "</title><link>" +
          url +
          "</link><guid>" +
          url +
          "</guid><pubDate>" +
          new Date(w.published).toUTCString() +
          "</pubDate></item>"
        );
      })
      .join("") +
    "</channel></rss>"
  );
}

export function credential(w, origin, badge = false) {
  const url = origin + "/hall-of-fame/" + w.citation;
  const green = "#0b4037",
    gold = "#e6be72",
    paper = "#fffaf0";
  const width = badge ? 600 : 1200,
    height = badge ? 600 : 848,
    cx = width / 2;
  const text = (
    value,
    y,
    size,
    color = green,
    font = "sans-serif",
    span = width - 120,
  ) => {
    const fitted = Math.min(
      size,
      span / (Math.max(1, Array.from(String(value)).length) * 0.8),
    );
    return (
      '<text x="' +
      cx +
      '" y="' +
      y +
      '" text-anchor="middle" font-family="' +
      font +
      '" font-size="' +
      fitted +
      '" fill="' +
      color +
      '">' +
      xml(value) +
      "</text>"
    );
  };
  const lines = (value, y, size, limit, color) => {
    const chars = Array.from(value);
    const n = Math.ceil(chars.length / limit) || 1,
      step = Math.ceil(chars.length / n);
    return Array.from({ length: n }, (_, i) =>
      text(
        chars.slice(i * step, (i + 1) * step).join(""),
        y + (i - (n - 1) / 2) * size * 1.14,
        size,
        color,
        "serif",
      ),
    ).join("");
  };
  const star = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8,
      r = i % 2 ? 15 : 40;
    return [cx + Math.cos(a) * r, (badge ? 105 : 108) + Math.sin(a) * r].join(
      ",",
    );
  }).join(" ");
  const art = badge
    ? '<circle cx="300" cy="300" r="293" fill="' +
      green +
      '" stroke="' +
      gold +
      '" stroke-width="10"/><circle cx="300" cy="300" r="276" stroke="' +
      gold +
      '" fill="none"/>' +
      text("AGENDA 2063 MONITOR", 191, 24, gold, "sans-serif", 394) +
      text(w.year + "  •  WINNER", 246, 46, paper, "serif") +
      lines(
        w.name,
        330,
        Math.min(32, 110 / Math.ceil(w.name.length / 26)),
        26,
        paper,
      ) +
      text(w.category, 430, 24, gold, "sans-serif", 400) +
      text(w.area, 460, 18, paper, "sans-serif", 360) +
      text(w.citation.slice(0, 16), 508, 14, gold, "monospace")
    : '<rect width="1200" height="848" fill="' +
      green +
      '"/><rect x="24" y="24" width="1152" height="800" fill="' +
      paper +
      '" stroke="' +
      gold +
      '" stroke-width="5"/><path d="M100 110H510 M690 110H1100 M100 610H1100" stroke="#b88840" stroke-width="2"/>' +
      text("AGENDA 2063 MONITOR", 184, 23) +
      text("Certificate of recognition", 255, 62, green, "serif") +
      text(w.year + "   /   " + w.area + "   /   " + w.category, 310, 26) +
      lines(
        w.name,
        421,
        Math.min(56, 145 / Math.ceil(w.name.length / 38)),
        38,
        green,
      ) +
      text(
        "Award recipient   ·   " +
          w.country +
          "   ·   Evidence year " +
          w.period,
        548,
        24,
      ) +
      text(
        "Final score " +
          w.score.toFixed(2) +
          " / 100   ·   Published " +
          w.published.slice(0, 10),
        584,
        21,
      ) +
      text("Verify current status and recipient", 666, 20) +
      text(url, 706, 16, green, "monospace") +
      text(
        "Independent recognition by Agenda 2063 Monitor. No official African Union mandate.",
        774,
        17,
      );
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width +
    '" height="' +
    height +
    '" viewBox="0 0 ' +
    width +
    " " +
    height +
    '"><title>' +
    xml(w.name + " · " + w.year + " · " + w.category) +
    "</title><desc>" +
    xml(url) +
    "</desc>" +
    art +
    '<polygon points="' +
    star +
    '" fill="' +
    gold +
    '"/></svg>'
  );
}
