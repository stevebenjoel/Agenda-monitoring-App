import { createHash } from "node:crypto";
import { key, iso } from "./spending.mjs";
import { Failure, event } from "./administration.mjs";

export const fullId = (s) => key("full-source-v1", s.$id, s.digest);
export async function currentAnalysis(t, s) {
  const original = await t.get("fullResearch", fullId(s));
  return original?.state === "Draft"
    ? original
    : t.get("newsAnalyses", analysisId(s));
}
export const analysisId = (s) => key("news-analysis", s.$id, s.digest);
export const storyDigest = (s) =>
  createHash("sha256")
    .update(
      JSON.stringify([s.title, s.summary, s.url, s.published, s.publisherUrl]),
    )
    .digest("hex");
const valid = (id) => typeof id === "string" && /^[a-f0-9]{36}$/.test(id);
export const normal = (s) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
const unique = (a) => [...new Set(a)];
const normalized = (a) => unique((a || []).map(normal).filter(Boolean)).sort();
// Preserve currency, decimal separators, percentages and unit case in quoted measures.
const measures = (values) =>
  unique(
    (values || []).map((s) => s.normalize("NFC").trim().replace(/\s+/gu, " ")),
  ).sort();
const titleOf = (d) =>
  d.facts.project?.length === 1 ? d.facts.project[0] : null;
