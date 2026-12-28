import { archiveView } from "./metadata-archive.mjs";
import { shortlist, alternatives, metadataReview } from "./research-review.mjs";
import { publisherGuidance } from "./publisher-guidance.mjs";
import { supervision } from "./supervision.mjs";
import { openLeads, rightsSummary } from "./rights-review.mjs";
import { discover, plan } from "./pilot-review.mjs";
import { grantId, validGrant, readiness, allowed } from "./preflight-news.mjs";
import { checkConflicts, agencies, suggest } from "./primary.mjs";
import { policyId, purposes } from "./article-rights.mjs";
import { build } from "./worker-build.mjs";
import { controls } from "./spending.mjs";
import { evidenceView } from "./corroboration.mjs";
import { rows, fullId } from "./news-projects.mjs";
import { key, iso } from "./spending.mjs";
import { Failure } from "./administration.mjs";
import { cleanUrl } from "./feeds.mjs";
import { decode, digest } from "./discovery.mjs";
import { indicators } from "./studies.mjs";
import { countries } from "../src/atlasData.ts";

function requireReview(
  ok,
  message = "Refresh the source review and check the project identity.",
) {
  if (!ok) throw new Failure(422, message);
}
async function support(db, job, now = Date.now()) {
  requireReview(
    await allowed(db, job, now),
    "Review current publisher permission.",
  );
  await checkConflicts(db, job, now);
  const f = await db.get("newsFindings", job.story);
  requireReview(f && job.state === "Draft" && job.digest === f.digest);
  const evidence = await evidenceView(db, f.caseId, { permissions: [] });
  const source = evidence.reports.find((r) => r.id === job.story);
  requireReview(
    source?.sourceHash === job.sourceHash &&
      source.url === job.url &&
      source.rating?.period,
    "Check source ownership, citation and reporting period in Project histories.",
  );
  const { period } = source.rating;
  const claims = ["stage", "implementer"].map((field) => {
    const claim = evidence.claims.find(
      (c) => c.field === field && c.period === period,
    );
    requireReview(
      claim &&
        !claim.withheld &&
        claim.score >= evidence.policy.thresholds[2] &&
        claim.representatives.includes(source.id) &&
        claim.components.context === 100 &&
        claim.representatives.length >= 2 &&
        claim.representatives.every((id) => {
          const r = evidence.reports.find((item) => item.id === id);
          return (
            r?.sourceHash &&
            r.country &&
            r.country === source.country &&
            r.project &&
            r.project === source.project &&
            r.rating?.documented.includes(field) &&
            r.rating.checks.includes("time") &&
            r.rating.checks.includes("place")
          );
        }),
      "Require independently documented full sources for the stage and implementer, with time, place and sufficient confidence.",
    );
    return [claim.id, claim.selected, claim.representatives.slice().sort()];
  });
  for (const storyId of new Set(claims.flatMap((c) => c[2]))) {
    if (storyId === job.story) continue;
    const story = await db.get("newsStories", storyId);
    const supporting = story && (await db.get("fullResearch", fullId(story)));
    requireReview(
      supporting?.state === "Draft" && (await allowed(db, supporting, now)),
      "Check the other publishers’ permissions.",
    );
    await checkConflicts(db, supporting, now);
  }
  return {
    source,
    period,
    binding: key(
      "binding",
      job.$id,
      f.caseId,
      job.sourceHash,
      evidence.policy.version,
      JSON.stringify(claims),
    ),
  };
}
export async function currentBinding(db, row) {
  const a = decode(row);
  if (!a.research) return true;
  const job = await db.get("fullResearch", row.mission);
  if (!job || job.lead !== row.$id || job.url !== row.url) return false;
  try {
    return (await support(db, job)).binding === a.research;
  } catch (e) {
    if ([404, 422].includes(e.status)) return false;
    throw e;
  }
}
export async function researchCommand(t, actor, x, now) {
  const can = (p) => actor.permissions.includes(p);
  if (x.action === "newsAcceptPilot") {
    requireReview(
      can("manage") && x.consent === true,
      "Administrator acceptance required.",
    );
    const pilot = await t.list("fullResearch", { batch: "Pilot" }, 101);
    const charges = await rows(
      t,
      "charges",
      pilot.filter((j) => j.state === "Interrupted").map((j) => j.$id),
    );
    requireReview(
      pilot.length === 100 &&
        pilot.every(
          (j) =>
            [
              "Partial",
              "Draft",
              "Duplicate",
              "Unavailable",
              "Rejected",
              "Blocked",
            ].includes(j.state) ||
            (j.state === "Interrupted" &&
              ["Metered", "Reconciled"].includes(charges.get(j.$id)?.state)),
        ) &&
        pilot.some((j) => j.state === "Draft"),
      "Reconcile unfinished pilot records and inspect at least one validated result.",
    );
    await t.add("events", key("accept-pilot", "v1"), {
      actor: actor.account,
      action: "Approved full research backlog",
      subject: "v1",
    });
    return;
  }
  requireReview(typeof x.id === "string" && /^[a-f0-9]{36}$/.test(x.id));
  const j = await t.get("fullResearch", x.id);
  requireReview(j);
  const s = await t.get("newsStories", j.story);
  requireReview(s && fullId(s) === j.$id);
  if (x.action === "newsOriginalURL") {
    requireReview(
      can("review") &&
        x.consent === true &&
        ["Unavailable", "Held"].includes(j.state) &&
        !(await t.get("charges", x.id)),
    );
    const url = cleanUrl(x.url);
    const publisher = cleanUrl(s.publisherUrl) || cleanUrl(s.url);
    requireReview(
      url &&
        url.length <= 1024 &&
        url === x.url &&
        publisher &&
        new URL(url).hostname === new URL(publisher).hostname &&
        new URL(url).pathname !== "/",
      "Use an original article from the named publisher. Host approval is also required.",
    );
    const prior = await t.get("charges", key("news-analysis", s.$id, s.digest));
    requireReview(
      prior?.state !== "Reserved",
      "Reconcile uncertain prior usage first.",
    );
    const host = new URL(url).hostname;
    const grant = await t.get("publisherRights", grantId(host));
    requireReview(
      validGrant(grant, now),
      "Check the full-text permission first.",
    );
    const old = await t.get("articleChecks", x.id);
    await t[old ? "patch" : "add"]("articleChecks", x.id, {
      host,
      story: j.story,
      digest: j.digest,
      url,
      reason: "Review URL",
      revision: grant.revision,
      checked: iso(now),
      scope: old?.scope || "-",
      attempts: 0,
      sourceHash: "-",
      country: s.country,
    });
    await t.patch("fullResearch", x.id, {
      sourceHash: "-",
      acquired: "-",
      state: "Queued",
      wake: iso(now),
      attempts: 0,
      url,
      reason: "Publisher URL checked",
    });
    await t.add("events", key("original-url", x.id, url, now), {
      actor: actor.account,
      action: "Confirmed publisher URL",
      subject: x.id,
    });
    return;
  }
  requireReview(
    x.action === "newsPromote" &&
      can("research") &&
      x.consent === true &&
      j.lead === "-" &&
      j.url.length <= 512,
  );
  const { source, period, binding } = await support(t, j, now);
  const d = JSON.parse(j.body);
  requireReview(
    countries.some((c) => c.code === s.country) &&
      d.facts.project?.length === 1 &&
      d.facts.implementer?.length === 1 &&
      d.facts.location?.length &&
      s.published !== "-" &&
      indicators.has(x.metric) &&
      d.goals.some((g) => g.id === indicators.get(x.metric).goal && g.quote),
    "Check country, unique project and implementer, location, publication date and a cited goal matching the series.",
  );
  const locator = d.citations.find((c) => c.quote === d.stageQuote);
  requireReview(
    locator &&
      [
        "Announced",
        "Planned",
        "Funded",
        "Implementation",
        "Completed",
        "Suspended",
        "Commissioned",
        "Operational",
        "Abandoned",
      ].includes(source.stage),
  );
  const a = {
    research: binding,
    publisher: new URL(j.url).hostname,
    registry: x.registry,
    institution: d.facts.implementer[0],
    category: x.category,
    projectId: x.projectId,
    project: d.facts.project[0],
    stage: source.stage,
    role: "Implements",
    locator:
      "Paragraph " +
      locator.paragraph +
      " · " +
      period +
      " · SHA-256 " +
      j.sourceHash,
    lineage: key("origin", source.rating.owner),
    country: s.country,
    metric: x.metric,
    year: Number(period.slice(0, 4)),
    published: s.published.slice(0, 10),
  };
  const body = JSON.stringify(a),
    hash = digest(body),
    id = key("lead", hash);
  const row = {
    actor: actor.account,
    mission: x.id,
    body,
    digest: hash,
    scope: [a.country, a.metric, a.year].join("/"),
    state: "Pending",
    reviewer: "-",
    found: iso(now),
    url: j.url,
    note: "-",
  };
  decode(row);
  await t.add("leads", id, row);
  await t.patch("fullResearch", x.id, { lead: id });
  await t.add("events", key("lead-proposal", id), {
    actor: actor.account,
    action: "Submitted supported evidence for independent review",
    subject: id,
  });
}
export async function researchView(db, query, actor, now) {
  const admin = actor.permissions.includes("manage");
  const grants = await db.list("publisherRights");
  const agents = await db.list("workers", {}, 20, "seen");
  const live = agents.filter(
    (w) =>
      ["Idle", "Processing"].includes(w.status) &&
      now - Date.parse(w.seen) >= 0 &&
      now - Date.parse(w.seen) < 90000,
  );
  const agent = live.length === 1 ? JSON.parse(live[0].limits) : null;
  const mode =
    agent?.providers.find((p) => p.startsWith("Original "))?.slice(9) || "off";
  const gate = await controls(db);
  const {
    counts: reasons,
    ready,
    covered,
  } = await readiness(db, agent?.scope, now, grants);
  const marker = query.get("chargeAfter");
  requireReview(!marker || /^[a-zA-Z0-9_-]{1,36}$/.test(marker));
  const held = admin
    ? await db.list(
        "charges",
        { state: "Reserved", actor: "news-desk" },
        21,
        "$createdAt",
        marker || undefined,
      )
    : [];
  const receipts = await rows(
    db,
    "providerReceipts",
    held.map((c) => c.$id),
  );
  const selected = await db.count("fullResearch", { batch: "Pilot" });
  const policies = await rows(
    db,
    "rightsPolicies",
    grants.map((g) => policyId(g.host, g.revision)),
  );
  const primary = await db.list("primarySources", {}, 500);
  const decisions = await db.list("articleRights", {}, 30, "checked");
  const heldJobs = await rows(
    db,
    "newsAnalyses",
    held.map((c) => c.$id),
  );
  const heldFull = await rows(
    db,
    "fullResearch",
    held.filter((c) => !heldJobs.has(c.$id)).map((c) => c.$id),
  );
  const matching =
    agents.filter(
      (w) =>
        w.status !== "Stopped" && Math.abs(now - Date.parse(w.seen)) < 90000,
    ).length === 1 && agent?.build === build;
  const [discovery, assessment, history] = await Promise.all([
    discover(db, query.get("sourceAfter"), primary, now),
    plan(
      db,
      agent,
      gate,
      matching,
      mode,
      ready,
      selected,
      now,
      admin || actor.permissions.includes("audit"),
    ),
    db.list("rightsPolicies", {}, 50),
  ]);
  const runs = await supervision(db, agent, now);
  if (runs.Pilot && !admin && !actor.permissions.includes("audit")) {
    delete runs.Pilot.estimate;
    delete runs.benchmark;
  }
  if (runs.Pilot?.state !== "Active")
    assessment.blockers.push("Administrator pilot authorization required");
  const markerArchive = query.get("metadataAfter");
  requireReview(
    !markerArchive ||
      /^(?:[a-f0-9]{36}|(?:Held|Excluded)(?::[a-f0-9]{36})?)$/.test(
        markerArchive,
      ),
  );
  const [open, metadata, evidence, archive, exact] = await Promise.all([
    openLeads(db, primary, now),
    metadataReview(db, grants, policies, now),
    rows(
      db,
      "rightsEvidence",
      history.map((h) => h.$id),
    ),
    archiveView(db, grants, policies, primary, now, markerArchive),
    rows(
      db,
      "publicationScopes",
      history.map((h) => h.$id),
    ),
  ]);
  const reviewNotes = (host, revision) => {
    const entry = evidence.get(policyId(host, revision));
    if (entry?.host !== host || entry.revision !== revision) return;
    const { coverage, attribution, exceptions } = entry;
    return {
      coverage,
      attribution,
      exceptions,
      publications: exact.get(policyId(host, revision))?.urls,
    };
  };
  const pilot = {
    runs,
    archive,
    shortlist: shortlist(ready),
    metadata,
    alternatives: alternatives(primary, discovery, open, now),
    guidance: publisherGuidance(runs, reasons, decisions),
    open,
    discovery,
    assessment,
    history: history.map(
      ({
        host,
        revision,
        state,
        expires,
        authority,
        basis,
        purposes,
        $createdAt,
      }) => ({
        host,
        revision,
        state,
        expires,
        authority,
        basis,
        purposes,
        at: $createdAt,
        review: reviewNotes(host, revision),
      }),
    ),
    agencies: Object.keys(agencies),
    purposes,
    primary: primary.map(({ reviewer, ...s }) => s),
    decisions,
    mode,
    matching,
    workers: live.length,
    paused: gate.paused,
    paid: gate.paid,
    reasons,
    eligible: ready.length,
    covered,
    selected,
    grants: grants.map((g) => ({
      host: g.host,
      rights: rightsSummary(g, policies.get(policyId(g.host, g.revision)), now),
      basis: policies.get(policyId(g.host, g.revision))?.basis,
      uses: policies.get(policyId(g.host, g.revision))?.purposes,
      revision: g.revision,
      state: g.state,
      expires: g.expires,
      authority: g.authority,
    })),
    charges: held.slice(0, 20).map((c) => ({
      id: c.$id,
      at: c.$updatedAt || c.$createdAt,
      reason: (heldJobs.get(c.$id) || heldFull.get(c.$id))?.reason,
      model: c.provider,
      ceiling: c.ceiling,
      receipt:
        receipts.get(c.$id)?.state === "Requeued"
          ? undefined
          : receipts.get(c.$id),
    })),
    more: held.length > 20 ? held[19].$id : null,
  };
  const batch = query.get("batch") === "Backlog" ? "Backlog" : "Pilot";
  const filter = { batch },
    state = query.get("filter");
  if (state && /^[A-Za-z]{1,24}$/.test(state)) filter.state = state;
  const after = query.get("after") || undefined;
  const result = await db.list("fullResearch", filter, 16, "$createdAt", after);
  const page = result.slice(0, 15);
  const comparisons = page.length
    ? await db.list(
        "primaryChecks",
        { job: page.map((j) => j.$id) },
        750,
        "checked",
      )
    : [];
  const stories = await rows(
    db,
    "newsStories",
    page.map((j) => j.story),
  );
  const credits = await rows(
    db,
    "articleCredits",
    page.map((j) => j.$id),
  );
  const cases = await rows(
    db,
    "newsFindings",
    page.map((j) => j.story),
  );
  const leads = await rows(
    db,
    "leads",
    page.map((j) => j.lead).filter((id) => id !== "-"),
  );
  const suggestions = await suggest(db, page, stories, primary, now);
  const counts = {};
  for (const name of [
    "Queued",
    "Fetching",
    "Retry",
    "Running",
    "Draft",
    "Partial",
    "Rejected",
    "Unavailable",
    "Interrupted",
    "Held",
    "Blocked",
    "Duplicate",
  ])
    counts[name] = await db.count("fullResearch", { batch, state: name });
  return {
    counts,
    pilot,
    approved: !!(await db.get("events", key("accept-pilot", "v1"))),
    next: result.length > 15 ? page.at(-1).$id : null,
    items: page.map((j) => ({
      id: j.$id,
      credit:
        credits.get(j.$id)?.sourceHash === j.sourceHash &&
        credits.get(j.$id)?.url === j.url
          ? credits.get(j.$id)
          : undefined,
      suggestions: suggestions.get(j.$id) || [],
      comparisons: comparisons
        .filter((c) => c.job === j.$id)
        .map(({ actor, ...c }) => c),
      title: stories.get(j.story)?.title,
      country: stories.get(j.story)?.country,
      caseId: cases.get(j.story)?.caseId,
      url: j.url,
      acquired: j.acquired,
      sourceHash: j.sourceHash,
      state: j.state,
      reason: j.reason,
      attempts: j.attempts,
      lead: leads.get(j.lead)?.state,
      body: j.body === "-" ? null : JSON.parse(j.body),
    })),
  };
}
