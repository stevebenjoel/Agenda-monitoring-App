import { policy } from "./economy.mjs";
import { members } from "../data/members.mjs";
import { cleanUrl } from "./feeds.mjs";
import { source } from "./news.mjs";
import { analysisId, enqueueAnalysis, permits } from "./news-analysis.mjs";
import { storyDigest } from "./news-projects.mjs";
import { controls, iso, key } from "./spending.mjs";

const endpoint = "https://api.tavily.com/search";
const never = "9999-12-31T00:00:00.000Z";
const dailyLimit = 24,
  monthlyLimit = 744;
const cleanText = (s, max) =>
  typeof s === "string"
    ? s
        .replace(/<[^<>]{0,500}>/g, " ")
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";

export function tavilySettings(env) {
  const secret = env.TAVILY_API_KEY?.trim();
  if (!secret) return null;
  if (!/^tvly-[A-Za-z0-9_-]{10,200}$/.test(secret))
    throw Error("Invalid TAVILY_API_KEY");
  return { secret };
}

// Charge each attempted basic search before dispatch. Never refund an uncertain request.
async function reserveSearch(db, now) {
  return db.transaction(async (t) => {
    if ((await controls(t)).paused || !(await policy(t)).tavily) return null;
    const day = iso(now).slice(0, 10),
      month = day.slice(0, 7);
    const periods = [
      [day, `tavily-hour-${iso(now).slice(11, 13)}`, 1],
      [day, "tavily-daily", dailyLimit],
      [month, "tavily-monthly", monthlyLimit],
    ];
    const records = await Promise.all(
      periods.map(async ([period, service, limit]) => {
        const id = key("tavily", period, service);
        return { id, period, service, limit, row: await t.get("usage", id) };
      }),
    );
    if (records.some((x) => (x.row?.spent ?? 0) >= x.limit)) return null;
    for (const x of records) {
      if (x.row) await t.patch("usage", x.id, { spent: x.row.spent + 1 });
      else
        await t.add("usage", x.id, {
          period: x.period,
          service: x.service,
          spent: 1,
          reserved: 0,
        });
    }
    const dayNumber = Math.floor(now / 86400000);
    return members[
      (dayNumber * dailyLimit + (records[1].row?.spent ?? 0)) % members.length
    ];
  });
}

async function search(send, cfg, member) {
  const response = await send(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: "Bearer " + cfg.secret,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query: `${member.name} Africa development infrastructure health education energy agriculture`,
      topic: "news",
      time_range: "week",
      search_depth: "basic",
      auto_parameters: false,
      max_results: 5,
      include_answer: false,
      include_raw_content: false,
    }),
  });
  if (!response.ok || !response.body) throw Error("Search unavailable");
  const chunks = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > 1000000) throw Error("Search response too large");
    chunks.push(part);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!Array.isArray(data.results) || data.results.length > 20)
    throw Error("Invalid search response");
  const seen = new Set();
  return data.results.flatMap((r) => {
    const url = cleanUrl(r?.url),
      title = cleanText(r?.title, 300);
    if (!url || !title || seen.has(url)) return [];
    seen.add(url);
    const stamp = Date.parse(r.published_date);
    const item = {
      url,
      title,
      summary: cleanText(r.content, 600) || "-",
      published:
        Number.isFinite(stamp) && stamp >= 0 && stamp < 253402300800000
          ? iso(stamp)
          : "-",
      publisherUrl: new URL(url).origin + "/",
    };
    return [{ ...item, digest: storyDigest(item) }];
  });
}

export async function tavilyTick(db, cfg, analysis, send, now) {
  if (!cfg) return;
  const member = await reserveSearch(db, now);
  if (!member || (await controls(db)).paused || !(await policy(db)).tavily)
    return;
  let items;
  try {
    items = await search(send, cfg, member);
  } catch {
    console.error("Tavily search failed; credit remains counted.");
    return;
  }
  await db.transaction(async (t) => {
    if ((await controls(t)).paused) return;
    const sourceId = key("tavily-search", member.code);
    let current = await t.get("newsSources", sourceId);
    if (!current) {
      await t.add("newsSources", sourceId, {
        ...source(
          {
            name: "Tavily search · " + member.name,
            kind: "Search",
            url: endpoint,
          },
          member.code,
          "-",
          now,
        ),
        state: "Active",
        wake: never,
        reviewedBy: "tavily-operator",
        language: "Multiple",
        rights:
          "Search snippets are unverified leads. Review original publisher terms and source rights before reuse.",
        result: "Search enabled",
      });
      current = await t.get("newsSources", sourceId);
    }
    if (
      current.state !== "Active" ||
      current.kind !== "Search" ||
      current.url !== endpoint
    )
      return;
    for (const item of items) {
      const id = key(member.code, item.url),
        old = await t.get("newsStories", id);
      if (old && old.source !== sourceId) {
        const sighting = key("sighting", id, sourceId),
          previous = await t.get("newsSightings", sighting);
        const data = {
          story: id,
          source: sourceId,
          digest: item.digest,
          seen: iso(now),
        };
        if (!previous) await t.add("newsSightings", sighting, data);
        else if (previous.digest !== item.digest)
          await t.patch("newsSightings", sighting, data);
        continue;
      }
      if (old?.digest === item.digest) continue;
      const data = {
        ...item,
        source: sourceId,
        country: member.code,
        seen: iso(now),
      };
      if (old) await t.patch("newsStories", id, data);
      else await t.add("newsStories", id, data);
      const story = { $id: id, digest: item.digest };
      if (
        permits(analysis, current) &&
        !(await t.get("newsAnalyses", analysisId(story)))
      )
        await enqueueAnalysis(t, { ...data, ...story }, now);
    }
    await t.patch("newsSources", sourceId, {
      checked: iso(now),
      success: iso(now),
      failures: 0,
      result: "Search complete · " + items.length + " leads",
      wake: never,
    });
  });
}
