import { scoped, covers } from "./publication-scope.mjs";
import { extractClaim } from "./local-claims.mjs";
import { Failure } from "./administration.mjs";
import { key } from "./spending.mjs";
import { cleanUrl } from "./feeds.mjs";
import {
  analysisId,
  fullId,
  rows,
  storyDigest,
  normal,
} from "./news-projects.mjs";
import { screen } from "./local-research.mjs";
import { policyId } from "./article-rights.mjs";
import { institution } from "./institutions-index.mjs";

export function evidenceRecord(x, data) {
  const { coverage, attribution, exceptions } = x;
  const note = (v) =>
    typeof v === "string" &&
    v.trim().length >= 8 &&
    v.length <= 400 &&
    !/[\x00-\x1f]/.test(v);
  if (
    !["Article", "Publisher", "Agreement", "Publication"].includes(coverage) ||
    (coverage === "Agreement") !== (x.basis === "Agreement") ||
    !note(attribution) ||
    !note(exceptions) ||
    (coverage === "Publisher" &&
      (new URL(data.authority).hostname !== data.host ||
        new URL(data.authority).pathname === "/"))
  )
    throw new Failure(
      422,
      "Check coverage, publisher policy URL, attribution and exceptions.",
    );
  return {
    host: data.host,
    revision: data.revision,
    coverage,
    attribution: attribution.trim(),
    exceptions: exceptions.trim(),
  };
}

// Supplement metadata only. Do not change paid job selection or cache keys.
const extraTopics = [
  [
    "Education",
    /\b(madarasa|salas de aula|salles de classe|aulas)\b|مدارس|فصول دراسية/u,
  ],
  [
    "Health and services",
    /\b(zahanati|vituo vya afya|dispensaires?|postos de saude|assainissement|saneamento)\b|مستشفيات|عيادات/u,
  ],
  [
    "Infrastructure",
    /\b(madaraja|ponts?|pontes|rodovias|viaducs?)\b|جسور|الطرق/u,
  ],
  [
    "Energy",
    /\b(usambazaji wa umeme|electrification|eletrificacao)\b|الكهرباء/u,
  ],
];
// Only stored excerpts of active, reviewed direct feeds. Never fetch, retain prose or promote to evidence.
export async function metadataReview(
  db,
  grants,
  policies,
  now,
  batch,
  outcomes = new Map(),
  reasons = new Map(),
  auditOnly = false,
) {
  const allowed = new Map();
  for (const g of grants) {
    const p = policies.get(policyId(g.host, g.revision));
    if (
      scoped(g) &&
      Date.parse(g.expires) > now &&
      p?.host === g.host &&
      p.revision === g.revision &&
      p.state === g.state &&
      p.expires === g.expires &&
      p.authority === g.authority &&
      ["metadata", "discovery"].every((v) => p.purposes.split(",").includes(v))
    )
      allowed.set(g.host, p);
  }
  if (!allowed.size && !batch) return [];
  const stories = batch ?? (await db.list("newsStories", {}, 100, "seen"));
  const exact = await rows(
    db,
    "publicationScopes",
    grants
      .filter((g) => g.state === "Publication")
      .map((g) => policyId(g.host, g.revision)),
  );
  const [sources, hints, holds, decisions] = await Promise.all([
    rows(
      db,
      "newsSources",
      stories.map((s) => s.source),
    ),
    rows(
      db,
      "feedLicences",
      stories.map((s) => s.$id),
    ),
    rows(
      db,
      "charges",
      stories.flatMap((s) => [analysisId(s), fullId(s)]),
    ),
    rows(db, "articleRights", stories.map(fullId)),
  ]);
  const found = new Map();
  for (const s of stories) {
    const src = sources.get(s.source),
      hint = hints.get(s.$id);
    if (
      src?.state !== "Active" ||
      src.kind !== "Feed" ||
      src.country !== s.country ||
      !src.rights ||
      src.rights === "-" ||
      !cleanUrl(src.url) ||
      cleanUrl(s.url) !== s.url ||
      !s.url ||
      storyDigest(s) !== s.digest
    ) {
      reasons.set(s.$id, "Source, scope or digest invalid");
      continue;
    }
    const reserved = holds.get(analysisId(s))?.state === "Reserved";
    if (reserved || holds.has(fullId(s))) {
      outcomes.set(s.$id, "Held");
      reasons.set(
        s.$id,
        reserved ? "Analysis reserved" : "Original charge on file",
      );
      continue;
    }
    const host = new URL(s.url).hostname,
      p = allowed.get(host),
      d = decisions.get(fullId(s));
    let reason;
    if (host === "news.google.com" || new URL(src.url).hostname !== host)
      reason = "Indirect link";
    else if (
      hint &&
      (hint.host !== host ||
        hint.digest !== s.digest ||
        ["Restricted", "Conflicting"].includes(hint.license))
    )
      reason = "Licence mismatch or restriction";
    else if (
      d &&
      ![
        "Site licence only",
        "Publisher policy review",
        "Purpose restricted",
        "Eligible",
      ].includes(d.reason)
    )
      reason = "Article exception";
    else if (!p)
      reason = [
        "CC BY 3.0",
        "CC BY 4.0",
        "CC BY-SA 4.0",
        "CC0",
        "OGL v3",
        "Public Domain Mark",
      ].includes(hint?.license)
        ? "Open licence hint needs permission"
        : "No current metadata permission";
    else if (!covers(p, s.url, exact.get(policyId(host, p.revision))))
      reason = "Outside approved publications";
    else if (
      hint &&
      !["Unverified", "-", p.basis].includes(hint.license) &&
      p.basis !== "Agreement"
    )
      reason = "Licence basis differs";
    else if (found.has(s.url)) reason = "Duplicate in batch";
    if (reason) {
      reasons.set(s.$id, reason);
      continue;
    }
    if (auditOnly) continue;
    const { topics, goals, priority } = screen(s);
    const claim = extractClaim(s, now);
    const text = normal(
      [s.title, s.summary].join(" ").replace(/https?:\/\/\S+/gu, " "),
    ).replace(/\p{M}/gu, "");
    for (const [topic, pattern] of extraTopics)
      if (!topics.includes(topic) && pattern.test(text)) topics.push(topic);
    const candidate =
      priority ||
      claim.metric ||
      (claim.stage !== "-" && claim.stage !== "Check context" && topics.length);
    outcomes.set(s.$id, candidate ? "Candidate" : "No signal");
    if (candidate)
      found.set(s.url, {
        host,
        country: s.country,
        url: s.url,
        topics,
        goals,
        priority: priority || 1,
        claim,
      });
  }
  return [...found.values()]
    .sort((a, b) => b.priority - a.priority)
    .slice(0, batch ? batch.length : 10);
}

