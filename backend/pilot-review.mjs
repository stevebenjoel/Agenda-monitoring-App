import { enabled, effective, policy } from "./economy.mjs";
import { windows } from "./spending.mjs";
import { rows, analysisId, storyDigest, fullId } from "./news-projects.mjs";
import { cleanUrl } from "./feeds.mjs";
import { members } from "../data/members.mjs";
import { Failure } from "./administration.mjs";
import { accessState } from "./openai.mjs";
import { institution } from "./institutions-index.mjs";
const countries = new Set(members.map((m) => m.code));
const domain = (url) => (cleanUrl(url) ? new URL(url).hostname : "");

// Read metadata only. No contact with publishers and no changes to the allowlist.
export async function discover(db, after, primary, now) {
  if (after && !/^[a-f0-9]{36}$/.test(after))
    throw new Failure(422, "Reload publisher discovery.");
  const page = await db.list(
    "newsStories",
    {},
    51,
    "$createdAt",
    after || undefined,
  );
  const stories = page.slice(0, 50);
  const [signals, sources, holds, decisions] = await Promise.all([
    rows(
      db,
      "feedLicences",
      stories.map((s) => s.$id),
    ),
    rows(
      db,
      "newsSources",
      stories.map((s) => s.source),
    ),
    rows(
      db,
      "charges",
      stories.flatMap((s) => [analysisId(s), fullId(s)]),
    ),
    rows(db, "articleRights", stories.map(fullId)),
  ]);
  const results = new Map();
  for (const s of stories) {
    if (
      storyDigest(s) !== s.digest ||
      sources.get(s.source)?.state !== "Active"
    )
      continue;
    const direct = domain(s.url) !== "news.google.com";
    const host = domain(direct ? s.url : s.publisherUrl);
    if (!host || host === "news.google.com") continue;
    const hint = signals.get(s.$id);
    const current =
      hint?.digest === s.digest && hint.host === host ? hint : null;
    const url = direct ? s.url : current?.direct;
    const link =
      domain(url) === host && new URL(url).pathname !== "/" ? url : null;
    const decision = decisions.get(fullId(s));
    const record = results.get(host) ?? {
      host,
      agency: institution(host, primary, now),
      direct: 0,
      canonical: 0,
      indirect: 0,
      held: 0,
      links: [],
      signals: [],
    };
    record[direct ? "direct" : link ? "canonical" : "indirect"]++;
    if (holds.get(analysisId(s))?.state === "Reserved" || holds.has(fullId(s)))
      record.held++;
    if (link && record.links.length < 3 && !record.links.includes(link))
      record.links.push(link);
    for (const signal of [
      current?.license && current.license !== "-"
        ? "Feed · " + current.license
        : null,
      decision?.host === host
        ? "Page · " + decision.license + " · " + decision.reason
        : null,
    ]) {
      if (signal && !record.signals.includes(signal))
        record.signals.push(signal);
    }
    results.set(host, record);
  }
  return {
    next: page.length > 50 ? stories.at(-1).$id : null,
    items: [...results.values()].sort(
      (a, b) =>
        Number(!!b.agency) - Number(!!a.agency) ||
        b.direct - a.direct ||
        b.signals.length - a.signals.length ||
        a.host.localeCompare(b.host),
    ),
  };
}

export async function plan(
  db,
  agent,
  gate,
  matching,
  mode,
  ready,
  selected,
  now,
  privileged,
  size = 100,
) {
  const rules = await policy(db);
  const p = effective(agent?.policy, rules),
    remaining = Math.max(0, size - selected);
  const geography = {};
  for (const s of ready) {
    const code = countries.has(s.country) ? s.country : "GLOBAL";
    geography[code] = (geography[code] || 0) + 1;
  }
  const blockers = [];
  if (!agent?.scope) blockers.push("No current article screening scope");
  if (!matching) blockers.push("One matching healthy worker required");
  if (gate.paused) blockers.push("Collection paused");
  if (!(await enabled(db, "research", false, rules)))
    blockers.push("Research module disabled or stopped");
  if (!gate.paid) blockers.push("Paid AI disabled");
  if (!["pilot", "backlog"].includes(mode))
    blockers.push(
      mode === "preview" ? "Preview only" : "Original research off",
    );
  if (ready.length < remaining)
    blockers.push(remaining - ready.length + " more eligible articles needed");
  const summary = { geography, blockers };
  if (!p || !Number.isFinite(p.input) || !Number.isFinite(p.output)) {
    blockers.push("Full article pricing unavailable");
    return summary;
  }
  const ceiling = Math.ceil(p.input * 30000 + p.output * 3072);
  const [budget, h] = await Promise.all([
    windows(db, now, "news-desk"),
    db.get("aiHealth", "provider"),
  ]);
  const [daily, monthly, desk, calls] = budget.map((b, i) =>
    Math.max(
      0,
      [p.daily, p.monthly, p.perUser, p.calls][i] - b.spent - b.reserved,
    ),
  );
  if (h?.until > new Date(now).toISOString())
    blockers.push("Provider cooldown");
  if (p.direct || p.creditCheck) {
    const age = now - Date.parse(h?.checked);
    if (
      !(age >= 0 && age < 120000) ||
      h?.state !== (p.direct ? accessState(p) : "Ready") ||
      (p.creditCheck &&
        !(
          Number(h.headroom) >= ceiling &&
          Number(h.account) * 1e6 >= ceiling &&
          (h.remaining === "Uncapped" || Number(h.remaining) * 1e6 >= ceiling)
        ))
    )
      blockers.push("Provider access or credit check required");
  }
  const projected = ceiling * remaining;
  if (ceiling > p.perRun) blockers.push("Mission cap too low");
  if (calls < remaining)
    blockers.push("Daily call allowance below remaining slots");
  if (Math.min(daily, desk) < projected)
    blockers.push("Daily or news desk allowance below estimate");
  if (monthly < projected) blockers.push("Monthly allowance below estimate");
  if (privileged)
    summary.cost = { ceiling, projected, daily, monthly, desk, calls };
  if (privileged)
    summary.simulations = [5, 10, 25, 100].map((count) => ({
      count,
      maximum: count * ceiling,
      english: count * Math.ceil(p.input * 30000 + p.output * 1792),
      translated: count * Math.ceil(p.input * 30000 + p.output * 2304),
      fits:
        ceiling > 0 &&
        ceiling <= p.perRun &&
        count <= calls &&
        count * ceiling <= Math.min(daily, monthly, desk),
    }));
  return summary;
}
