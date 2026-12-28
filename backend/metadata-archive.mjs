import { metadataReview } from "./research-review.mjs";
import { policyId } from "./article-rights.mjs";
import { rows, storyDigest } from "./news-projects.mjs";
import { cleanUrl } from "./feeds.mjs";
import { institution, agencies } from "./institutions-index.mjs";
import { controls, iso } from "./spending.mjs";
import { compareClaim, evidenceBrief } from "./local-claims.mjs";

const scope = "feeds";
const hostOf = (u) => (cleanUrl(u) ? new URL(u).hostname : "-");
const newCounts = () => ({
  Candidate: 0,
  Held: 0,
  Excluded: 0,
  "No signal": 0,
  agencies: {},
});
function adjust(counts, r, n) {
  counts[r.outcome] += n;
  if (r.agency === "-") return;
  const a = (counts.agencies[r.agency] ??= { direct: 0, indirect: 0 });
  a[r.direct ? "direct" : "indirect"] += n;
}
// Bounded recent lane plus a durable historical cursor. No article retrieval,
// model calls, spending writes or retained excerpts in the screening index.
export async function archiveTick(db, news, now, size = 20) {
  if (!news?.hosts || (await controls(db)).paused) return;
  const p = await db.get("metadataProgress", scope);
  const scan = !p || p.next <= iso(now);
  const cursor =
    scan &&
    p?.cursor &&
    p.cursor !== "-" &&
    (await db.get("newsStories", p.cursor))
      ? p.cursor
      : undefined;
  const [latest, page] = await Promise.all([
    db.list("newsStories", {}, size, "seen"),
    scan ? db.list("newsStories", {}, size, "$createdAt", cursor) : [],
  ]);
  const selected = new Map([...latest, ...page].map((s) => [s.$id, s]));
  const prior = await rows(db, "metadataIndex", [...selected.keys()]);
  const batch = [...selected.values()].filter(
    (s) =>
      prior.get(s.$id)?.digest !== s.digest ||
      page.some((r) => r.$id === s.$id),
  );
  if (!scan && !batch.length) return;
  const grants = await db.list("publisherRights");
  const [policies, sources] = await Promise.all([
    rows(
      db,
      "rightsPolicies",
      grants.map((g) => policyId(g.host, g.revision)),
    ),
    rows(
      db,
      "newsSources",
      batch.map((s) => s.source),
    ),
  ]);
  const outcomes = new Map(),
    reasons = new Map(),
    updates = [];
  const permitted = batch.filter((s) => {
    const src = sources.get(s.source);
    return (
      src?.state === "Active" &&
      src.kind === "Feed" &&
      news.hosts.has(hostOf(src.url)) &&
      storyDigest(s) === s.digest
    );
  });
  const candidates = await metadataReview(
    db,
    grants,
    policies,
    now,
    permitted,
    outcomes,
    reasons,
  );
  const active = new Set(permitted.map((s) => s.$id));
  const counts = p ? JSON.parse(p.counts) : newCounts();
  // Count only the historical lane. A restart discards a partial pass.
  if (scan) {
    const pass = cursor ? (counts.pass ?? {}) : {};
    const sources = cursor ? (counts.sources ?? []) : [];
    const evidence = cursor ? (counts.evidence ?? {}) : {};
    const complete = cursor ? counts.fromHead === true : true;
    const cache = new Map(),
      observations = new Map();
    for (const lead of candidates) {
      if (
        !page.some(
          (s) => s.url === lead.url && outcomes.get(s.$id) === "Candidate",
        )
      )
        continue;
      const metric = lead.claim.metric;
      if (metric && !observations.has(metric))
        observations.set(
          metric,
          await db.list("primarySources", { metric }, 501),
        );
      const brief = await assess(
        db,
        lead,
        observations.get(metric) || [],
        now,
        cache,
      );
      evidence[brief.status] = (evidence[brief.status] || 0) + 1;
    }
    for (const story of page) {
      const reason =
        reasons.get(story.$id) ||
        outcomes.get(story.$id) ||
        "Inactive, unlisted or changed feed";
      pass[reason] = (pass[reason] || 0) + 1;
      if (
        reason === "Open licence hint needs permission" ||
        reason === "No current metadata permission"
      ) {
        const host = hostOf(story.url);
        if (
          host.length > 100 ||
          (!institution(host) && !reason.startsWith("Open"))
        )
          continue;
        let entry = sources.find((x) => x.host === host);
        if (!entry && sources.length < 6) {
          entry = { host, count: 0, open: 0 };
          sources.push(entry);
        }
        if (entry) {
          entry.count++;
          if (reason.startsWith("Open")) entry.open++;
        }
      }
    }
    counts.pass = pass;
    counts.sources = sources;
    counts.evidence = evidence;
    counts.fromHead = complete;
    if (page.length < size && complete)
      counts.audit = { checked: iso(now), reasons: pass, sources, evidence };
  }
  for (const s of batch) {
    const direct = hostOf(s.url) !== "news.google.com";
    const host = active.has(s.$id)
      ? hostOf(direct ? s.url : s.publisherUrl)
      : "-";
    const agency = institution(host) || "-";
    const data = {
      agency,
      host: agency === "-" ? "-" : host,
      direct,
      digest: s.digest,
      checked: iso(now),
      outcome: outcomes.get(s.$id) || "Excluded",
    };
    const old = prior.get(s.$id);
    if (
      old &&
      Object.keys(data).every((k) => k === "checked" || data[k] === old[k])
    )
      continue;
    if (old) adjust(counts, old, -1);
    adjust(counts, data, 1);
    updates.push([old ? "patch" : "add", s.$id, data]);
  }
  const end = scan && page.length < size;
  const progress = {
    cursor: scan ? (end ? "-" : page.at(-1).$id) : p.cursor,
    checked: iso(now),
    next: scan ? iso(now + (end ? 3600000 : 30000)) : p.next,
    cycles: (p?.cycles || 0) + Number(end),
    counts: JSON.stringify(counts),
  };
  await db.transaction(async (t) => {
    if (
      (await controls(t)).paused ||
      (await t.get("metadataProgress", scope))?.checked !== p?.checked
    )
      return;
    // Bound concurrency on the worker and commit the cursor with its results.
    for (let i = 0; i < updates.length; i += 4)
      await Promise.all(
        updates
          .slice(i, i + 4)
          .map(([op, id, data]) => t[op]("metadataIndex", id, data)),
      );
    await t[p ? "patch" : "add"]("metadataProgress", scope, progress);
  });
  return new Set(candidates.map((s) => s.claim.metric).filter(Boolean));
}