export function alternatives(primary, discovery, open, now) {
  const hosts = new Map();
  function add(host, signal, link) {
    const agency = institution(host, primary, now);
    const row = hosts.get(host) ?? { host, agency, signals: [], link };
    if (!row.signals.includes(signal)) row.signals.push(signal);
    if (!row.link && link) row.link = link;
    hosts.set(host, row);
  }
  for (const s of primary)
    if (
      s.state === "Reviewed" &&
      Date.parse(s.expires) > now &&
      cleanUrl(s.url)
    )
      add(new URL(s.url).hostname, "Reviewed primary source", s.url);
  for (const s of discovery.items)
    if (s.agency) add(s.host, "Institutional feed match", s.links[0]);
  for (const s of open) if (s.count) add(s.host, "Licence signal", s.links[0]);
  const score = (s) =>
    Number(!!s.agency) * 2 +
    s.signals.length +
    Number(s.signals.includes("Reviewed primary source"));
  return [...hosts.values()]
    .sort((a, b) => score(b) - score(a) || a.host.localeCompare(b.host))
    .slice(0, 20);
}

export function shortlist(ready) {
  const chosen = ready.slice(0, 5);
  return {
    items: chosen.map(({ url, country }) => ({ url, country })),
    fingerprint:
      chosen.length === 5
        ? key(
            "shortlist",
            ...chosen.flatMap((s) => [fullId(s), s.reviewBinding]),
          )
        : null,
  };
}
