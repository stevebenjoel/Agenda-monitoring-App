import { bulkCache } from "./wdi-bulk.mjs";
import { members } from "../data/members.mjs";
import { cleanUrl, newsSettings } from "./feeds.mjs";
import { registrySettings, indicatorCount } from "./registry.mjs";
import { key, controls, iso } from "./spending.mjs";
import { event } from "./administration.mjs";
import { source } from "./news.mjs";

// The scope is a search hint. Match aliases explicitly and keep both Congos separate.
const terms = {
  COD: '("DR Congo" OR "DRC" OR "Democratic Republic of the Congo")',
  COG: '("Congo-Brazzaville" OR "Republic of Congo" OR "Congo Brazzaville")',
  ESH: '("Western Sahara" OR "Sahrawi")',
  CIV: '("Ivory Coast" OR "Côte d’Ivoire" OR "Cote d Ivoire")',
  CPV: '("Cabo Verde" OR "Cape Verde")',
  STP: '("São Tomé" OR "Sao Tome")',
  TCD: '"Chad" Africa',
  GIN: '"Guinea" -"Equatorial Guinea" -"Guinea-Bissau" -"Papua New Guinea"',
  SDN: '"Sudan" -"South Sudan"',
  NER: '"Niger" -"Niger State" -"Niger Delta"',
};
const search = ({ code, name }) => {
  const query =
    (terms[code] ?? '"' + name + '"') +
    " (infrastructure OR education OR health OR energy OR agriculture OR development) when:30d";
  return (
    "https://news.google.com/rss/search?q=" +
    encodeURIComponent(query) +
    "&hl=en-US&gl=US&ceid=US:en"
  );
};
export const feeds = [
  ...members.map((m) => [
    m.code,
    "Google News search · " + m.name,
    search(m),
    "RSS",
  ]),
  [
    "GLOBAL",
    "UN News · Africa",
    "https://news.un.org/feed/subscribe/en/news/region/africa/feed/rss.xml",
    "RSS",
  ],
  [
    "GLOBAL",
    "African Arguments",
    "https://africanarguments.org/feed/atom/",
    "Atom",
  ],
  [
    "GLOBAL",
    "Global Voices · Sub-Saharan Africa",
    "https://globalvoices.org/-/world/sub-saharan-africa/feed/atom/",
    "Atom",
  ],
].map(([country, name, url, format]) => {
  const canonical = cleanUrl(url);
  if (!canonical) throw Error("Invalid collection URL");
  return {
    country,
    name,
    url: canonical,
    format,
    id: key("news", country, canonical),
  };
});
export function collectionSettings(env) {
  const hosts = [...new Set(feeds.map((f) => new URL(f.url).hostname))];
  const news = newsSettings({
    ...env,
    ARD_NEWS_ENABLED: env.ARD_NEWS_ENABLED || "true",
    ARD_NEWS_HOSTS: env.ARD_NEWS_HOSTS || hosts.join(","),
  });
  const registry = registrySettings({
    ...env,
    ARD_REGISTRY_SOURCES: env.ARD_REGISTRY_SOURCES || "WDI,UN",
  });
  if (registry) {
    registry.worldFallback = true;
    if (registry.queue.some((m) => m.provider === "WDI"))
      registry.bulk = bulkCache();
  }
  if (news) {
    news.bootstrap = async (db, now) => {
      const enabled = feeds.filter((f) =>
        news.hosts.has(new URL(f.url).hostname),
      );
      return db.transaction(async (t) => {
        if ((await controls(t)).paused) return false;
        if (!enabled.length) return true;
        const known = new Set(
          (
            await t.list(
              "newsSources",
              { $id: enabled.map((f) => f.id) },
              enabled.length,
            )
          ).map((r) => r.$id),
        );
        let added = 0;
        for (const f of enabled) {
          if (known.has(f.id)) continue;
          await t.add("newsSources", f.id, {
            ...source({ ...f, kind: "Feed" }, f.country, "-", now),
            state: "Active",
            wake: iso(now),
            reviewedBy: "au55-deployment",
            language: "English",
            rights:
              "Operator-enabled public feed. Private discovery metadata only. Review original publisher terms before reuse.",
            result: "Scheduled",
          });
          added++;
        }
        if (added)
          await event(
            t,
            "au55-deployment",
            "Scheduled AU collection feeds",
            String(added),
          );
        return true;
      });
    };
  }
  return { news, registry };
}

export async function collectionStatus(db, now = Date.now()) {
  const day = iso(now).slice(0, 10),
    month = day.slice(0, 7);
  const [
    agents,
    cfg,
    jobs,
    rows,
    stories,
    pending,
    tavilyDay,
    tavilyMonth,
    tavilySources,
  ] = await Promise.all([
    db.list("workers", {}, 20, "seen"),
    controls(db),
    db.list("indicatorJobs"),
    db.list("newsSources", { $id: feeds.map((f) => f.id) }, feeds.length),
    db.count("newsStories"),
    db.count("newsSources", { state: "Pending" }),
    db.get("usage", key("tavily", day, "tavily-daily")),
    db.get("usage", key("tavily", month, "tavily-monthly")),
    db.list(
      "newsSources",
      { $id: members.map((m) => key("tavily-search", m.code)) },
      members.length,
    ),
  ]);
  const recent = (stamp, limit) =>
    Date.parse(stamp) <= now && now - Date.parse(stamp) < limit;
  const worker = agents.find(
    (a) =>
      recent(a.seen, 90000) &&
      ["Idle", "Processing"].includes(a.status) &&
      ["News", "Indicator registry"].every((p) =>
        JSON.parse(a.limits).providers.includes(p),
      ),
  );
  const healthy = rows.filter(
    (r) =>
      r.state === "Active" &&
      !r.failures &&
      recent(r.success, 86400000) &&
      feeds.find((f) => f.id === r.$id)?.format === r.format,
  );
  const missing = members
    .filter((m) => !healthy.some((r) => r.country === m.code))
    .map((m) => m.code);
  return {
    paused: cfg.paused,
    live: !!worker && !cfg.paused,
    lastSeen: worker?.seen ?? null,
    wdi: worker ? (JSON.parse(worker.limits).wdi ?? null) : null,
    newsWait: worker ? (JSON.parse(worker.limits).newsWait ?? null) : null,
    evidence: worker ? (JSON.parse(worker.limits).screen ?? null) : null,
    analysis: worker
      ? JSON.parse(worker.limits).providers.includes("News AI")
      : false,
    tavily: {
      enabled: worker
        ? JSON.parse(worker.limits).providers.includes("Tavily")
        : false,
      dailySearches: tavilyDay?.spent ?? 0,
      monthlySearches: tavilyMonth?.spent ?? 0,
      sources: tavilySources.filter(
        (s) =>
          s.url === "https://api.tavily.com/search" && s.state === "Active",
      ).length,
      successful: tavilySources.filter(
        (s) =>
          s.url === "https://api.tavily.com/search" &&
          s.state === "Active" &&
          recent(s.success, 86400000),
      ).length,
    },
    indicators: {
      total: indicatorCount,
      jobs: jobs.length,
      current: jobs.filter((j) => j.state === "Current").length,
      retry: jobs.filter((j) => j.state === "Retry").length,
      empty: jobs.filter((j) => j.state === "No observations").length,
    },
    feeds: {
      expected: feeds.length,
      registered: rows.length,
      active: rows.filter((r) => r.state === "Active").length,
      rss: healthy.filter((r) => r.format === "RSS").length,
      atom: healthy.filter((r) => r.format === "Atom").length,
      covered: members.length - missing.length,
      missing,
      stories,
      pending,
    },
  };
}