function identity(s, d) {
  const title = normal(titleOf(d) || "");
  const places = normalized(d.facts.location),
    orgs = normalized(d.facts.implementer);
  // Never bridge country scopes or collapse numbered phases. Global is a feed scope only.
  if (
    title.length >= 4 &&
    s.country !== "GLOBAL" &&
    places.length <= 1 &&
    orgs.length <= 1 &&
    (places.length || orgs.length)
  ) {
    const anchor = places.length
      ? "place:" + places[0]
      : "implementer:" + orgs[0];
    if (anchor.split(":")[1].length >= 3)
      return key("project", s.country, title, anchor);
  }
  if (
    title.length >= 4 &&
    s.country === "GLOBAL" &&
    places.length === 1 &&
    orgs.length === 1
  )
    return key("global-project", title, places[0], orgs[0]);
  // Cluster unattributed exact reprints only, never unrelated unnamed projects.
  if (s.summary !== "-" && s.summary.length >= 40)
    return key("reprint", s.country, normal(s.title), normal(s.summary));
  return key("single", s.$id, s.digest);
}
export async function indexFinding(t, s, d, now, replace = false) {
  if (d.category === "Other") return;
  const previous = await t.get("newsFindings", s.$id);
  if (previous?.digest === s.digest && !replace) return;
  const autoId = identity(s, d);
  const data = {
    source: s.source,
    country: s.country,
    digest: s.digest,
    autoId,
    caseId:
      replace &&
      previous?.digest === s.digest &&
      previous.decision !== "Automatic"
        ? previous.caseId
        : autoId,
    decision:
      replace && previous?.digest === s.digest
        ? previous.decision
        : "Automatic",
    revision: (previous?.revision || 0) + 1,
    indexed: iso(now),
    reported: s.published === "-" ? s.seen : s.published,
  };
  if (previous) await t.patch("newsFindings", s.$id, data);
  else await t.add("newsFindings", s.$id, data);
}
export async function rows(db, table, ids) {
  const out = new Map(),
    all = unique(ids);
  for (let i = 0; i < all.length; i += 50) {
    const batch = all.slice(i, i + 50);
    for (const row of await db.list(table, { $id: batch }, batch.length))
      out.set(row.$id, row);
  }
  return out;
}
function current(s, src, a) {
  return (
    s &&
    src?.state === "Active" &&
    src.country === s.country &&
    s.digest === storyDigest(s) &&
    a?.state === "Draft" &&
    a.digest === s.digest &&
    a.story === s.$id
  );
}
// Index earlier Phase 25 drafts without replaying the model.
export async function backfill(db, clock = Date.now, checkpoint) {
  let after=checkpoint?.after,
    count = 0;
  do {
    const page = await db.list("newsStories", {}, 50, "$createdAt", after);
    const indexed = await rows(
      db,
      "newsFindings",
      page.map((s) => s.$id),
    );
    for (const s of page) {
      if (indexed.get(s.$id)?.digest === s.digest) continue;
      const added = await db.transaction(async (t) => {
        const story = await t.get("newsStories", s.$id);
        if (!story || s.digest !== story.digest) return false;
        const job = await t.get("newsAnalyses", analysisId(story));
        if (!current(story, await t.get("newsSources", story.source), job))
          return false;
        const draft = JSON.parse(job.body);
        if (draft.category === "Other") return false;
        await indexFinding(t, story, draft, clock());
        return true;
      });
      if (added) count++;
    }
    after = page.length === 50 ? page.at(-1).$id : null;
    if(checkpoint)return {after,count};
  } while (after);
  return count;
}
function check(ok) {
  if (!ok)
    throw new Failure(
      422,
      "Check the current reports, match and review note. Refresh before retrying.",
    );
}
export async function reviewFinding(t, actor, x, now) {
  if (!actor.permissions.includes("review"))
    throw new Failure(403, "Reviewer access required.");
  check(
    typeof x.reason === "string" &&
      x.reason.trim().length >= 8 &&
      x.reason.length <= 300 &&
      ["Link", "Split", "Reset"].includes(x.decision),
  );
  async function read(id, revision) {
    check(valid(id));
    const row = await t.get("newsFindings", id),
      s = await t.get("newsStories", id);
    check(
      row &&
        row.revision === revision &&
        s &&
        row.source === s.source &&
        row.digest === s.digest &&
        current(
          s,
          await t.get("newsSources", s.source),
          await currentAnalysis(t, s),
        ),
    );
    return row;
  }
  const row = await read(x.id, x.revision);
  let assigned = row.autoId;
  if (x.decision === "Link") {
    const target = await read(x.target, x.targetRevision);
    check(target.country === row.country && target.caseId !== row.caseId);
    assigned = target.caseId;
  }
  if (x.decision === "Split") assigned = key("isolated", x.id, row.digest);
  check(row.caseId !== assigned);
  const review = key("news-review", x.id, row.revision);
  await t.add("newsReviews", review, {
    story: x.id,
    digest: row.digest,
    prior: row.caseId,
    assigned,
    actor: actor.account,
    reason: x.reason.trim(),
    decision: x.decision,
    recorded: iso(now),
  });
  await t.patch("newsFindings", x.id, {
    caseId: assigned,
    decision: x.decision,
    revision: row.revision + 1,
  });
  await event(t, actor.account, "News identity " + x.decision, review);
}
function organizations(d, country) {
  const list = [];
  for (const role of ["implementer", "funder"]) {
    for (const name of d.facts[role] || []) {
      const label = normal(name);
      if (label)
        list.push({ id: key("organization", country, label), name, role });
    }
  }
  return list;
}
const date = (r) => (r.published === "-" ? r.seen : r.published);
function tokens(s) {
  return new Set(normal(s).split(" ").filter(Boolean));
}
function similarity(a, b) {
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  for (const t of a) if (b.has(t)) overlap++;
  return overlap / (a.size + b.size - overlap);
}
function summarize(group, registry) {
  const reports = group.sort(
    (a, b) => date(b).localeCompare(date(a)) || a.id.localeCompare(b.id),
  );
  const orgs = new Map(),
    clusters = [];
  for (const r of reports) {
    for (const org of r.organizations) {
      if (!orgs.has(org.id)) {
        const matches = registry.get(org.id) || [];
        orgs.set(org.id, {
          ...org,
          roles: [],
          aliases: [],
          registries: matches,
        });
      }
      const item = orgs.get(org.id);
      if (!item.roles.includes(org.role)) item.roles.push(org.role);
      if (!item.aliases.includes(org.name)) item.aliases.push(org.name);
    }
    const signature = JSON.stringify([
      r.stage,
      ...["date", "investment", "beneficiaries", "output"].map((k) =>
        measures(r.facts[k]),
      ),
      r.numbers,
    ]);
    const copy = clusters.find(
      (c) =>
        c.signature === signature &&
        (c.text === r.text ||
          (r.words.size >= 10 && similarity(c.words, r.words) >= 0.88)),
    );
    if (copy) {
      r.duplicateOf = copy.id;
      r.duplicateType =
        copy.text === r.text ? "Repeated wording" : "Similar wording";
    } else clusters.push({ signature, text: r.text, words: r.words, id: r.id });
  }
  const first = reports[0],
    warnings = [];
  const distinct = (k) =>
    unique(reports.flatMap((r) => normalized(r.facts[k])));
  if (reports.some((r) => !r.project))
    warnings.push("Project name missing or ambiguous");
  if (distinct("location").length > 1) warnings.push("Different locations");
  if (distinct("implementer").length > 1)
    warnings.push("Different implementers");
  for (const k of ["beneficiaries", "investment", "output"]) {
    if (measures(reports.flatMap((r) => r.facts[k] || [])).length > 1)
      warnings.push("Compare reported " + k);
  }
  const stages = unique(
    reports.map((r) => r.stage).filter((s) => s !== "Unknown"),
  );
  if (
    stages.some((s) => ["Suspended", "Abandoned"].includes(s)) &&
    stages.some((s) => ["Commissioned", "Operational", "Completed"].includes(s))
  )
    warnings.push("Delivery and setback both reported");
  if (
    reports.some((r) =>
      reports.some(
        (other) =>
          other !== r &&
          date(r).slice(0, 10) === date(other).slice(0, 10) &&
          r.stage !== other.stage &&
          ![r.stage, other.stage].includes("Unknown"),
      ),
    )
  )
    warnings.push("Different stages reported on one day");
  const institutions = [...orgs.values()];
  if (institutions.some((o) => o.registries.length > 1))
    warnings.push("Multiple registry name matches");
  const names = unique(reports.map((r) => r.project).filter(Boolean));
  const publishers = unique(
    reports.map((r) => new URL(r.publisherUrl).hostname),
  );
  return {
    id: first.caseId,
    country: first.country,
    title: names[0] || first.title,
    aliases: names.slice(1),
    stage: first.stage,
    latest: date(first),
    institutions,
    warnings,
    locations: unique(reports.flatMap((r) => r.facts.location || [])),
    publishers,
    duplicates: reports.length - clusters.length,
    related: [],
    reports,
  };
}
function related(a, b) {
  if (a.country !== b.country) return false;
  const name = similarity(a.words, b.words);
  const samePlace = a.places.some((p) => b.places.includes(p));
  const sameOrg = a.orgs.some((id) => b.orgs.includes(id));
  return (
    name === 1 ||
    (name >= 0.5 && (sameOrg || samePlace)) ||
    (sameOrg && samePlace)
  );
}
export async function projectView(
  db,
  query,
  country,
  after,
  forEvidence = false,
  caseIds,
) {
  const caseId = query.get("case");
  check(!caseId || valid(caseId));
  const filter = caseIds
    ? { caseId: caseIds }
    : caseId
      ? { caseId }
      : country
        ? { country }
        : {};
  const limit = caseIds ? 1000 : caseId ? 100 : 250;
  const page = await db.list(
    "newsFindings",
    filter,
    limit + 1,
    "reported",
    after || undefined,
  );
  // Large evidence batches are split by the caller before fetching article bodies.
  if (caseIds && page.length > limit)
    return { projects: [], next: page[limit - 1].$id };
  let batch = page.slice(0, limit);
  if (caseIds) {
    // Match the single-case review limit even when old stories are inactive.
    const counts = new Map();
    for (const r of batch)
      counts.set(r.caseId, (counts.get(r.caseId) || 0) + 1);
    batch = batch.filter((r) => counts.get(r.caseId) <= 100);
  }
  const stories = await rows(
    db,
    "newsStories",
    batch.map((r) => r.$id),
  );
  const analyses = await rows(
    db,
    "newsAnalyses",
    [...stories.values()].map(analysisId),
  );
  const full = await rows(
    db,
    "fullResearch",
    [...stories.values()].map(fullId),
  );
  const extra = [];
  let limitedSightings = false;
  for (let i = 0; !forEvidence && i < batch.length; i += 50) {
    const ids = batch.slice(i, i + 50).map((r) => r.$id);
    const sightings = await db.list("newsSightings", { story: ids }, 251);
    limitedSightings ||= sightings.length > 250;
    extra.push(...sightings.slice(0, 250));
  }
  const sources = await rows(
    db,
    "newsSources",
    [...batch, ...extra].map((r) => r.source),
  );
  const groups = new Map();
  for (const row of batch) {
    const s = stories.get(row.$id),
      src = sources.get(row.source);
    if (
      !s ||
      row.digest !== s.digest ||
      row.source !== s.source ||
      row.country !== s.country ||
      (country && country !== s.country)
    )
      continue;
    const doc = full.get(fullId(s));
    const a = doc?.state === "Draft" ? doc : analyses.get(analysisId(s));
    if (!current(s, src, a)) continue;
    const d = JSON.parse(a.body);
    const text = normal(d.original ? d.english : s.title + " " + s.summary);
    const also = extra
      .filter(
        (e) =>
          e.story === s.$id &&
          e.source !== s.source &&
          sources.get(e.source)?.state === "Active",
      )
      .map((e) => ({
        name: sources.get(e.source).name,
        url: sources.get(e.source).url,
        seen: e.seen,
      }));
    const report = {
      id: s.$id,
      revision: row.revision,
      caseId: row.caseId,
      decision: row.decision,
      country: s.country,
      project: titleOf(d),
      stage: d.stage,
      stageQuote: d.stageQuote,
      facts: d.facts,
      goals: d.goals.map((g) => g.id),
      organizations: organizations(d, s.country),
      text,
      words: tokens(text),
      numbers: (
        (d.original
          ? d.citations.map((c) => c.quote).join(" ")
          : s.title + " " + s.summary
        ).match(/\p{Sc}|[%‰]|[+\-−]?\p{N}+(?:[.,٫٬]\p{N}+)*/gu) || []
      ).join("|"),
      title: d.original ? d.headline : s.title,
      url: d.original ? a.url : s.url,
      summary: d.original ? d.english : s.summary,
      ...(d.original
        ? { periodEvidence: d.periodEvidence, sourceHash: a.sourceHash }
        : {}),
      seen: s.seen,
      published: s.published,
      digest: s.digest,
      feed: src.name,
      publisherUrl: s.publisherUrl,
      also,
    };
    if (!groups.has(row.caseId)) groups.set(row.caseId, []);
    groups.get(row.caseId).push(report);
  }
  const registry = new Map();
  const indexed =
    groups.size && !forEvidence
      ? await db.list(
          "institutions",
          country && country !== "GLOBAL" ? { country } : {},
          2001,
        )
      : [];
  for (const org of indexed) {
    if (org.state !== "Indexed") continue;
    const id = key("organization", org.country, normal(org.name));
    if (!registry.has(id)) registry.set(id, []);
    registry.get(id).push(org.registry);
  }
  const projects = [...groups.values()]
    .map((g) => summarize(g, registry))
    .sort((a, b) => b.latest.localeCompare(a.latest));
  const signals = projects.map((p) => ({
    id: p.id,
    country: p.country,
    words: tokens(p.title),
    orgs: p.institutions.map((o) => o.id),
    places: normalized(p.locations),
  }));
  for (const [i, p] of projects.entries()) {
    if (!caseId && !caseIds)
      p.related = signals
        .filter((q) => q.id !== p.id && related(signals[i], q))
        .slice(0, 5)
        .map((q) => q.id);
    for (const r of p.reports) {
      delete r.text;
      delete r.words;
      delete r.numbers;
      delete r.organizations;
    }
  }
  return {
    projects,
    next: page.length > limit ? page[limit - 1].$id : null,
    limitedRegistry: indexed.length > 2000,
    limitedSightings,
  };
}
