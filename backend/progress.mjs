import {
  mapping,
  currentMapping,
  contextFor,
  definition,
} from "./indicator-links.mjs";
import { framework } from "../research/framework.mjs";
import { Failure } from "./administration.mjs";
import {
  evidenceView,
  portfolioEvidence,
  reference,
  store,
} from "./corroboration.mjs";
import { normal, rows } from "./news-projects.mjs";
import { key } from "./spending.mjs";

const metricId = (caseId, period, field) =>
  key("impact-v1", caseId, period, field);
const kind = (year) => "Impact-" + year;
const round = (n) => Math.round(n * 10) / 10;
const delivered = [
  "Implementation",
  "Commissioned",
  "Operational",
  "Completed",
];
const numeric = (n) => Number.isFinite(n) && n >= 0 && n <= 1e12;
const unique = (a) => [...new Set(a)];
const value = (c) => c?.variants[c.selected]?.values;
function requireValid(
  ok,
  message = "Check the benchmark, evidence revision and review note.",
) {
  if (!ok) throw new Failure(422, message);
}
// Accept only unqualified values. Never infer the decimal separator or
// currency, translate a unit, or add counts taken from different articles.
const counts = new Set(
  "people persons families households students patients schools clinics hospitals homes jobs wells children women men beneficiaries panels familles personnes ménages élèves écoles panneaux famílias pessoas escolas hogares personas familias kaya watu أسر أشخاص".split(
    " ",
  ),
);
const peopleUnits = new Set(
  "people persons families households students patients children women men beneficiaries familles personnes ménages élèves famílias pessoas hogares personas familias kaya watu أسر أشخاص".split(
    " ",
  ),
);
const units = new Set([
  "MW",
  "kW",
  "GW",
  "MWp",
  "kWh",
  "MWh",
  "GWh",
  "km",
  "m",
  "ha",
  "m²",
  "m³",
  "tonnes",
  "%",
]);
export function measure(field, values) {
  if (values?.length !== 1) return null;
  const m = /^(0|[1-9]\d{0,12})(\.\d{1,2})? ([^\s]+)$/u.exec(
    values[0].replace(/(\d)%$/, "$1 %"),
  );
  if (!m) return null;
  const unit = m[3],
    actual = Number(m[1] + (m[2] || ""));
  if (!numeric(actual) || (unit === "%" && actual > 100)) return null;
  if (
    (field === "beneficiaries" ? peopleUnits : counts).has(
      unit.toLowerCase(),
    ) &&
    !m[2]
  )
    return { actual, unit, count: true };
  if (field === "output" && units.has(unit))
    return { actual, unit, count: false };
  return null;
}
const trusted = (c, p) =>
  c?.score != null &&
  c.score >= p.thresholds[2] &&
  c.components.context === 100;
