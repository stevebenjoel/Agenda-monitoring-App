import { randomUUID } from "node:crypto";
import {
  analysisId,
  fullId,
  storyDigest,
  indexFinding,
  rows,
} from "./news-projects.mjs";
import { readingLanguage, permits } from "./news-analysis.mjs";
import { cleanUrl } from "./feeds.mjs";
import {
  originalMessages,
  sourceText,
  validateOriginal,
  sha,
} from "./original.mjs";
import {
  controls,
  completion,
  iso,
  key,
  reserve,
  settle,
} from "./spending.mjs";
const never = "9999-12-31T00:00:00.000Z";
const terminal = (state, reason) => ({
  state,
  reason,
  lease: "-",
  wake: never,
});
export function selectStories(stories, hosts) {
  // Alternate publishers within country buckets. Direct approved articles precede unresolved aggregators.
  const levels = [new Map(), new Map()];
  for (const s of stories) {
    const host = cleanUrl(s.url) ? new URL(s.url).hostname : "";
    const bucket = levels[hosts.has(host) ? 0 : 1];
    const group = s.country + "|" + host;
    if (!bucket.has(group)) bucket.set(group, []);
    bucket.get(group).push(s);
  }
  const result = [];
  for (const group of levels)
    while (group.size)
      for (const [k, v] of group) {
        result.push(v.shift());
        if (!v.length) group.delete(k);
      }
  return result;
}
export async function queueOriginals(db, cfg, now) {
  if (now < cfg.scan) return;
  const n = await db.count("fullResearch", { batch: "Pilot" });
  if (n >= 100 && cfg.mode === "pilot") {
    cfg.scan = now + 600000;
    return;
  }
  if (n >= 100 && !(await db.get("events", key("accept-pilot", "v1")))) {
    cfg.scan = now + 60000;
    return;
  }
  if (!cfg.page?.length) {
    const page = await db.list(
      "newsStories",
      {},
      500,
      "$createdAt",
      cfg.cursor,
    );
    cfg.cursor = page.length === 500 ? page.at(-1).$id : undefined;
    const prior = await rows(db, "fullResearch", page.map(fullId));
    cfg.page = selectStories(
      page.filter((s) => !prior.has(fullId(s))),
      cfg.articleHosts,
    );
    if (!cfg.page.length) {
      cfg.scan = now + (cfg.cursor ? 1000 : 300000);
      return;
    }
  }
  const batch = n < 100 ? "Pilot" : "Backlog";
  for (const s of cfg.page.splice(0, Math.min(10, n < 100 ? 100 - n : 10))) {
    await db.transaction(async (t) => {
      const id = fullId(s);
      if (
        (await t.get("fullResearch", id)) ||
        (batch === "Pilot" && (await t.count("fullResearch", { batch })) >= 100)
      )
        return;
      const src = await t.get("newsSources", s.source);
      if (!permits(cfg, src)) return;
      const held =
        (await t.get("charges", analysisId(s)))?.state === "Reserved";
      await t.add("fullResearch", id, {
        batch,
        story: s.$id,
        digest: s.digest,
        actor: "news-desk",
        url: s.url,
        model: "-",
        body: "-",
        sourceHash: "-",
        acquired: "-",
        attempts: 0,
        lead: "-",
        lease: "-",
        state: held ? "Held" : "Queued",
        reason: held ? "Reconcile prior charge first" : "Awaiting original",
        wake: held ? never : iso(now),
      });
    });
  }
}
async function eligible(t, j, cfg) {
  const s = await t.get("newsStories", j.story);
  if (
    !s ||
    s.digest !== j.digest ||
    storyDigest(s) !== s.digest ||
    fullId(s) !== j.$id ||
    !permits(cfg, await t.get("newsSources", s.source))
  )
    return;
  if (
    cleanUrl(j.url) !== j.url ||
    !cfg.articleHosts.has(new URL(j.url).hostname)
  )
    return;
  return s;
}
export async function researchTick(db, cfg, send, clock = Date.now) {
  if (!cfg) return;
  const now = clock(),
    gate = await controls(db);
  if (gate.paused || !gate.paid) return;
  const [due] = await db.due("fullResearch", "wake", iso(now), 1);
  if (!due) {
    await queueOriginals(db, cfg, now);
    return;
  }
  const id = due.$id,
    lease = randomUUID();
  const claim = await db.transaction(async (t) => {
    const j = await t.get("fullResearch", id);
    if (!j || j.wake > iso(now)) return;
    if (j.state === "Running" || (await t.get("charges", id)))
      return void (await t.patch(
        "fullResearch",
        id,
        terminal("Interrupted", "Check provider usage. No replay."),
      ));
    if (!["Queued", "Fetching", "Retry"].includes(j.state)) return;
    if (
      (await t.get("charges", analysisId({ $id: j.story, digest: j.digest })))
        ?.state === "Reserved"
    )
      return void (await t.patch(
        "fullResearch",
        id,
        terminal("Held", "Reconcile prior charge first"),
      ));
    const s = await eligible(t, j, cfg);
    if (!s)
      return void (await t.patch(
        "fullResearch",
        id,
        terminal(
          "Unavailable",
          "Inspect original URL, source state, revision and authorized hosts",
        ),
      ));
    if (j.attempts >= 3)
      return void (await t.patch(
        "fullResearch",
        id,
        terminal("Unavailable", "Acquisition attempts exhausted"),
      ));
    await t.patch("fullResearch", id, {
      state: "Fetching",
      lease,
      wake: iso(now + 90000),
      attempts: j.attempts + 1,
    });
    return { s, j };
  });
  if (!claim) return;
  const { s, j } = claim;
  const cacheId = key("article-v1", j.url, j.digest);
  let cache = await db.get("researchCache", cacheId);
  if (!cache) {
    try {
      const { body } = await cfg.read(j.url, { Accept: "text/html" });
      const content = sourceText(body);
      cache = { content, digest: sha(content), url: j.url, at: iso(clock()) };
    } catch (e) {
      const permanent = [
        "Restricted article",
        "Article exceeds complete analysis limit",
        "No unique full article",
      ].includes(e.message);
      const fail = permanent || j.attempts >= 2;
      await db.transaction(async (t) => {
        if ((await t.get("fullResearch", id))?.lease === lease)
          await t.patch(
            "fullResearch",
            id,
            fail
              ? terminal(
                  "Unavailable",
                  permanent
                    ? e.message
                    : "Publisher unavailable after three attempts",
                )
              : {
                  state: "Retry",
                  lease: "-",
                  reason: "Publisher retrieval failed",
                  wake: iso(clock() + 60000 * 4 ** j.attempts),
                },
          );
      });
      return;
    }
  }
  const target = readingLanguage(s.country, cfg.target),
    input = originalMessages(s, cache.content, target);
  const authorized = await db.transaction(async (t) => {
    const job = await t.get("fullResearch", id);
    if (job?.lease !== lease || job.wake <= iso(clock())) return;
    if (
      cache.url !== j.url ||
      sha(cache.content) !== cache.digest ||
      !(await eligible(t, job, cfg))
    )
      return void (await t.patch(
        "fullResearch",
        id,
        terminal("Blocked", "Source or cache changed"),
      ));
    if (!(await t.get("researchCache", cacheId)))
      await t.add("researchCache", cacheId, cache);
    const meta = { sourceHash: cache.digest, acquired: cache.at };
    const stop = (patch) => t.patch("fullResearch", id, { ...meta, ...patch });
    if (Buffer.byteLength(JSON.stringify(input)) > cfg.policy.contextBytes)
      return void (await stop(
        terminal("Unavailable", "Full context exceeds model limit"),
      ));
    const duplicates = await t.list(
      "fullResearch",
      {
        sourceHash: cache.digest,
        state: ["Draft", "Running", "Interrupted", "Rejected"],
      },
      1,
    );
    if (
      duplicates.some(
        (d) =>
          d.$id !== id &&
          ["Draft", "Running", "Interrupted", "Rejected"].includes(d.state),
      )
    )
      return void (await stop(
        terminal(
          "Duplicate",
          "Same article already submitted. Review ownership and case.",
        ),
      ));
    const wait = {};
    const status = await reserve(t, job, clock(), cfg.policy, wait);
    if (status !== "Reserved")
      return void (await stop(
        wait.until
          ? {
              wake: iso(wait.until),
              lease: "-",
              state: "Queued",
              attempts: j.attempts,
              reason:
                wait.limit + " limit. Waiting for the next budget window.",
            }
          : terminal("Blocked", status),
      ));
    await stop({
      state: "Running",
      reason: "Reserved",
      model: cfg.policy.model,
      wake: iso(clock() + 90000),
    });
    return true;
  });
  if (!authorized) return;
  let meter,
    result,
    reason = "Unknown usage. Reconcile before any further work.";
  try {
    const current = await controls(db),
      live = await db.get("fullResearch", id);
    if (
      current.paused ||
      !current.paid ||
      live.lease !== lease ||
      live.wake <= iso(clock()) ||
      !(await eligible(db, live, cfg))
    ) {
      meter = { input: 0, output: 0, cost: 0 };
      reason = "Stopped before dispatch";
    } else {
      const res = await completion(input, cfg, send);
      meter = res.meter;
      if (meter.over || res.truncated)
        reason = meter.over ? "Metering overrun" : "Output token limit";
      else
        result = validateOriginal(
          s,
          cache.content,
          JSON.parse(res.content),
          target,
        );
    }
  } catch (e) {
    if (meter)
      reason =
        e instanceof SyntaxError
          ? "Malformed JSON"
          : /^(Invalid original|Insufficient or excessive|Unbound citation|Research size)/.test(
                e.message,
              ) || e.constructor.name === "InvalidDraft"
            ? e.message.slice(0, 150)
            : "Invalid structure";
  }
  await db.transaction(async (t) => {
    if (meter) await settle(t, id, meter);
    const live = await t.get("fullResearch", id);
    if (live?.lease !== lease || live.wake <= iso(clock())) return;
    if (!(await eligible(t, live, cfg)))
      return t.patch(
        "fullResearch",
        id,
        terminal("Blocked", "Original story changed"),
      );
    if (result) await indexFinding(t, s, result, clock(), true);
    const state = result ? "Draft" : meter ? "Rejected" : "Interrupted";
    await t.patch("fullResearch", id, {
      ...terminal(
        state,
        result ? "Unverified. Period " + result.periodEvidence.status : reason,
      ),
      body: result ? JSON.stringify(result) : "-",
    });
    await t.add("events", key("original-result", id), {
      actor: "worker",
      action: "Original " + state,
      subject: id,
    });
  });
}
