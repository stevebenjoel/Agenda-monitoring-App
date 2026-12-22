import { key, iso } from "./spending.mjs";
import { Failure } from "./administration.mjs";
import { cleanUrl } from "./feeds.mjs";
import { members } from "../data/members.mjs";
import { indicators } from "./studies.mjs";
import { registry } from "./registry.mjs";
import { allowed } from "./preflight-news.mjs";
import { fullId, storyDigest } from "./news-projects.mjs";

// Only existing registry connectors fetch remotely. Additional primary records are reviewed transcriptions.
export const agencies = {
  WDI: "worldbank.org",
  UN: "un.org",
  AfDB: "afdb.org",
  AU: "au.int",
  UNDP: "undp.org",
  UNICEF: "unicef.org",
  FAO: "fao.org",
  UNESCO: "unesco.org",
  WHO: "who.int",
  ILO: "ilo.org",
  IRENA: "irena.org",
  National: "",
};
const contains = (h, root) => h === root || h.endsWith("." + root);
const decimal = (v) =>
  typeof v === "string" &&
  /^-?(?:0|[1-9]\d{0,13})(?:\.\d{1,12})?$/.test(v) &&
  String(Number(v)) === v;
function ensure(ok, msg) {
  if (!ok) throw new Failure(422, msg);
}
const publicUrl = (u) =>
  !!u && cleanUrl(u) === u && u.length <= 512 && !new URL(u).search;
const valid = (s, now) =>
  s?.state === "Reviewed" && Date.parse(s.expires) > now;