function candidates(v) {
  const out = [];
  for (const claim of v.claims) {
    const { field, period } = claim;
    if (!["beneficiaries", "output"].includes(field) || period === "Unassigned")
      continue;
    const find = (name) =>
      v.claims.find((c) => c.field === name && c.period === period);
    const stage = find("stage"),
      org = find("implementer"),
      location = find("location");
    const reading = measure(field, value(claim));
    const supporters = v.reports.filter((r) =>
      claim.representatives.includes(r.id),
    );
    const goals = framework.goals.filter(
      (g) =>
        supporters.filter((r) => r.goals.includes(g.id)).length >=
        v.policy.minimum,
    );
    const implementer =
      trusted(org, v.policy) && value(org)?.length === 1 ? value(org)[0] : null;
    const status = value(stage)?.[0];
    const duplicate =
      field === "output" &&
      reading &&
      value(find("beneficiaries"))?.includes(value(claim)[0]);
    function reason() {
      if (claim.withheld) return claim.withheld;
      if (duplicate) return "Already reported as beneficiaries";
      if (!trusted(claim, v.policy))
        return "High confidence and place and time checks required";
      if (!claim.components.documentation) return "Primary document required";
      if (!reading) return "Use one supported, unambiguous quantity";
      if (!trusted(stage, v.policy) || !delivered.includes(status))
        return "Corroborated delivery stage required";
      if (location?.conflicting && location.score === null)
        return "Resolve conflicting locations";
      if (!goals.length) return "No independently supported Agenda 2063 goal";
      if (v.country === "GLOBAL") return "Member state attribution required";
      if (!supporters.every((r) => r.facts.project?.length === 1))
        return "Named project required";
      return null;
    }
    const blocked = reason();
    const revision = key(
      "verified-v1",
      framework.version,
      v.policy.version,
      ...[claim, stage, org, location].map((c) => [
        c?.id,
        c?.decision?.version,
        c?.score,
        c?.representatives,
      ]),
      goals.map((g) => g.id),
    );
    out.push({
      id: metricId(v.caseId, period, field),
      caseId: v.caseId,
      country: v.country,
      period,
      field,
      revision,
      blocked,
      reading,
      goals,
      implementer,
      stage: status,
      confidence: claim.score,
      claim: claim.id,
      sources: supporters.map((r) => r.id),
    });
  }
  return out;
}
const goalFor = (c, b) => c.goals.find((g) => g.id === b.goal);
function score(c, b) {
  if (
    c.blocked ||
    !b ||
    (b.correction?.original ?? b.reading?.actual) !== c.reading.actual ||
    b.reading?.unit !== c.reading.unit ||
    (b.link && !currentMapping(b.link, b.goal)) ||
    b.withdrawn ||
    b.revision !== c.revision ||
    !goalFor(c, b)
  )
    return null;
  return round(
    Math.max(
      0,
      Math.min(
        100,
        (100 * (b.reading.actual - b.baseline)) / (b.target - b.baseline),
      ),
    ),
  );
}
export async function developmentView(db, id, actor) {
  const v = await evidenceView(db, id, actor);
  const measures = candidates(v);
  const saved = await rows(
    db,
    "newsChecks",
    measures.map((c) => c.id),
  );
  const choices = await rows(
    db,
    "publicSelections",
    measures.map((c) => c.id),
  );
  v.indicators = measures.map((c) => {
    const row = saved.get(c.id);
    const benchmark = row
      ? { ...JSON.parse(row.body), version: row.version }
      : null;
    const choice = choices.get(c.id);
    return {
      ...c,
      benchmark,
      score: score(c, benchmark),
      publication: {
        state: choice?.state ?? "Private",
        version: choice?.version ?? 0,
        independent: actor.account !== row?.actor,
      },
    };
  });
  return v;
}
export async function verifyImpact(db, actor, x, now, correction = null) {
  if (!actor.permissions.includes("review"))
    throw new Failure(403, "Reviewer access required.");
  requireValid(
    typeof x.note === "string" &&
      x.note.trim().length >= 12 &&
      x.note.length <= 400,
  );
  const v = await evidenceView(db, x.caseId, actor);
  const c = candidates(v).find((c) => c.id === x.id);
  requireValid(c && c.revision === x.revision);
  const label = kind(c.period.slice(0, 4));
  const base = {
    caseId: v.caseId,
    country: v.country,
    period: c.period,
    field: c.field,
    revision: c.revision,
  };
  if (x.withdraw === true) {
    requireValid(x.version > 0);
    return store(db, actor, x, c.id, label, { ...base, withdrawn: true }, now);
  }
  requireValid(!c.blocked && x.confirmed === true && goalFor(c, x));
  const link = mapping(x.series);
  requireValid(
    x.series === undefined ||
      x.series === "" ||
      (link &&
        link.goal === x.goal &&
        x.linkConfirmed === true &&
        typeof x.contribution === "string" &&
        x.contribution.trim().length >= 12 &&
        x.contribution.length <= 300),
    "A series must match the independently supported goal and have a reviewed project contribution.",
  );
  const { baseline, target } = x;
  requireValid(
    numeric(baseline) &&
      numeric(target) &&
      baseline !== target &&
      (!c.reading.count || [baseline, target].every(Number.isInteger)) &&
      (c.reading.unit !== "%" || Math.max(baseline, target) <= 100) &&
      (c.field !== "beneficiaries" || target > baseline),
  );
  let institution = null;
  if (x.registry) {
    requireValid(
      c.implementer &&
        typeof x.registry === "string" &&
        x.registry.length <= 120,
    );
    const id = key("institution", v.country, x.registry.trim());
    const org = await db.get("institutions", id);
    requireValid(
      org?.state === "Indexed" &&
        org.country === v.country &&
        org.registry === x.registry.trim() &&
        normal(org.name) === normal(c.implementer),
      "Registry must match the corroborated indexed implementer in this country.",
    );
    institution = { id, name: org.name, registry: org.registry };
  }
  await store(
    db,
    actor,
    x,
    c.id,
    label,
    {
      ...base,
      baseline,
      target,
      goal: x.goal,
      ...(link
        ? {
            link,
            contribution: x.contribution.trim(),
            national: await contextFor(
              db,
              link.code,
              v.country,
              Number(c.period.slice(0, 4)),
            ),
          }
        : {}),
      reference: reference(x.reference),
      institution,
      reading: correction?.reading ?? c.reading,
      ...(correction
        ? {
            correction: {
              original: c.reading.actual,
              primary: correction.primary,
              secondary: correction.secondary,
              request: correction.request,
            },
          }
        : {}),
      claim: c.claim,
      framework: framework.version,
      policy: v.policy.version,
    },
    now,
  );
}
function group(items, by) {
  const groups = new Map();
  for (const item of items) {
    const k = by(item);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(item);
  }
  return [...groups.values()];
}
const mean = (items) =>
  round(items.reduce((s, r) => s + r.score, 0) / items.length);
