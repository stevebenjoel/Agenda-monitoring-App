import { expenditure } from "./expenditure.mjs";
import { quality, refreshAudit } from "./research-quality.mjs";
import { releaseSelection, selectionList } from "./dispatches.mjs";
import { rows as linkedRows } from "./news-projects.mjs";
import { briefingView, briefingCommand } from "./outlook.mjs";
import { randomUUID } from "node:crypto";
import { members } from "../data/members.mjs";
import { key, iso, controls } from "./spending.mjs";
import { cleanUrl, parseFeed } from "./feeds.mjs";
import { analysisId, enqueueAnalysis, permits } from "./news-analysis.mjs";
import { Failure, event } from "./administration.mjs";
import { projectView, reviewFinding, indexFinding } from "./news-projects.mjs";
import { developmentView, verifyImpact, progressView } from "./progress.mjs";
import { evidenceAction } from "./corroboration.mjs";

const never = "9999-12-31T00:00:00.000Z";
const scopes = new Set(["GLOBAL", ...members.map((m) => m.code)]);
const idFor = (country, url) => key("news", country, url);
function check(ok) {
  if (!ok)
    throw new Failure(
      422,
      "Check country, publisher, public HTTPS URL, approval and current source status.",
    );
}
export function source({ kind, name, url }, country, parent, now) {
  return {
    name,
    country,
    url,
    kind,
    parent,
    state: "Pending",
    wake: never,
    lease: "-",
    checked: "-",
    success: "-",
    format: "-",
    etag: "-",
    modified: "-",
    failures: 0,
    result: "Awaiting approval",
    registered: iso(now),
    reviewedBy: "-",
    language: "-",
    rights: "-",
  };
}
function approval(x) {
  check(
    x.consent === true &&
      typeof x.language === "string" &&
      x.language.trim() &&
      x.language.length <= 40 &&
      typeof x.rights === "string" &&
      x.rights.trim().length >= 8 &&
      x.rights.length <= 300,
  );
  return { language: x.language.trim(), rights: x.rights.trim() };
}
import { batchReceipts, requestReceipt } from "./receipts.mjs";
import { primaryCommand } from "./primary.mjs";
import { permission } from "./preflight-news.mjs";
import { command as supervise } from "./supervision.mjs";
import { researchCommand, researchView } from "./bridge.mjs";
export async function newsCommand(t, actor, x, now) {
  if (["newsCompare", "newsPrimary", "newsRetire"].includes(x.action))
    return primaryCommand(t, actor, x, now);
  if (
    [
      "newsBenchmark",
      "newsStartPreview",
      "newsAuthorizePilot",
      "newsStopRun",
    ].includes(x.action)
  )
    return supervise(t, actor, x, now);
  if (x.action === "newsPermission") return permission(t, actor, x, now);
  if (x.action === "newsBatchReceipts") return batchReceipts(t, actor, x, now);
  if (x.action === "newsReceipt") return requestReceipt(t, actor, x, now);
  if (["newsAcceptPilot", "newsOriginalURL", "newsPromote"].includes(x.action))
    return researchCommand(t, actor, x, now);
  if (x.action === "newsRelease") return releaseSelection(t, actor, x, now);
  if (["newsDraft", "newsWatch", "newsStop"].includes(x.action))
    return briefingCommand(t, actor, x, now);
  if (x.action === "newsImpact") return verifyImpact(t, actor, x, now);
  if (["newsRate", "newsInvestigate", "newsPolicy"].includes(x.action))
    return evidenceAction(t, actor, x, now);
  if (x.action === "newsIdentity") return reviewFinding(t, actor, x, now);
  if (!actor.permissions.includes("manage"))
    throw new Failure(403, "Administrator access required.");
  if (x.action === "newsRegister") {
    check(
      typeof x.name === "string" &&
        x.name.trim().length >= 2 &&
        x.name.length <= 100 &&
        ["Feed", "Website"].includes(x.kind) &&
        typeof x.url === "string" &&
        x.url.length <= 1024,
    );
    const batch = x.country === "AU55";
    check(batch ? /\{code\}|\{country\}/.test(x.url) : scopes.has(x.country));
    const plans = (batch ? members : [{ code: x.country, name: "" }]).map(
      (m) => {
        const url = cleanUrl(
          batch
            ? x.url
                .replaceAll("{code}", m.code)
                .replaceAll("{country}", encodeURIComponent(m.name))
            : x.url,
        );
        check(url);
        return {
          id: idFor(m.code, url),
          data: source(
            { url, kind: x.kind, name: x.name.trim() },
            m.code,
            "-",
            now,
          ),
        };
      },
    );
    check(new Set(plans.map((p) => p.data.url)).size === plans.length);
    const existing = await t.list(
      "newsSources",
      { $id: plans.map((p) => p.id) },
      55,
    );
    const fresh = plans.filter((p) => !existing.some((e) => e.$id === p.id));
    check(fresh.length);
    if (batch) check(x.consent === true);
    for (const { id, data } of fresh) {
      if (batch)
        Object.assign(data, {
          ...approval(x),
          state: "Active",
          wake: iso(now),
          reviewedBy: actor.account,
          result: "Scheduled",
        });
      await t.add("newsSources", id, data);
    }
    await event(
      t,
      actor.account,
      batch ? "Approved country feeds" : "Registered news source",
      batch ? fresh.length + " AU sources · " + fresh[0].id : fresh[0].id,
    );
    return;
  }
  check(typeof x.id === "string" && /^[a-f0-9]{36}$/.test(x.id));
  if (x.action === "newsAnalyse") {
    const story = await t.get("newsStories", x.id);
    check(
      x.consent === true &&
        story &&
        story.digest === x.digest &&
        (await t.get("newsSources", story.source))?.state === "Active" &&
        !(await t.get("newsAnalyses", analysisId(story))),
    );
    await enqueueAnalysis(t, story, now);
    await event(t, actor.account, "Queued news analysis", analysisId(story));
    return;
  }
  const row = await t.get("newsSources", x.id);
  check(row && row.state === x.state);
  const next = {
    newsApprove: "Active",
    newsSuspend: "Suspended",
    newsReject: "Rejected",
  }[x.action];
  check(
    next === "Active"
      ? x.consent === true && ["Pending", "Suspended"].includes(row.state)
      : next === "Suspended"
        ? row.state === "Active"
        : next === "Rejected" && row.state === "Pending",
  );
  await t.patch("newsSources", x.id, {
    ...(next === "Active" ? approval(x) : {}),
    state: next,
    reviewedBy: actor.account,
    wake: next === "Active" ? iso(now) : never,
    lease: "-",
    result: next === "Active" ? "Scheduled" : next,
    failures: 0,
  });
  await event(t, actor.account, "News source " + next, x.id);
}