async function assess(db, lead, primary, now, cache) {
  try {
    lead.comparisons = await compareClaim(db, lead, primary, now, cache);
  } catch (error) {
    // A registry refresh can change chunks mid-read. Never use a partial
    // series or let a damaged observation block the entire archive cursor.
    if (error.message !== "Series changed during read") throw error;
    lead.comparisons = [];
    return { status: "Incomplete comparison", families: 0, summary: null };
  }
  const brief = evidenceBrief(lead);
  if (
    lead.claim.metric &&
    (primary.length > 500 || !cache.has(lead.claim.metric)) &&
    brief.status !== "Investigate conflict"
  )
    brief.status = "Incomplete comparison";
  return brief;
}
export async function archiveView(db, grants, policies, primary, now, after) {
  const [kind, marker] = (after || "").split(":");
  const review = kind === "Held" || kind === "Excluded";
  const [progress, total, index] = await Promise.all([
    db.get("metadataProgress", scope),
    db.count("newsStories", {}),
    db.list(
      "metadataIndex",
      { outcome: review ? kind : "Candidate" },
      21,
      "checked",
      review ? marker : after || undefined,
    ),
  ]);
  const counts = progress ? JSON.parse(progress.counts) : newCounts();
  const {
    agencies: matches,
    audit,
    pass,
    fromHead,
    sources,
    evidence,
    ...outcomes
  } = counts;
  const directory = Object.entries(agencies)
    .filter(([, root]) => root)
    .map(([agency, root]) => ({
      agency,
      root,
      ...(matches[agency] || { direct: 0, indirect: 0 }),
    }));
  for (const [agency, stats] of Object.entries(matches))
    if (!directory.some((r) => r.agency === agency))
      directory.push({ agency, root: "", ...stats });
  directory.sort((a, b) => b.direct - a.direct || b.indirect - a.indirect);
  for (const entry of directory) {
    entry.permissions = grants
      .filter((g) => institution(g.host) === entry.agency)
      .map((g) => ({
        host: g.host,
        state: Date.parse(g.expires) > now ? g.state : "Expired",
      }));
  }
  const page = index.slice(0, 20);
  const originals = await rows(
    db,
    "newsStories",
    page.map((r) => r.$id),
  );
  const stories = page
    .map((r) => {
      const s = originals.get(r.$id);
      return s?.digest === r.digest ? s : null;
    })
    .filter(Boolean);
  const reasons = new Map();
  const leads = await metadataReview(
    db,
    grants,
    policies,
    now,
    stories,
    new Map(),
    reasons,
    review,
  );
  const checks = review
    ? page.map((r) => {
        const s = originals.get(r.$id);
        const unchanged =
          s && s.digest === r.digest && storyDigest(s) === r.digest;
        const reason = unchanged ? reasons.get(r.$id) : "Missing or changed";
        return {
          id: r.$id,
          reason: reason || "Await worker recheck",
          host:
            reason === "Open licence hint needs permission" ||
            reason === "No current metadata permission"
              ? hostOf(s.url)
              : undefined,
        };
      })
    : [];

  const cache = new Map();
  for (const s of leads) {
    const records =
      primary.length >= 500 && s.claim.metric
        ? await db.list("primarySources", { metric: s.claim.metric }, 501)
        : primary;
    s.brief = await assess(db, s, records, now, cache);
  }
  const screened = outcomes.Candidate + outcomes["No signal"];
  return {
    directory,
    audit,
    checks,
    review: review ? kind : null,
    outcomes,
    total,
    screened,
    checked: progress?.checked,
    cycles: progress?.cycles || 0,
    leads,
    next:
      index.length > 20 ? (review ? kind + ":" : "") + page.at(-1).$id : null,
  };
}
