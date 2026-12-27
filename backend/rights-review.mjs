import { scoped } from "./publication-scope.mjs";
import { purposes, permitsRead } from "./article-rights.mjs";
import { storyDigest, rows, fullId, analysisId } from "./news-projects.mjs";
import { institution } from "./institutions-index.mjs";
import { cleanUrl } from "./feeds.mjs";

export function rightsSummary(g, p, now) {
  const missing = purposes.filter((v) => !p?.purposes.split(",").includes(v));
  const current =
    scoped(g) &&
    Date.parse(g.expires) > now &&
    p?.revision === g.revision &&
    p.host === g.host &&
    p.authority === g.authority &&
    p.state === g.state &&
    p.expires === g.expires;
  return {
    missing,
    days: Math.ceil((Date.parse(g.expires) - now) / 86400000),
    access: !current
      ? "No current grant"
      : !permitsRead(p)
        ? ["discovery", "metadata"].every((use) =>
            p.purposes.split(",").includes(use),
          )
          ? "Metadata only"
          : "Retrieval restricted"
        : missing.length
          ? "Temporary read only"
          : "All uses recorded",
  };
}

// Look beyond the current discovery page without fetching unapproved URLs.
export async function openLeads(db, primary, now) {
  const recent = await db.list("articleChecks", {}, 100, "checked");
  const pageRights = await rows(
    db,
    "articleRights",
    recent.map((c) => c.$id),
  );
  const feed = await db.list(
    "feedLicences",
    {
      license: [
        "CC BY 3.0",
        "CC BY 4.0",
        "CC BY-SA 4.0",
        "CC0",
        "OGL v3",
        "Public Domain Mark",
      ],
    },
    250,
  );
  const byStory = new Map(feed.map((h) => [h.$id, { ...h, origin: "Feed" }]));
  for (const c of recent) {
    const d = pageRights.get(c.$id);
    if (
      !d ||
      d.license === "Unverified" ||
      d.license === "Agreement" ||
      c.host !== d.host ||
      c.url !== d.url ||
      c.revision !== d.revision ||
      c.checked !== d.checked ||
      fullId({ $id: c.story, digest: c.digest }) !== c.$id
    )
      continue;
    const h = byStory.get(c.story);
    if (h?.digest === c.digest && h.host === c.host) {
      h.origin = "Feed and page";
      if (h.direct === "-") h.direct = c.url;
    } else
      byStory.set(c.story, {
        $id: c.story,
        digest: c.digest,
        host: c.host,
        direct: c.url,
        license: d.license,
        origin: "Page",
      });
  }
  const signals = [...byStory.values()];
  const stories = await rows(
    db,
    "newsStories",
    signals.map((h) => h.$id),
  );
  const [sources, charges, decisions] = await Promise.all([
    rows(
      db,
      "newsSources",
      [...stories.values()].map((s) => s.source),
    ),
    rows(
      db,
      "charges",
      [...stories.values()].flatMap((s) => [fullId(s), analysisId(s)]),
    ),
    rows(db, "articleRights", [...stories.values()].map(fullId)),
  ]);
  const hosts = new Map();
  for (const h of signals) {
    const s = stories.get(h.$id);
    if (
      !s ||
      s.digest !== h.digest ||
      storyDigest(s) !== s.digest ||
      sources.get(s.source)?.state !== "Active" ||
      !cleanUrl(s.url)
    )
      continue;
    const indirect = new URL(s.url).hostname === "news.google.com";
    const url = indirect ? h.direct : s.url;
    if (
      !cleanUrl(url) ||
      new URL(url).hostname !== h.host ||
      h.host === "news.google.com" ||
      new URL(url).pathname === "/" ||
      (indirect &&
        (!cleanUrl(s.publisherUrl) ||
          new URL(s.publisherUrl).hostname !== h.host))
    )
      continue;
    const item = hosts.get(h.host) ?? {
      host: h.host,
      agency: institution(h.host, primary, now),
      licenses: [],
      origins: [],
      links: [],
      held: 0,
      issues: 0,
    };
    if (!item.origins.includes(h.origin)) item.origins.push(h.origin);
    if (!item.licenses.includes(h.license)) item.licenses.push(h.license);
    const decision = decisions.get(fullId(s));
    if (
      charges.has(fullId(s)) ||
      charges.get(analysisId(s))?.state === "Reserved"
    )
      item.held++;
    else if (
      decision &&
      (decision.reason !== "Eligible" ||
        decision.license !== h.license ||
        decision.host !== h.host ||
        decision.url !== url)
    )
      item.issues++;
    else if (!item.links.includes(url)) item.links.push(url);
    hosts.set(h.host, item);
  }
  return [...hosts.values()]
    .sort(
      (a, b) => b.links.length - a.links.length || a.host.localeCompare(b.host),
    )
    .map((h) => ({ ...h, count: h.links.length, links: h.links.slice(0, 3) }));
}