export async function newsView(db, actor, query, now = Date.now()) {
  if (
    !actor.permissions.some((p) =>
      ["manage", "research", "audit", "review"].includes(p),
    )
  )
    throw new Failure(403, "Staff access required.");
  const country = query.get("country"),
    state = query.get("state"),
    after = query.get("after"),
    stories = query.get("view") === "stories";
  check(
    (!country || scopes.has(country)) &&
      (!state ||
        ["Active", "Suspended", "Pending", "Rejected"].includes(state)) &&
      (!after || /^[a-f0-9]{36}$/.test(after)),
  );
  if (query.get("view") === "expenditure")
    return expenditure(db, actor, query, now);
  if (query.get("view") === "full") return researchView(db, query, actor, now);
  if (query.get("view") === "quality")
    return quality(db, actor, query.get("analysis"), after, now);
  if (query.get("view") === "refresh") return refreshAudit(db, now);
  if (query.get("view") === "selections") return selectionList(db, actor);
  if (query.get("view") === "confidence")
    return developmentView(db, query.get("case"), actor);
  if (query.get("view") === "briefing") return briefingView(db, actor, query);
  if (query.get("view") === "continental") {
    const region = query.get("region");
    const codes = new Set(
      members.filter((m) => !region || m.region === region).map((m) => m.code),
    );
    if (!codes.size || country)
      throw new Failure(422, "Choose a valid continental region.");
    return progressView(db, actor, query.get("year"), codes, true);
  }
  if (query.get("view") === "progress")
    return progressView(
      db,
      actor,
      query.get("year"),
      country,
      false,
      query.get("series"),
    );
  if (query.get("view") === "projects")
    return projectView(db, query, country, after);
  const filter = country ? { country } : {};
  if (!stories && state) filter.state = state;
  const [rows, active] = await Promise.all([
    db.list(
      stories ? "newsStories" : "newsSources",
      filter,
      31,
      "$createdAt",
      after || undefined,
    ),
    db.list("newsSources", { state: "Active" }, 2001),
  ]);
  const selected = rows.slice(0, 30);
  const coverage = new Set(
    active
      .filter(
        (r) =>
          r.kind === "Feed" &&
          r.success !== "-" &&
          r.failures === 0 &&
          r.country !== "GLOBAL" &&
          Date.parse(r.success) <= now &&
          now - Date.parse(r.success) < 86400000,
      )
      .map((r) => r.country),
  );
  const ids = [
    ...new Set(
      selected
        .map((r) => (stories ? r.source : r.parent))
        .filter((v) => v !== "-"),
    ),
  ];
  const linked = ids.length
    ? await db.list("newsSources", { $id: ids }, ids.length)
    : [];
  const releases = stories
    ? await linkedRows(
        db,
        "publicSelections",
        selected.map((r) => r.$id),
      )
    : new Map();
  const analyses =
    stories && selected.length
      ? await db.list(
          "newsAnalyses",
          { $id: selected.map(analysisId) },
          selected.length,
        )
      : [];
  return {
    covered: [...coverage],
    limited: active.length > 2000,
    next: rows.length > 30 ? selected.at(-1).$id : null,
    rows: selected.map((r) => {
      const src = linked.find((s) => s.$id === (stories ? r.source : r.parent));
      const job =
        stories && src?.state === "Active"
          ? analyses.find(
              (a) =>
                a.$id === analysisId(r) &&
                a.digest === r.digest &&
                a.story === r.$id,
            )
          : null;
      const common = {
        id: r.$id,
        country: r.country,
        url: r.url,
        name: stories ? src?.name || "Unknown" : r.name,
        state: stories ? src?.state || "Unavailable" : r.state,
        language: stories ? src?.language : r.language,
        rights: stories ? undefined : r.rights,
      };
      return stories
        ? {
            ...common,
            title: r.title,
            publication: {
              version: releases.get(r.$id)?.version ?? 0,
              state: releases.get(r.$id)?.state ?? "Private",
            },
            analysis: job
              ? {
                  id: job.$id,
                  state: job.state,
                  reason: job.reason,
                  model: job.model,
                  completed: job.completed,
                  draft: job.state === "Draft" ? JSON.parse(job.body) : null,
                }
              : null,
            summary: r.summary,
            published: r.published,
            seen: r.seen,
            digest: r.digest,
            publisherUrl: r.publisherUrl,
            origin: src?.url,
          }
        : {
            ...common,
            kind: r.kind,
            origin: src?.url,
            checked: r.checked,
            success: r.success,
            wake: r.wake,
            result: r.result,
            format: r.format,
            failures: r.failures,
          };
    }),
  };
}
const header = (v) =>
  typeof v === "string" && /^[\x20-\x7e]{1,256}$/.test(v) ? v : "-";