export function aggregate(rows) {
  const projects = group(rows, (r) => r.caseId).map((metrics) => ({
    score: mean(metrics),
  }));
  return {
    period: rows[0].period,
    score: mean(projects),
    projects: projects.length,
    indicators: rows.length,
  };
}
export function summarizeProgress(items) {
  const projects = [],
    institutions = [],
    goals = [],
    aspirations = [];
  for (const rows of group(items, (r) =>
    JSON.stringify([r.period, r.caseId]),
  )) {
    const { caseId, title, country, period } = rows[0];
    projects.push({
      caseId,
      title,
      country,
      period,
      score: mean(rows),
      metrics: rows,
    });
  }
  for (const [list, pick] of [
    [institutions, (r) => r.institution?.id],
    [goals, (r) => r.goal.id],
    [aspirations, (r) => r.goal.aspiration],
  ]) {
    for (const rows of group(items.filter(pick), (r) =>
      JSON.stringify([r.period, pick(r)]),
    )) {
      const id = pick(rows[0]);
      const title =
        list === institutions
          ? rows[0].institution.name +
            " · " +
            rows[0].country +
            " · " +
            rows[0].institution.registry
          : list === goals
            ? "Goal " + id + " · " + rows[0].goal.title
            : "Aspiration " + id + " · " + framework.themes[id - 1].title;
      list.push({ id, title, ...aggregate(rows) });
    }
  }
  return { projects, institutions, goals, aspirations };
}
export async function progressView(
  db,
  actor,
  year,
  country,
  continental = false,
  series = "",
) {
  requireValid(
    typeof year === "string" && /^(19|20)\d{2}$/.test(year),
    "Select a reporting year.",
  );
  requireValid(!series || definition(series), "Unknown registry indicator.");
  const records = await db.list("newsChecks", { kind: kind(year) }, 2001);
  requireValid(
    records.length <= 2000,
    "Annual review capacity exceeded. No partial results shown.",
  );
  const selected = records
    .map((r) => ({ ...JSON.parse(r.body), id: r.$id, version: r.version }))
    .filter(
      (b) =>
        !b.withdrawn &&
        (!series || b.link?.code === series) &&
        (!country ||
          (continental ? country.has(b.country) : b.country === country)),
    );
  const ids = unique(selected.map((b) => b.caseId));
  requireValid(
    ids.length <= (continental ? 500 : 100),
    continental
      ? "More than 500 projects. Choose a smaller region."
      : "Select a country to limit the comparison to 100 projects.",
  );
  const items = await verifiedItems(db, actor, selected, continental === true);
  if (continental)
    return {
      framework: framework.version,
      year,
      items,
      withheld: selected.length - items.length,
      checked: new Date().toISOString(),
    };
  items.sort(
    (a, b) =>
      b.period.localeCompare(a.period) || a.title.localeCompare(b.title),
  );
  return {
    framework: framework.version,
    withheld: selected.length - items.length,
    ...summarizeProgress(items),
  };
}

export async function verifiedItems(db, actor, selected, continental = false) {
  const ids = unique(selected.map((b) => b.caseId));
  const views = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    for (const v of await portfolioEvidence(db, ids.slice(i, i + 50), actor))
      views.set(v.caseId, { v, measures: candidates(v) });
  }
  const orgs = await rows(
    db,
    "institutions",
    selected.flatMap((b) => (b.institution ? [b.institution.id] : [])),
  );
  const items = [];
  for (const b of selected) {
    const project = views.get(b.caseId);
    const c = project?.measures.find((m) => m.id === b.id);
    if (!c) continue;
    const points = score(c, b);
    if (points === null) continue;
    const org = orgs.get(b.institution?.id);
    const institution =
      org?.state === "Indexed" &&
      org.name === b.institution.name &&
      org.registry === b.institution.registry &&
      org.country === b.country
        ? b.institution
        : null;
    if (continental === true) {
      items.push({
        caseId: b.caseId,
        country: b.country,
        period: b.period,
        goal: b.goal,
        ...(b.link ? { series: b.link.code } : {}),
        institution,
        score: points,
      });
      continue;
    }
    items.push({
      ...b,
      institution,
      score: points,
      title: project.v.title,
      goal: goalFor(c, b),
      confidence: c.confidence,
      sources: project.v.reports
        .filter((r) => c.sources.includes(r.id))
        .map((r) => ({ title: r.title, url: r.url })),
    });
  }
  return items;
}
