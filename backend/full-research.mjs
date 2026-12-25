import { packet, tune } from "./research-packets.mjs";
import { benchmarkSlot } from "./supervision.mjs";
import { screen } from "./local-research.mjs";
import { enabled, policy } from "./economy.mjs";
import { authorized as pilotAuthorized, previewTick } from "./supervision.mjs";
import { institution } from "./institutions-index.mjs";
import { connectionRetry } from "./news-recovery.mjs";
import { providerFailure } from "./spending.mjs";
import { queueReceipt } from "./receipts.mjs";
import { newsSchema, parseNews } from "./news-json.mjs";
import { randomUUID } from "node:crypto";
import {
  analysisId,
  fullId,
  storyDigest,
  indexFinding,
} from "./news-projects.mjs";
import { readingLanguage, permits } from "./news-analysis.mjs";
import { cleanUrl } from "./feeds.mjs";
import { originalMessages, validateOriginal, sha } from "./original.mjs";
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
  const levels = [new Map(), new Map(), new Map()];
  for (const s of stories) {
    const host = cleanUrl(s.url) ? new URL(s.url).hostname : "";
    const bucket = levels[hosts.has(host) ? (institution(host) ? 0 : 1) : 2];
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
import {
  inspectStory,
  allowed,
  scope,
  scan,
  readiness,
} from "./preflight-news.mjs";
export async function queueOriginals(db, cfg, now) {
  if (now < cfg.nextSelect || cfg.mode === "preview") return;
  const n = await db.count("fullResearch", { batch: "Pilot" });
  const run = await db.get("researchRuns", "Pilot");
  const cap = run?.maximum === 5 ? 5 : 100;
  if (cap === 5 && n >= 5) return;
  const batch = n < 100 ? "Pilot" : "Backlog";
  if (!(await pilotAuthorized(db, cfg, now, batch))) return;
  if (
    n >= 100 &&
    (cfg.mode !== "backlog" ||
      !(await db.get("events", key("accept-pilot", "v1"))))
  ) {
    cfg.nextSelect = now + 60000;
    return;
  }
  if (cfg.selectionToken !== run?.token) {
    cfg.selection = [];
    cfg.selectionToken = run?.token;
  }
  if (!cfg.selection?.length) {
    if (
      batch === "Pilot" &&
      (await db.count("articleChecks", { reason: "Eligible" })) < cap - n
    ) {
      cfg.nextSelect = now + 60000;
      return;
    }
    const { ready } = await readiness(
      db,
      scope(cfg),
      now,
      await db.list("publisherRights"),
      true,
    );
    if (ready.length < (batch === "Pilot" ? cap - n : 1)) {
      cfg.nextSelect = now + 60000;
      return;
    }
    if (cap === 5) {
      const slots = await db.list("benchmarkSlots", { run: run.token }, 5);
      cfg.selection = ready.filter((s) =>
        slots.some((slot) => slot.job === fullId(s) && !slot.claimed),
      );
    } else cfg.selection = selectStories(ready, cfg.articleHosts);
  }
  for (const s of cfg.selection.splice(
    0,
    Math.min(10, batch === "Pilot" ? cap - n : 10),
  ))
    await scheduleChecked(db, cfg, s, batch, now);
}
export async function scheduleChecked(db, cfg, s, batch, now) {
  await db.transaction(async (t) => {
    const id = fullId(s);
    const run = await t.get("researchRuns", "Pilot");
    if (
      batch === "Pilot" &&
      run?.maximum === 5 &&
      (!(await pilotAuthorized(t, cfg, now, batch)) ||
        !(await benchmarkSlot(t, run, id)))
    )
      return;
    if (
      (await t.get("fullResearch", id)) ||
      (batch === "Pilot" && (await t.count("fullResearch", { batch })) >= 100)
    )
      return;
    const check = await t.get("articleChecks", id);
    if (
      !check ||
      check.scope !== scope(cfg) ||
      now - Date.parse(check.checked) >= 86400000 ||
      !(await allowed(t, { $id: id, url: check.url, digest: s.digest }, now))
    )
      return;
    const current = await t.get("newsStories", s.$id);
    if (
      !current ||
      fullId(current) !== id ||
      storyDigest(current) !== current.digest ||
      !permits(cfg, await t.get("newsSources", current.source))
    )
      return;
    if (
      (await t.get("charges", id)) ||
      (await t.get("charges", analysisId(current)))?.state === "Reserved"
    )
      return;
    const cache = await t.get(
      "researchCache",
      key("article-v1", check.url, s.digest),
    );
    if (
      !cache ||
      cache.digest !== check.sourceHash ||
      sha(cache.content) !== cache.digest ||
      (await t.list("fullResearch", { sourceHash: cache.digest }, 1)).length
    )
      return;
    await t.add("fullResearch", id, {
      batch,
      story: s.$id,
      digest: s.digest,
      actor: "news-desk",
      url: check.url,
      model: "-",
      body: "-",
      sourceHash: cache.digest,
      acquired: cache.at,
      attempts: 0,
      lead: "-",
      lease: "-",
      state: "Queued",
      reason: "Checked original",
      wake: iso(now),
    });
  });
}
async function eligible(t, j, cfg, now) {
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
    !(await allowed(t, j, now)) ||
    !cfg.articleHosts.has(new URL(j.url).hostname)
  )
    return;
  return s;
}
export async function researchTick(db, cfg, send, clock = Date.now) {
  if (!cfg) return;
  const now = clock(),
    gate = await controls(db);
  if (gate.paused) return;
  if (cfg.mode === "preview") {
    if (!gate.paid) await previewTick(db, cfg, clock, selectStories);
    return;
  }
  if (!gate.paid || !(await enabled(db, "research"))) return;
  const [due] = await db.due("fullResearch", "wake", iso(now), 1);
  if (
    !(await pilotAuthorized(
      db,
      cfg,
      now,
      due?.batch || (cfg.mode === "backlog" ? "Backlog" : "Pilot"),
    ))
  ) {
    if (due?.state === "Running")
      await db.transaction(async (t) => {
        const stale = await t.get("fullResearch", due.$id);
        if (stale?.state === "Running" && stale.wake <= iso(now))
          await t.patch(
            "fullResearch",
            due.$id,
            terminal("Interrupted", "Check provider usage. No replay."),
          );
      });
    return;
  }
  if (!due) {
    await queueOriginals(db, cfg, now);
    if (
      !cfg.selection?.length &&
      cfg.mode === "backlog" &&
      (await db.get("events", key("accept-pilot", "v1")))
    )
      await scan(db, cfg, now, selectStories);
    return;
  }
  const id = due.$id,
    lease = randomUUID();
  if (due.state === "Queued" && due.sourceHash === "-") {
    const review = await db.get("articleChecks", id);
    const story = await db.get("newsStories", due.story);
    if (
      review &&
      story &&
      fullId(story) === id &&
      review.url === due.url &&
      ["Review URL", "Retry"].includes(review.reason) &&
      (due.batch === "Pilot" ||
        (cfg.mode === "backlog" &&
          (await db.get("events", key("accept-pilot", "v1")))))
    ) {
      if ((await inspectStory(db, cfg, story, now, review, due)) !== "Eligible")
        return;
    }
  }
  const claim = await db.transaction(async (t) => {
    const j = await t.get("fullResearch", id);
    if (!j || j.wake > iso(now)) return;
    if (
      j.batch === "Backlog" &&
      (cfg.mode !== "backlog" ||
        !(await t.get("events", key("accept-pilot", "v1"))))
    )
      return;
    const priorCharge = await t.get("charges", id);
    if (
      j.state === "Running" ||
      (priorCharge && priorCharge.state !== "RetryReady")
    )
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
    const s = await eligible(t, j, cfg, now);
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
  const cache = await db.get("researchCache", cacheId);
  if (!cache) {
    await db.transaction(async (t) => {
      if ((await t.get("fullResearch", id))?.lease === lease)
        await t.patch(
          "fullResearch",
          id,
          terminal("Unavailable", "Cache missing. Review publisher URL again."),
        );
    });
    return;
  }
  const target = (await policy(db)).translations
      ? readingLanguage(s.country, cfg.target)
      : "en",
    check = await db.get("articleChecks", id),
    segmentId = key(
      j.url,
      s.country,
      s.source,
      check?.revision,
      scope(cfg),
      target,
    ),
    base = await db.get("researchSegments", segmentId),
    previous = base && (await db.get("fullResearch", base.job)),
    evidence = packet(
      cache.content,
      previous?.state === "Draft" &&
        previous.url === j.url &&
        (await allowed(db, previous, clock()))
        ? base
        : null,
      clock(),
    ),
    input = originalMessages(s, evidence.content, target, evidence.mode),
    tuned = tune(cfg.policy, target, true);
  const authorized = await db.transaction(async (t) => {
    const job = await t.get("fullResearch", id);
    if (job?.lease !== lease || job.wake <= iso(clock())) return;
    if (
      cache.url !== j.url ||
      (j.sourceHash !== "-" && j.sourceHash !== cache.digest) ||
      sha(cache.content) !== cache.digest ||
      !(await eligible(t, job, cfg, clock()))
    )
      return void (await t.patch(
        "fullResearch",
        id,
        terminal("Blocked", "Source or cache changed"),
      ));
    if (!screen(s, cache.content).priority)
      return void (await t.patch(
        "fullResearch",
        id,
        terminal("Blocked", "Local review"),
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
        state: ["Draft", "Partial", "Running", "Interrupted", "Rejected"],
      },
      1,
    );
    if (
      duplicates.some(
        (d) =>
          d.$id !== id &&
          ["Draft", "Partial", "Running", "Interrupted", "Rejected"].includes(
            d.state,
          ),
      )
    )
      return void (await stop(
        terminal(
          "Duplicate",
          "Same article already submitted. Review ownership and case.",
        ),
      ));
    if (!(await pilotAuthorized(t, cfg, clock(), job.batch)))
      return void (await stop({
        state: "Queued",
        lease: "-",
        wake: iso(clock() + 60000),
        attempts: j.attempts,
        reason: "Awaiting pilot authorization",
      }));
    const wait = {};
    const run = await t.get("researchRuns", "Pilot");
    if (job.batch === "Pilot" && !(await benchmarkSlot(t, run, id)))
      return void (await stop(
        terminal("Held", "Outside benchmark or slot already used"),
      ));
    const status = await reserve(t, job, clock(), tuned, wait, {
      module: "research",
      story: { country: s.country, url: job.url },
      translation: target !== "en",
    });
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
    if (job.batch === "Pilot" && run.maximum === 5) {
      await t.patch("benchmarkSlots", key(run.token, id), { claimed: true });
      await t.patch("researchRuns", "Pilot", { used: run.used + 1 });
    }
    await stop({
      state: "Running",
      reason: "Reserved",
      model: cfg.policy.model,
      wake: iso(clock() + 90000),
    });
    return {
      token: run?.token,
      benchmark: job.batch === "Pilot" && run.maximum === 5,
    };
  });
  if (!authorized) return;
  let meter,
    generation,
    safe = false,
    result,
    reason = "Unknown usage. Reconcile before any further work.";
  try {
    const current = await controls(db),
      live = await db.get("fullResearch", id);
    if (
      current.paused ||
      !current.paid ||
      !(await enabled(db, "research", target !== "en")) ||
      !(await pilotAuthorized(db, cfg, clock(), j.batch)) ||
      (j.batch === "Pilot" &&
        (await db.get("researchRuns", "Pilot"))?.token !== authorized.token) ||
      live.lease !== lease ||
      live.wake <= iso(clock()) ||
      !(await eligible(db, live, cfg, clock()))
    ) {
      meter = { input: 0, output: 0, cost: 0 };
      reason = "Stopped before dispatch";
    } else {
      const res = await completion(
        input,
        { ...cfg, policy: tuned, jobId: id, schema: newsSchema(true) },
        send,
      );
      meter = res.meter;
      if (meter.over || res.truncated)
        reason = meter.over ? "Metering overrun" : "Output token limit";
      else
        result = validateOriginal(
          s,
          cache.content,
          parseNews(res.content),
          target,
          evidence,
        );
    }
  } catch (e) {
    generation = e.generation;
    if (!meter) {
      const issue = providerFailure(e);
      safe = issue.safe;
      reason =
        issue.category +
        (issue.status ? " HTTP " + issue.status : "") +
        " · review reservation";
    }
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
    if (meter) await settle(t, id, meter, "worker", false, !!result);
    else await queueReceipt(t, id, generation, clock());
    const live = await t.get("fullResearch", id);
    if (live?.lease !== lease || live.wake <= iso(clock())) return;
    if (!(await eligible(t, live, cfg, clock())))
      return t.patch(
        "fullResearch",
        id,
        terminal("Blocked", "Original story changed"),
      );
    if (
      safe &&
      !authorized.benchmark &&
      (await connectionRetry(t, live, reason, clock()))
    )
      return;
    if (result && evidence.mode === "Complete") {
      await indexFinding(t, s, result, clock(), true);
      const existing = await t.get("researchSegments", segmentId);
      await t[existing ? "patch" : "add"]("researchSegments", segmentId, {
        job: id,
        fingerprint: key(cache.content),
        length: cache.content.length,
        completed: iso(clock()),
      });
    }
    const state = result
      ? result.coverage
        ? "Partial"
        : "Draft"
      : meter
        ? "Rejected"
        : "Interrupted";
    await t.patch("fullResearch", id, {
      ...terminal(
        state,
        "Complete" !== evidence.mode && result
          ? evidence.mode + " · review manually"
          : result
            ? "Unverified. Period " + result.periodEvidence.status
            : reason,
      ),
      body: result ? JSON.stringify(result) : "-",
    });
    await t.add("events", key("original-result", id, lease), {
      actor: "worker",
      action: "Original " + state,
      subject: id,
    });
  });
}
