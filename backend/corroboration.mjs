import { event, Failure } from "./administration.mjs";
import { currentAnalysis, projectView, rows } from "./news-projects.mjs";
import { key, iso } from "./spending.mjs";
import { cleanUrl } from "./feeds.mjs";

const defaults = {
  weights: {
    credibility: 20,
    independence: 25,
    documentation: 25,
    agreement: 15,
    context: 10,
    transparency: 5,
  },
  thresholds: [40, 60, 75, 90],
  minimum: 2,
};
const labels = ["Insufficient", "Limited", "Moderate", "High", "Very high"];
const criteria = [
  "identity",
  "editorial",
  "corrections",
  "trackRecord",
  "place",
  "time",
  "disclosure",
];
const fields = [
  "stage",
  "beneficiaries",
  "investment",
  "output",
  "implementer",
  "funder",
  "location",
];
const policyKey = "news-confidence";
const valid = (v) => typeof v === "string" && /^[a-f0-9]{36}$/.test(v);
function check(ok) {
  if (!ok)
    throw new Failure(
      422,
      "Check the evidence, review note and current revision. Refresh if the case changed.",
    );
}
const unique = (a) => [...new Set(a)];
const canonical = (s) => s.normalize("NFC").trim().replace(/\s+/gu, " ");
const words = (s) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\p{N}+/gu, "#")
    .match(/[\p{L}\p{M}#]+/gu) || [];
const domain = (url) => new URL(url).hostname.replace(/^www\./, "");
const assessmentId = (r) => key("source-check", r.id, r.digest, r.revision);
const read = (row) =>
  row
    ? { ...JSON.parse(row.body), version: row.version, recorded: row.recorded }
    : null;
function fingerprint(s) {
  const tokens = words(s);
  return new Set(
    tokens.slice(3).map((_, i) => tokens.slice(i, i + 4).join(" ")),
  );
}
function copied(a, b) {
  const min = Math.min(a.size, b.size);
  if (min < 10) return false;
  let n = 0;
  for (const t of a) if (b.has(t)) n++;
  return n / min >= 0.75;
}
// Connected components prevent a chain of reprints from casting several votes.
export function lineages(reports) {
  const parents = reports.map((_, i) => i);
  function root(i) {
    while (parents[i] !== i) i = parents[i];
    return i;
  }
  const features = reports.map((r) => {
    const a = r.rating;
    const signals = [
      ["Publisher", domain(r.publisherUrl)],
      ["Article host", domain(r.url)],
    ];
    if (a) {
      signals.push(
        [
          "Owner",
          a.owner
            .normalize("NFKC")
            .toLowerCase()
            .replace(/[^\p{L}\p{M}\p{N}]+/gu, ""),
        ],
        ["Common origin", a.origin],
      );
    }
    return { signals, body: fingerprint(r.summary), reasons: new Set() };
  });
  for (const [i, r] of reports.entries()) {
    for (let j = 0; j < i; j++) {
      const other = reports[j],
        left = features[i],
        right = features[j];
      const reasons = left.signals
        .filter(
          ([k, v]) =>
            v && right.signals.some(([k2, v2]) => k === k2 && v === v2),
        )
        .map(([k]) => k);
      if (
        r.duplicateOf === other.id ||
        other.duplicateOf === r.id ||
        copied(left.body, right.body) ||
        (r.summary !== "-" &&
          r.summary.length >= 45 &&
          r.summary === other.summary)
      )
        reasons.push("Repeated text");
      if (!reasons.length) continue;
      parents[root(i)] = root(j);
      for (const reason of reasons) {
        left.reasons.add(reason);
        right.reasons.add(reason);
      }
    }
  }
  const ids = unique(parents.map((_, i) => root(i)));
  return reports.map((r, i) => ({
    ...r,
    group: ids.indexOf(root(i)) + 1,
    signals: [...features[i].reasons],
  }));
}
function validatePolicy(x) {
  const w = x.weights,
    t = x.thresholds;
  check(
    w &&
      Object.keys(w).length === 6 &&
      Object.keys(defaults.weights).every(
        (k) => Number.isInteger(w[k]) && w[k] >= 1,
      ) &&
      Object.values(w).reduce((a, b) => a + b, 0) === 100,
  );
  check(
    Array.isArray(t) &&
      t.length === 4 &&
      t.every((v, i) => Number.isInteger(v) && v > (t[i - 1] ?? 0) && v <= 100),
  );
  check(Number.isInteger(x.minimum) && x.minimum >= 2 && x.minimum <= 10);
  return { weights: w, thresholds: t, minimum: x.minimum };
}
function credibility(r) {
  return criteria.slice(0, 4).filter((k) => r.checks.includes(k)).length * 25;
}
// Exact counts only. Preserve quoted evidence and separate periods, units and publisher groups.
const synonyms = new Map(
  [
    ["households", "ménages", "kaya"],
    ["families", "familles", "famílias", "familias", "أسر", "أسرة"],
    ["people", "personnes", "pessoas", "personas", "watu", "أشخاص"],
    ["students", "élèves", "estudantes", "wanafunzi", "طلاب"],
    ["schools", "écoles", "escolas", "shule", "مدارس"],
    ["panels", "panneaux", "painéis", "ألواح"],
  ].flatMap((words) => words.map((word) => [word, words[0]])),
);
export function countKey(field, value) {
  if (!["output", "beneficiaries"].includes(field)) return value;
  const m = /^(0|[1-9]\d{0,11}) ([\p{L}\p{M}]+)$/u.exec(
    value.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) % 16)),
  );
  const unit = m && synonyms.get(m[2].toLowerCase());
  return unit ? m[1] + " " + unit : value;
}
function claimsFor(reports, caseId) {
  const claims = new Map();
  for (const r of reports) {
    const period = r.rating?.period || "Unassigned";
    for (const field of fields) {
      const values =
        field === "stage"
          ? r.stage === "Unknown"
            ? []
            : [r.stage]
          : r.facts[field] || [];
      if (!values.length) continue;
      const name = field + " " + period;
      if (!claims.has(name)) claims.set(name, { field, period, accounts: [] });
      claims.get(name).accounts.push({
        report: r,
        values: unique(values.map(canonical)).sort(),
      });
    }
  }
  return [...claims.values()].map((c) => {
    // Keep prior single-language bindings intact. Only fold equivalent variants across reports.
    const forms = new Map();
    for (const a of c.accounts)
      if (a.values.length === 1) {
        const raw = a.values[0],
          key = countKey(c.field, raw);
        if (!forms.has(key)) forms.set(key, new Set());
        forms.get(key).add(raw);
      }
    for (const a of c.accounts)
      if (a.values.length === 1) {
        const key = countKey(c.field, a.values[0]);
        if (forms.get(key).size > 1) a.values = [key];
      }
    c.pending = claims.has(c.field + " Unassigned");
    const refs = c.accounts
      .map(({ report: r, values }) => [
        r.id,
        r.digest,
        r.revision,
        r.rating?.version || 0,
        values,
      ])
      .sort(([a], [b]) => a.localeCompare(b));
    c.id = key("discrepancy", caseId, c.field, c.period, JSON.stringify(refs));
    c.variants = unique(c.accounts.map((a) => JSON.stringify(a.values)))
      .sort()
      .map((k) => JSON.parse(k));
    return c;
  });
}
function assess(claim, policy, decision) {
  const { field, accounts, variants } = claim;
  const conflicting = variants.length > 1;
  const selected = !conflicting
    ? 0
    : decision?.status === "Resolved"
      ? decision.choice
      : null;
  const supporters = accounts.filter(
    (a) =>
      selected !== null &&
      JSON.stringify(a.values) === JSON.stringify(variants[selected]),
  );
  const eligible = (r) =>
    r.rating?.checks.includes("identity") &&
    ["Primary", "Original"].includes(r.rating.kind);
  const groups = unique(
    supporters.filter((a) => eligible(a.report)).map((a) => a.report.group),
  );
  // Multiple accounts from one family cannot multiply its credibility or evidence.
  const votes = groups.map(
    (g) =>
      supporters
        .map((a) => a.report)
        .filter((r) => r.group === g && eligible(r))
        .sort((a, b) => a.rating.score - b.rating.score)[0],
  );
  const n = votes.length;
  const average = (fn) =>
    n ? Math.round(votes.reduce((sum, r) => sum + fn(r.rating), 0) / n) : 0;
  const components = {
    credibility: average((a) => a.score),
    independence: Math.min(
      100,
      Math.round((100 * n) / Math.max(3, policy.minimum)),
    ),
    documentation: votes.some((r) => r.rating.documented.includes(field))
      ? 100
      : 0,
    agreement: Math.round(
      (100 * n) / unique(accounts.map((a) => a.report.group)).length,
    ),
    context: average(
      (a) =>
        50 * Number(a.checks.includes("time")) +
        50 * Number(a.checks.includes("place")),
    ),
    transparency: average((a) => 100 * Number(a.checks.includes("disclosure"))),
  };
  const withheld = claim.pending
    ? "Assign remaining reporting periods"
    : selected === null
      ? "Resolve conflicting accounts"
      : n < policy.minimum
        ? "Insufficient independent support"
        : null;
  const score = withheld
    ? null
    : Math.round(
        Object.entries(components).reduce(
          (sum, [k, v]) => sum + v * policy.weights[k],
          0,
        ) / 100,
      );
  return {
    id: claim.id,
    field,
    period: claim.period,
    conflicting,
    decision,
    selected,
    groups,
    representatives: votes.map((r) => r.id),
    components,
    score,
    withheld,
    followUp:
      conflicting && decision?.status !== "Resolved"
        ? "Compare conflicting reports and document the decision before relying on this account."
        : claim.pending
          ? "Assign each report to its documented period. Keep unknown periods open."
          : n < policy.minimum
            ? "Check source ownership and find " +
              (policy.minimum - n) +
              " more independent group(s) with original reporting or primary records."
            : components.context !== 100
              ? "Check the place and reporting time of each supporting source."
              : score < policy.thresholds[2]
                ? "Seek stronger evidence, including primary documents, before using this claim."
                : "Check delivery and benchmark evidence separately before publication review.",
    band:
      score === null
        ? "Withheld"
        : labels[policy.thresholds.filter((t) => score >= t).length],
    variants: variants.map((values) => ({
      values,
      ids: accounts
        .filter((a) => JSON.stringify(a.values) === JSON.stringify(values))
        .map((a) => a.report.id),
    })),
  };
}
async function load(db, caseId) {
  check(valid(caseId));
  const page = await projectView(
    db,
    new URLSearchParams({ case: caseId }),
    null,
    null,
    true,
  );
  if (page.next)
    throw new Failure(
      422,
      "Over 100 indexed reports. Confidence withheld until the project scope is reviewed.",
    );
  const p = page.projects[0];
  if (!p) throw new Failure(404, "No active reports for this project.");
  return prepare(p, await rows(db, "newsChecks", p.reports.map(assessmentId)));
}
function prepare(p, ratings) {
  const caseId = p.id;
  const reports = lineages(
    p.reports.map((r) => {
      const rating = read(ratings.get(assessmentId(r)));
      return {
        id: r.id,
        title: r.title,
        revision: r.revision,
        digest: r.digest,
        feed: r.feed,
        published: r.published,
        summary: r.summary,
        country: r.country,
        project: r.project,
        periodEvidence: r.periodEvidence,
        sourceHash: r.sourceHash,
        url: r.url,
        publisherUrl: r.publisherUrl,
        duplicateOf: r.duplicateOf,
        stage: r.stage,
        stageQuote: r.stageQuote,
        goals: r.goals,
        facts: r.facts,
        rating,
      };
    }),
  );
  return {
    caseId,
    country: p.country,
    title: p.title,
    reports,
    ratings,
    claims: claimsFor(reports, caseId),
  };
}
// Recompute from live reports and ratings. This transient count is never a release authorization.
export async function corroborationTick(db, sweep, now) {
  if (now < sweep.next) return;
  sweep.next = now + 60000;
  let page;
  try {
    page = await db.list("newsFindings", {}, 15, "$createdAt", sweep.after);
  } catch (e) {
    if (e.code === 404 && sweep.after) {
      sweep.after = undefined;
      return;
    }
    throw e;
  }
  const ids = unique(page.map((r) => r.caseId));
  const views = ids.length
    ? await portfolioEvidence(db, ids, { permissions: [] })
    : [];
  const summary = {
    checked: iso(now),
    cases: views.length,
    supported: 0,
    conflicts: 0,
    withheld: 0,
    gaps: { period: 0, independence: 0, context: 0, confidence: 0 },
  };
  for (const v of views)
    for (const c of v.claims) {
      if (c.conflicting && c.decision?.status !== "Resolved")
        summary.conflicts++;
      else if (
        c.score !== null &&
        c.score >= v.policy.thresholds[2] &&
        c.components.context === 100
      )
        summary.supported++;
      else {
        summary.withheld++;
        const gap =
          c.withheld === "Assign remaining reporting periods"
            ? "period"
            : c.score === null
              ? "independence"
              : c.components.context !== 100
                ? "context"
                : "confidence";
        summary.gaps[gap]++;
      }
    }
  sweep.summary = summary;
  sweep.after = page.length === 15 ? page.at(-1).$id : undefined;
}
export async function evidenceView(db, caseId, actor) {
  const data = await load(db, caseId);
  const { claims } = data;
  const checks = await rows(db, "newsChecks", [
    policyKey,
    ...claims.filter((c) => c.variants.length > 1).map((c) => c.id),
  ]);
  return assemble(data, checks, actor);
}
export async function portfolioEvidence(db, ids, actor) {
  const page = await projectView(
    db,
    new URLSearchParams(),
    null,
    null,
    true,
    ids,
  );
  if (page.next && ids.length > 1) {
    const half = Math.ceil(ids.length / 2);
    return [
      ...(await portfolioEvidence(db, ids.slice(0, half), actor)),
      ...(await portfolioEvidence(db, ids.slice(half), actor)),
    ];
  }
  if (page.next)
    throw new Failure(
      422,
      "More than 1,000 indexed reports in this selection. Narrow the country filter.",
    );
  const projects = page.projects;
  const ratings = await rows(
    db,
    "newsChecks",
    projects.flatMap((p) => p.reports.map(assessmentId)),
  );
  const data = projects.map((p) => prepare(p, ratings));
  const checks = await rows(db, "newsChecks", [
    policyKey,
    ...data.flatMap((p) =>
      p.claims.filter((c) => c.variants.length > 1).map((c) => c.id),
    ),
  ]);
  return data.map((p) => assemble(p, checks, actor));
}
function assemble(
  { caseId, country, title, reports, ratings, claims },
  checks,
  actor,
) {
  const policy = read(checks.get(policyKey)) || { ...defaults, version: 0 };
  return {
    caseId,
    country,
    title,
    policy,
    reports,
    claims: claims.map((c) => ({
      ...assess(c, policy, read(checks.get(c.id))),
      canResolve:
        actor.permissions.includes("review") &&
        c.period !== "Unassigned" &&
        c.accounts.every(
          (a) => ratings.get(assessmentId(a.report))?.actor !== actor.account,
        ),
    })),
  };
}
export function reference(url) {
  const href = cleanUrl(url);
  check(href);
  const u = new URL(href);
  u.searchParams.sort();
  return u.href;
}
export async function store(t, actor, x, id, kind, data, now) {
  const previous = await t.get("newsChecks", id);
  check((previous?.version ?? 0) === x.version);
  const version = x.version + 1;
  const body = JSON.stringify({ ...data, note: x.note.trim() });
  check(body.length <= 4800);
  const row = { kind, version, actor: actor.account, recorded: iso(now), body };
  const history = key("news-check", id, version);
  await t.add("newsCheckLog", history, { subject: id, ...row });
  if (previous) await t.patch("newsChecks", id, row);
  else await t.add("newsChecks", id, row);
  await event(t, actor.account, "News " + kind + " v" + version, history);
}
export async function evidenceAction(t, actor, x, now) {
  if (
    !actor.permissions.includes(x.action === "newsPolicy" ? "manage" : "review")
  )
    throw new Failure(403, "Evidence review permission required.");
  check(
    typeof x.note === "string" &&
      x.note.trim().length >= 12 &&
      x.note.length <= 400,
  );
  if (x.action === "newsPolicy")
    return store(t, actor, x, policyKey, "Policy", validatePolicy(x), now);
  if (x.action === "newsRate") {
    check(valid(x.id) && valid(x.caseId));
    const f = await t.get("newsFindings", x.id),
      s = await t.get("newsStories", x.id);
    check(
      f &&
        s &&
        f.digest === x.digest &&
        s.digest === x.digest &&
        f.caseId === x.caseId &&
        f.revision === x.revision &&
        (await t.get("newsSources", s.source))?.state === "Active",
    );
    check(["Original", "Primary", "Syndicated", "Unknown"].includes(x.kind));
    check(
      typeof x.owner === "string" &&
        x.owner.length <= 120 &&
        words(x.owner).join("").length >= 2,
    );
    check(
      typeof x.period === "string" &&
        /^(19|20)\d{2}(-Q[1-4]|-(0[1-9]|1[0-2]))?$/.test(x.period),
    );
    check(
      Array.isArray(x.checks) &&
        x.checks.every((v) => criteria.includes(v)) &&
        Array.isArray(x.documented) &&
        x.documented.every((v) => fields.includes(v)),
    );
    const job = await currentAnalysis(t, s);
    check(job?.body);
    const draft = JSON.parse(job.body);
    check(
      x.checks.length <= criteria.length &&
        x.documented.length <= fields.length &&
        x.documented.every((k) =>
          k === "stage" ? draft.stage !== "Unknown" : draft.facts[k]?.length,
        ),
    );
    if (draft.original) {
      const period = draft.periodEvidence;
      if (period.status === "Explicit") check(x.period === period.value);
      else
        check(
          x.documented.length > 0 &&
            x.document &&
            x.checks.includes("time") &&
            x.note.includes(x.period),
        );
    }
    const data = {
      kind: x.kind,
      owner: x.owner.trim(),
      origin: reference(x.origin),
      period: x.period,
      checks: unique(x.checks),
      documented: unique(x.documented),
      document: x.documented.length ? reference(x.document) : null,
    };
    return store(
      t,
      actor,
      x,
      assessmentId(x),
      "Appraisal",
      {
        ...data,
        story: x.id,
        caseId: x.caseId,
        digest: x.digest,
        revision: f.revision,
        score: credibility(data),
      },
      now,
    );
  }
  check(
    x.action === "newsInvestigate" &&
      valid(x.id) &&
      ["Investigating", "Disputed", "Resolved"].includes(x.status),
  );
  const { claims, ratings } = await load(t, x.caseId);
  const claim = claims.find((c) => c.id === x.id);
  check(claim && claim.variants.length > 1);
  const resolved = x.status === "Resolved";
  if (resolved) {
    check(
      claim.period !== "Unassigned" &&
        Number.isInteger(x.choice) &&
        claim.variants[x.choice],
    );
    if (
      claim.accounts.some(
        (a) => ratings.get(assessmentId(a.report))?.actor === actor.account,
      )
    )
      throw new Failure(403, "Another reviewer must resolve this conflict.");
  }
  return store(
    t,
    actor,
    x,
    x.id,
    "Investigation",
    {
      caseId: x.caseId,
      field: claim.field,
      period: claim.period,
      status: x.status,
      choice: resolved ? x.choice : null,
      values: resolved ? claim.variants[x.choice] : null,
      reference: resolved ? reference(x.reference) : null,
    },
    now,
  );
}