export async function newsTick(db, settings, now, analysis = null) {
  const [due] = await db.due("newsSources", "wake", iso(now), 1);
  if (!due) return;
  const id = due.$id,
    lease = randomUUID();
  const s = await db.transaction(async (t) => {
    const row = await t.get("newsSources", id);
    if (
      !row ||
      row.state !== "Active" ||
      row.wake > iso(now) ||
      (await controls(t)).paused
    )
      return;
    if (row.kind === "Search") {
      await t.patch("newsSources", id, { wake: never });
      return;
    }
    await t.patch("newsSources", id, { lease, wake: iso(now + 120000) });
    return row;
  });
  if (!s) return;
  let parsed,
    response,
    deferred,
    error = "Host not approved";
  if (
    cleanUrl(s.url) === s.url &&
    settings.hosts.has(new URL(s.url).hostname)
  ) {
    try {
      const headers = {};
      if (s.etag !== "-") headers["If-None-Match"] = s.etag;
      if (s.modified !== "-") headers["If-Modified-Since"] = s.modified;
      error = "Download failed";
      response = await settings.read(s.url, headers);
      if (response.unchanged) {
        if (s.success === "-") throw Error();
      } else {
        error = "Invalid feed or page";
        parsed = parseFeed(response.body, s.url, s.kind);
      }
      error = null;
    } catch (e) {
      deferred = e.publisherWake;
      /* Do not persist untrusted response bodies or network errors. */
    }
  }
  await db.transaction(async (t) => {
    const current = await t.get("newsSources", id);
    if (
      current?.lease !== lease ||
      current.state !== "Active" ||
      (await controls(t)).paused
    )
      return;
    if (deferred)
      return t.patch("newsSources", id, { lease: "-", wake: deferred });
    const patch = { checked: iso(now), lease: "-" };
    if (error) {
      const failures = s.failures + 1;
      await t.patch("newsSources", id, {
        ...patch,
        failures,
        result: error,
        wake: iso(
          now + Math.min(86400000, 900000 * 2 ** Math.min(failures - 1, 7)),
        ),
      });
      return;
    }
    let added = 0,
      found = 0;
    if (parsed) {
      const items = parsed.items.map((item) => ({
        ...item,
        id: key(s.country, item.url),
      }));
      const existing = items.length
        ? await t.list(
            "newsStories",
            { $id: items.map((i) => i.id) },
            items.length,
          )
        : [];
      const auto = permits(analysis, current);
      const others = existing
        .filter((r) => r.source !== id)
        .map((r) => key("sighting", r.$id, id));
      const sightings = others.length
        ? await t.list("newsSightings", { $id: others }, others.length)
        : [];
      const queued =
        auto && items.length
          ? await t.list(
              "newsAnalyses",
              {
                $id: items.map((i) =>
                  analysisId({ $id: i.id, digest: i.digest }),
                ),
              },
              items.length,
            )
          : [];
      const signals = await linkedRows(
        t,
        "feedLicences",
        items.map((i) => i.id),
      );
      for (const { id: storyId, ...item } of items) {
        const old = existing.find((r) => r.$id === storyId);
        if (!old || old.source === id) {
          const prev = signals.get(storyId),
            hint = parsed.hints?.get(item.url);
          if (hint) {
            if (
              !prev ||
              prev.digest !== item.digest ||
              prev.direct !== hint.direct ||
              prev.license !== hint.license
            )
              await t[prev ? "patch" : "add"]("feedLicences", storyId, {
                ...hint,
                digest: item.digest,
                seen: iso(now),
              });
          } else if (prev) await t.remove("feedLicences", storyId);
        }
        if (!old) {
          await t.add("newsStories", storyId, {
            ...item,
            source: id,
            country: s.country,
            seen: iso(now),
          });
          added++;
        } else if (old.source !== id) {
          const sighting = key("sighting", storyId, id);
          const previous = sightings.find((r) => r.$id === sighting);
          const data = {
            story: storyId,
            source: id,
            digest: item.digest,
            seen: iso(now),
          };
          if (!previous) await t.add("newsSightings", sighting, data);
          else if (previous.digest !== item.digest)
            await t.patch("newsSightings", sighting, data);
          continue;
        } else if (old.digest !== item.digest)
          await t.patch("newsStories", storyId, { ...item, seen: iso(now) });
        else continue;
        const revision = { $id: storyId, digest: item.digest };
        const prior = queued.find((q) => q.$id === analysisId(revision));
        if (prior?.state === "Draft")
          await indexFinding(
            t,
            {
              ...item,
              ...revision,
              source: id,
              country: s.country,
              seen: iso(now),
            },
            JSON.parse(prior.body),
            now,
          );
        if (auto && !prior)
          await enqueueAnalysis(t, { ...item, ...revision }, now);
      }
      for (const candidate of parsed.candidates) {
        const candidateId = idFor(s.country, candidate.url);
        if (await t.get("newsSources", candidateId)) continue;
        await t.add(
          "newsSources",
          candidateId,
          source(candidate, s.country, id, now),
        );
        found++;
      }
      Object.assign(patch, {
        etag: header(response.etag),
        modified: header(response.modified),
        format: parsed.format,
      });
    }
    await t.patch("newsSources", id, {
      ...patch,
      success: iso(now),
      failures: 0,
      result: parsed
        ? added + " new · " + found + " sources found"
        : "Unchanged",
      wake: iso(now + (s.kind === "Website" ? 86400000 : 3600000)),
    });
  });
}