const connector = (s) => ["UN", "WDI"].includes(s.agency);
export async function primaryCommand(t, actor, x, now) {
  if (
    !actor.permissions.includes(
      x.action === "newsCompare" ? "research" : "manage",
    ) ||
    x.consent !== true
  )
    throw new Failure(403, "Role and confirmation required.");
  if (x.action === "newsCompare") return compare(t, actor, x, now);
  let id, data;
  if (x.action === "newsRetire") {
    ensure(
      typeof x.id === "string" && /^[a-f0-9]{36}$/.test(x.id),
      "Invalid source",
    );
    id = x.id;
    const old = await t.get("primarySources", id);
    ensure(
      old?.revision === x.revision && old.state === "Reviewed",
      "Reload source.",
    );
    data = {
      state: "Retired",
      revision: old.revision + 1,
      reviewer: actor.account,
    };
    await t.patch("primarySources", id, data);
  } else {
    const metric = indicators.get(x.metric);
    ensure(
      Object.hasOwn(agencies, x.agency) &&
        metric &&
        publicUrl(x.url) &&
        publicUrl(x.authority),
      "Check agency, indicator and public HTTPS evidence URLs without queries.",
    );
    const root = agencies[x.agency],
      host = new URL(x.url).hostname,
      year = Number(x.year);
    ensure(
      (root ? contains(host, root) : host === new URL(x.authority).hostname) &&
        members.some((m) => m.code === x.country) &&
        Number.isInteger(year) &&
        year >= 2000 &&
        year <= new Date(now).getUTCFullYear(),
      "Check official domain, AU country and reporting year.",
    );
    ensure(
      typeof x.name === "string" &&
        x.name.trim().length >= 4 &&
        x.name.length <= 140 &&
        typeof x.unit === "string" &&
        x.unit.trim() === x.unit &&
        x.unit.length > 0 &&
        x.unit.length <= 64 &&
        /^\d{4}-\d\d-\d\d$/.test(x.expires) &&
        Date.parse(x.expires) > now &&
        iso(Date.parse(x.expires)).startsWith(x.expires),
      "Check dataset title, exact unit and future expiry.",
    );
    ensure(
      connector(x) ? metric.provider === x.agency : decimal(x.amount),
      "Choose the matching series provider or supply a canonical decimal observation.",
    );
    id = key("official", x.agency, x.metric, x.country, year, x.url);
    const old = await t.get("primarySources", id);
    ensure(
      !old || old.state === "Retired",
      "Retire the existing observation before replacing it.",
    );
    data = {
      agency: x.agency,
      name: x.name.trim(),
      authority: x.authority,
      url: x.url,
      metric: x.metric,
      unit: x.unit,
      country: x.country,
      year,
      amount: connector(x) ? "-" : x.amount,
      revision: (old?.revision || 0) + 1,
      reviewer: actor.account,
      expires: iso(Date.parse(x.expires)),
      state: "Reviewed",
    };
    await t[old ? "patch" : "add"]("primarySources", id, data);
  }
  await t.add("events", key("primary", id, data.revision), {
    actor: actor.account,
    subject: id,
    action: data.state + " official observation v" + data.revision,
  });
}
export async function observation(t, s) {
  if (!connector(s))
    return { snapshot: key(s.url, s.revision, s.amount), observed: s.amount };
  const d = await registry(t, s.metric);
  const value = d?.values?.[s.country]?.[s.year];
  if (
    d?.origin !== "Worker" ||
    d.state !== "Current" ||
    !Number.isFinite(value) ||
    (d.unit && d.unit !== s.unit)
  )
    return null;
  return { snapshot: d.revision, observed: String(value) };
}
export function quoted(body, source, claim) {
  if (
    !decimal(claim) ||
    body.periodEvidence?.status !== "Explicit" ||
    body.periodEvidence.value !== String(source.year) ||
    !body.goals.some(
      (g) => g.id === indicators.get(source.metric)?.goal && g.quote,
    )
  )
    return false;
  const esc = (v) => v.replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&");
  const match = new RegExp(
    "(?<![\\p{L}\\p{N}.,+−-])" +
      esc(claim) +
      "\\s*" +
      esc(source.unit) +
      "(?![\\p{L}\\p{N}/])",
    "u",
  );
  return body.citations.some((c) => match.test(c.quote));
}
// Suggest comparisons from the exact citations. Never infer metric identity from a matching number.
export async function suggest(db, jobs, stories, sources, now) {
  const result = new Map(),
    values = new Map();
  for (const j of jobs) {
    if (j.state !== "Draft" || j.body === "-" || !(await allowed(db, j, now)))
      continue;
    const story = stories.get(j.story);
    if (!story || fullId(story) !== j.$id) continue;
    const body = JSON.parse(j.body),
      list = [];
    const numbers = [
      ...new Set(
        body.citations.flatMap((c) => c.quote.match(/-?\d+(?:\.\d+)?/g) || []),
      ),
    ].slice(0, 40);
    for (const s of sources) {
      if (
        !valid(s, now) ||
        story.country !== s.country ||
        s.year !== Number(body.periodEvidence?.value)
      )
        continue;
      const official =
        agencies[s.agency] || new URL(s.url).hostname.replace(/^www\./, "");
      const host = new URL(j.url).hostname;
      if (contains(host, official) || contains(official, host)) continue;
      const claims = numbers.filter((v) => quoted(body, s, v));
      if (!claims.length) continue;
      if (!values.has(s.$id)) {
        if (values.size >= 24) break;
        values.set(s.$id, await observation(db, s));
      }
      const v = values.get(s.$id);
      list.push({ source: s.$id, claims, observed: v?.observed ?? null });
      if (list.length === 5) break;
    }
    result.set(j.$id, list);
  }
  return result;
}
async function compare(t, actor, x, now) {
  ensure(
    [x.id, x.source].every(
      (v) => typeof v === "string" && /^[a-f0-9]{36}$/.test(v),
    ),
    "Choose an article and source.",
  );
  const job = await t.get("fullResearch", x.id),
    source = await t.get("primarySources", x.source);
  ensure(
    valid(source, now) &&
      source.revision === x.revision &&
      job?.state === "Draft" &&
      (await allowed(t, job, now)),
    "Reload the draft and current permissions.",
  );
  const story = await t.get("newsStories", job.story);
  const host = new URL(job.url).hostname,
    official =
      agencies[source.agency] ||
      new URL(source.url).hostname.replace(/^www\./, "");
  ensure(
    story &&
      storyDigest(story) === story.digest &&
      fullId(story) === x.id &&
      story.country === source.country &&
      !contains(host, official) &&
      !contains(official, host) &&
      actor.account !== source.reviewer,
    "Require the same country, a different publisher and a second reviewer.",
  );
  ensure(
    quoted(JSON.parse(job.body), source, x.claim),
    "Require a cited exact amount and unit, explicit year and matching Agenda goal.",
  );
  const value = await observation(t, source);
  ensure(
    value,
    "No matching current observation. Check the provider, value and unit.",
  );
  const result = value.observed === x.claim ? "Numeric match" : "Conflict";
  const id = key(
    "comparison",
    x.id,
    x.source,
    x.claim,
    source.revision,
    value.snapshot,
  );
  ensure(!(await t.get("primaryChecks", id)), "Comparison already recorded.");
  await t.add("primaryChecks", id, {
    job: x.id,
    source: x.source,
    revision: source.revision,
    sourceHash: job.sourceHash,
    ...value,
    claim: x.claim,
    result,
    checked: iso(now),
    actor: actor.account,
  });
  await t.add("events", key("comparison-event", id), {
    actor: actor.account,
    subject: x.id,
    action: result + " " + id,
  });
}
export async function checkConflicts(t, job, now) {
  const checks = await t.list("primaryChecks", { job: job.$id }, 51);
  ensure(checks.length <= 50, "Review comparison volume before promotion.");
  for (const c of checks) {
    const s = await t.get("primarySources", c.source);
    if (s?.state === "Retired" || s?.revision > c.revision) continue;
    ensure(
      valid(s, now) &&
        s?.revision === c.revision &&
        job.sourceHash === c.sourceHash,
      "Recheck the primary evidence.",
    );
    const live = await observation(t, s);
    ensure(
      live && live.observed === c.claim,
      "Resolve conflicting or unavailable official evidence before promotion.",
    );
    if (c.snapshot !== live.snapshot)
      ensure(
        checks.some(
          (n) =>
            n.source === c.source &&
            n.claim === c.claim &&
            n.snapshot === live.snapshot &&
            n.revision === c.revision,
        ),
        "Review the updated provider snapshot.",
      );
  }
}
