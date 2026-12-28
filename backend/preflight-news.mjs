import {
  scoped,
  publicationList,
  permittedURL,
  covers,
} from "./publication-scope.mjs";
import { evidenceRecord } from "./research-review.mjs";
import { screen } from "./local-research.mjs";
import { parse } from "parse5";
import { cleanUrl } from "./feeds.mjs";
import { key, iso } from "./spending.mjs";
import { Failure } from "./administration.mjs";
import { analysisId, fullId, storyDigest, rows } from "./news-projects.mjs";
import { readingLanguage, permits } from "./news-analysis.mjs";
import { sourceText, originalMessages, sha } from "./original.mjs";
import {
  purposes,
  policyFor,
  policyId,
  permitsRead,
  decide,
  writeDecision,
  bound,
  reasons,
} from "./article-rights.mjs";
const google = "news.google.com";
const day = 86400000;
export const grantId = (host) => key("publisher-rights", host);
export const scope = (cfg) =>
  sha(
    JSON.stringify([
      "49.13",
      cfg.policy.input,
      cfg.policy.output,
      cfg.policy.perRun,
      cfg.policy.daily,
      cfg.policy.monthly,
      cfg.policy.calls,
      cfg.policy.perUser,
      cfg.pacing || "",
      [...cfg.articleHosts].sort(),
      [...cfg.hosts].sort(),
      !!cfg.tavily,
      cfg.target,
      cfg.policy.model,
    ]),
  );
export const cacheKey = (url, digest) => key("article-v1", url, digest);
const domain = (url) => (cleanUrl(url) ? new URL(url).hostname : "");
export async function permission(t, actor, x, now) {
  const host = typeof x.host === "string" ? x.host.trim().toLowerCase() : "";
  const id = grantId(host);
  if (
    !actor.permissions.includes("manage") ||
    x.consent !== true ||
    !host ||
    !/^[a-z0-9.-]+$/.test(host) ||
    host.length > 253 ||
    [google, "api.tavily.com"].includes(host) ||
    domain("https://" + host) !== host
  )
    throw new Failure(
      403,
      "Administrator confirmation and exact publisher hostname required.",
    );
  const old = await t.get("publisherRights", id);
  if ((old?.revision || 0) !== x.revision)
    throw new Failure(409, "Reload the permissions registry.");
  const revoke = x.state === "Revoked";
  if (
    revoke
      ? !old
      : !["Approved", "Requested", "Restricted"].includes(x.state) ||
        !cleanUrl(x.authority) ||
        cleanUrl(x.authority) !== x.authority ||
        new URL(x.authority).search ||
        x.authority.length > 512 ||
        !/^\d{4}-\d\d-\d\d$/.test(x.expires) ||
        !(Date.parse(x.expires) > now) ||
        iso(Date.parse(x.expires)).slice(0, 10) !== x.expires
  )
    throw new Failure(
      422,
      "Check the rights evidence URL and future expiry date.",
    );
  const data = {
    host,
    authority: revoke ? old.authority : x.authority,
    expires: revoke ? old.expires : iso(Date.parse(x.expires)),
    state:
      x.state === "Approved"
        ? x.coverage === "Publication"
          ? "Publication"
          : "Scoped"
        : x.state,
    reviewer: actor.account,
    revision: x.revision + 1,
  };
  if (!revoke) {
    const list = publicationList(x, data);
    if (list)
      await t.add("publicationScopes", policyId(host, data.revision), list);
  }
  if (!revoke)
    await t.add(
      "rightsEvidence",
      policyId(host, data.revision),
      evidenceRecord(x, data),
    );
  await t.add("rightsPolicies", policyId(host, data.revision), {
    ...data,
    ...(revoke
      ? { basis: "-", purposes: "-" }
      : policyFor(x, host, data.revision)),
  });
  await t[old ? "patch" : "add"]("publisherRights", id, data);
  await t.add("events", key("rights", host, data.revision), {
    actor: actor.account,
    subject: id,
    action:
      x.state +
      " full article rights v" +
      data.revision +
      " " +
      key(data.authority, data.expires),
  });
}
export function validGrant(grant, now) {
  return scoped(grant) && Date.parse(grant.expires) > now;
}
// Resolve only public, already discovered links. Never decode opaque IDs or run scripts.
export function articleURL(url, host) {
  const u = cleanUrl(url);
  return u &&
    u.length <= 1024 &&
    domain(u) === host &&
    new URL(u).pathname !== "/"
    ? u
    : null;
}
const normalizeTitle = (value) =>
  value
    ?.normalize("NFC")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase() || "";
export function localLink(s, cfg, host) {
  const valid = (url) => articleURL(url, host);
  if (domain(s.url) !== google) return { url: valid(s.url) };
  if (
    host === google ||
    domain(s.publisherUrl) !== host ||
    !cfg.articleHosts.has(host) ||
    !cfg.hosts.has(google)
  )
    return { blocked: true };
  const query = new URL(s.url).searchParams;
  const supplied = [
    ...query.getAll("url"),
    ...query.getAll("q").filter((v) => /^https?:/i.test(v)),
  ];
  if (cfg.canonical && cfg.canonical !== "-") supplied.push(cfg.canonical);
  const targets = new Set(supplied.map(valid));
  if (targets.size > 1 || targets.has(null)) return { blocked: true };
  if (targets.size) return { url: [...targets][0] };
  const title = normalizeTitle(s.title)
    .replace(/\s+[-–—|]\s+[^-–—|]{1,80}$/u, "")
    .trim();
  if (title.length < 24) return {};
  const hits = new Map();
  for (const other of cfg.related || []) {
    const url = valid(other.url);
    if (!url || normalizeTitle(other.title) !== title) continue;
    const same = s.country === other.country;
    const distance = Math.abs(
      Date.parse(s.published) - Date.parse(other.published),
    );
    if (
      !same &&
      (![other.country, s.country].includes("GLOBAL") || !(distance <= 2 * day))
    )
      continue;
    if (same && distance > 2 * day) continue;
    hits.set(url, other);
  }
  if (hits.size > 1) return { blocked: true };
  if (hits.size === 1) {
    const [url, match] = [...hits][0];
    return { url, match };
  }
  return {};
}
export async function resolveArticle(s, cfg, host) {
  const valid = (url) => articleURL(url, host);
  const found = localLink(s, cfg, host);
  if (found.blocked || found.url || domain(s.url) !== google)
    return found.url || null;

  const response = await cfg.read(s.url, { Accept: "text/html" }, true);
  if (response.location) return valid(response.location);
  const links = new Set();
  function visit(node) {
    const attrs = Object.fromEntries(
      (node.attrs || []).map((a) => [a.name, a.value]),
    );
    const url =
      node.tagName === "link" &&
      attrs.rel?.toLowerCase().split(/\s+/).includes("canonical")
        ? attrs.href
        : node.tagName === "meta" &&
            (attrs.property || attrs.name)?.toLowerCase() === "og:url"
          ? attrs.content
          : node.tagName === "meta" &&
              attrs["http-equiv"]?.toLowerCase() === "refresh"
            ? attrs.content?.match(/^\s*\d+;\s*url=(.+)$/i)?.[1]
            : null;
    const v = valid(url);
    if (v) links.add(v);
    for (const child of node.childNodes || []) visit(child);
  }
  visit(parse(response.body || ""));
  return links.size === 1 ? [...links][0] : null;
}
const conflicts = (hint, digest, license) =>
  hint?.digest === digest &&
  !["-", "Unverified", license].includes(hint.license);
export async function allowed(t, job, now) {
  const check = await t.get("articleChecks", job.$id);
  if (
    !check ||
    check.url !== job.url ||
    check.reason !== "Eligible" ||
    check.digest !== job.digest ||
    check.host !== domain(job.url)
  )
    return false;
  const g = await t.get("publisherRights", grantId(check.host));
  const decision = await t.get("articleRights", job.$id);
  if (
    conflicts(
      await t.get("feedLicences", check.story),
      check.digest,
      decision?.license,
    )
  )
    return false;
  return (
    validGrant(g, now) &&
    g.revision === check.revision &&
    (await permittedURL(t, g, job.url)) &&
    (!job.sourceHash || job.sourceHash === check.sourceHash) &&
    bound(check, decision, await t.get("articleCredits", job.$id))
  );
}
export async function inspectStory(db, cfg, s, now, prior, manual) {
  const id = fullId(s),
    host = domain(s.url) === google ? domain(s.publisherUrl) : domain(s.url);
  const info = {
    story: s.$id,
    digest: s.digest,
    host: host || "-",
    url: "-",
    revision: 0,
    checked: iso(now),
    sourceHash: "-",
    country: s.country,
    scope: scope(cfg),
    attempts: 0,
  };
  const started = performance.now();
  const time = () => now + Math.floor(performance.now() - started);
  let decision;
  async function record(reason, cache) {
    await db.transaction(async (t) => {
      const job = await t.get("fullResearch", id);
      if (cache) {
        const active = await t.get("publisherRights", grantId(host));
        if (
          !validGrant(active, time()) ||
          active.revision !== info.revision ||
          !(await permittedURL(t, active, info.url))
        ) {
          cache = null;
          reason = "Permission missing or expired";
        }
      }
      if (manual) {
        if (
          job?.url !== manual.url ||
          job?.state !== "Queued" ||
          job?.sourceHash !== "-" ||
          job?.attempts !== manual.attempts ||
          (await t.get("charges", id))
        )
          return;
        const retry = reason === "Retry";
        await t.patch(
          "fullResearch",
          id,
          cache
            ? {
                sourceHash: cache.digest,
                acquired: cache.at,
                reason: "Checked original",
              }
            : {
                state: retry ? "Queued" : "Unavailable",
                wake: retry
                  ? iso(now + 60000 * 4 ** manual.attempts)
                  : "9999-12-31T00:00:00.000Z",
                attempts: manual.attempts + 1,
                reason,
              },
        );
      } else if (job) return;
      if (decision)
        await writeDecision(t, id, info, { ...decision, reason }, now);
      if (cache) {
        const cid = cacheKey(info.url, s.digest),
          old = await t.get("researchCache", cid);
        await t[old ? "patch" : "add"]("researchCache", cid, cache);
      }
      await t[(await t.get("articleChecks", id)) ? "patch" : "add"](
        "articleChecks",
        id,
        { ...info, reason },
      );
    });
    return reason;
  }
  if (!cfg.articleHosts.has(host))
    return record(host ? "Host disabled" : "Publisher unknown");
  const grant = await db.get("publisherRights", grantId(host));
  if (!validGrant(grant, now)) return record("Permission missing or expired");
  info.revision = grant.revision;
  const policy = await db.get("rightsPolicies", policyId(host, grant.revision));
  if (
    !permitsRead(policy) ||
    policy.state !== grant.state ||
    policy.authority !== grant.authority ||
    policy.expires !== grant.expires
  )
    return record("Retrieval restricted");
  if (
    !permits(cfg, await db.get("newsSources", s.source)) ||
    storyDigest(s) !== s.digest
  )
    return record("Inactive or changed");
  if (
    (await db.get("charges", analysisId(s)))?.state === "Reserved" ||
    (await db.get("charges", id))
  )
    return record("Charge held");
  let cache;
  try {
    const hint = await db.get("feedLicences", s.$id);
    if (
      hint?.digest === s.digest &&
      ["Conflicting", "Restricted"].includes(hint.license)
    )
      return record("Feed licence conflict");
    const canonical =
      hint?.digest === s.digest && hint.host === host ? hint.direct : null;
    const url =
      manual?.url || (await resolveArticle(s, { ...cfg, canonical }, host));
    if (
      manual &&
      (domain(url) !== host ||
        cleanUrl(url) !== url ||
        prior.revision !== grant.revision)
    )
      return record("Unresolved link");
    if (!url) return record("Unresolved link");
    if (!(await permittedURL(db, grant, url)))
      return record("Publication excluded");
    info.url = url;
    const active = await db.get("publisherRights", grantId(host));
    if (!validGrant(active, time()) || active.revision !== grant.revision)
      return record("Permission missing or expired");
    const { body } = await cfg.read(url, { Accept: "text/html" });
    const review = await db.get(
      "rightsEvidence",
      policyId(host, grant.revision),
    );
    decision = decide(body, policy, grant, review);
    if (decision.reason !== "Eligible") return record(decision.reason);
    if (conflicts(hint, s.digest, decision.license))
      return record("Feed licence conflict");
    const content = sourceText(body);
    if (
      Buffer.byteLength(
        JSON.stringify(
          originalMessages(s, content, readingLanguage(s.country, cfg.target)),
        ),
      ) > cfg.policy.contextBytes
    )
      return record("Article too large");
    if (!screen(s, content).priority) return record("Local review");
    info.sourceHash = sha(content);
    cache = { url, content, at: iso(now), digest: info.sourceHash };
  } catch (e) {
    if (e.publisherWake) return record("Publisher delay");
    info.attempts = (prior?.attempts || 0) + 1;
    return record(info.attempts < 3 ? "Retry" : "Unavailable");
  }
  return record("Eligible", cache);
}
export async function scan(db, cfg, now, order, preview) {
  if (now < cfg.scan) return;
  if (!cfg.page?.length) {
    const page = await db.list(
      "newsStories",
      {},
      500,
      "$createdAt",
      cfg.cursor,
    );
    cfg.cursor = page.length === 500 ? page.at(-1).$id : undefined;
    const ids = page.map(fullId);
    const sources = await rows(
      db,
      "newsSources",
      page.map((s) => s.source),
    );
    const directStories = page.filter(
      (s) =>
        permits(cfg, sources.get(s.source)) &&
        storyDigest(s) === s.digest &&
        cfg.articleHosts.has(domain(s.url)),
    );
    // Keep one previous page for an indirect entry following its original.
    cfg.related = [...directStories, ...(cfg.previousDirect || [])];
    cfg.previousDirect = cfg.cursor ? directStories : [];
    const jobs = await rows(db, "fullResearch", ids),
      checks = await rows(db, "articleChecks", ids);
    const grants = await rows(
      db,
      "publisherRights",
      [...cfg.articleHosts].map(grantId),
    );
    // The aggregator may appear before its original at a page boundary.
    // Look one page ahead only for approved hosts with an indirect entry.
    if (
      preview &&
      cfg.cursor &&
      page.some(
        (s) =>
          domain(s.url) === google &&
          cfg.articleHosts.has(domain(s.publisherUrl)) &&
          validGrant(grants.get(grantId(domain(s.publisherUrl))), now),
      )
    ) {
      const next = (
        await db.list("newsStories", {}, 500, "$createdAt", cfg.cursor)
      ).filter(
        (s) =>
          cfg.articleHosts.has(domain(s.url)) && storyDigest(s) === s.digest,
      );
      const approved = await rows(
        db,
        "newsSources",
        next.map((s) => s.source),
      );
      cfg.related.push(
        ...next.filter((s) => permits(cfg, approved.get(s.source))),
      );
    }
    const fingerprint = scope(cfg);
    cfg.page = order(
      page.filter((s) => {
        const id = fullId(s),
          p = checks.get(id);
        if (jobs.has(id)) return false;
        if (preview) {
          const host =
            domain(s.url) === google ? domain(s.publisherUrl) : domain(s.url);
          if (
            !cfg.articleHosts.has(host) ||
            !validGrant(grants.get(grantId(host)), now)
          )
            return false;
        }
        if (!p || p.scope !== fingerprint) return true;
        const age = now - Date.parse(p.checked);
        if (p.reason === "Publisher delay") return age >= 60000;
        if (p.reason === "Retry") return age >= 60000 * 4 ** (p.attempts - 1);
        if (p.reason === "Charge held") return age >= 600000;
        const g = grants.get(grantId(p.host));
        return (
          age >= day ||
          ((g?.revision || 0) !== p.revision && validGrant(g, now))
        );
      }),
      cfg.articleHosts,
    ).map((s) => [s, checks.get(fullId(s))]);
    if (!cfg.page.length) {
      cfg.scan = now + (cfg.cursor ? 1000 : 60000);
      return;
    }
  }
  for (const [s, p] of cfg.page.splice(0, 1)) {
    if (preview)
      return preview(s, p && now - Date.parse(p.checked) < day ? p : null);
    await inspectStory(
      db,
      cfg,
      s,
      now,
      p && now - Date.parse(p.checked) < day ? p : null,
    );
  }
}
// Count only fresh, distinct, permission-bound articles. Never count pending downloads.
export async function readiness(
  db,
  fingerprint,
  now,
  grants,
  selection = false,
) {
  const counts = {},
    ready = [],
    urls = new Set(),
    hashes = new Set(),
    covered = new Set();
  if (!fingerprint) return { counts, ready, covered: 0 };
  const byHost = new Map(grants.map((g) => [g.host, g]));
  if (!selection) {
    const exclusions = [
      ...reasons,
      "Publication excluded",
      "Host disabled",
      "Publisher unknown",
      "Permission missing or expired",
      "Inactive or changed",
      "Charge held",
      "Unresolved link",
      "Article too large",
      "Local review",
      "Publisher delay",
      "Retry",
      "Unavailable",
    ];
    while (exclusions.length)
      await Promise.all(
        exclusions.splice(0, 3).map(async (reason) => {
          const n = await db.count("articleChecks", {
            scope: fingerprint,
            reason,
          });
          if (n) counts[reason] = n;
        }),
      );
  }
  let after;
  do {
    const page = await db.list(
      "articleChecks",
      { scope: fingerprint, reason: "Eligible" },
      100,
      "$createdAt",
      after,
    );
    const candidates = page;
    const decisions = await rows(
      db,
      "articleRights",
      page.map((r) => r.$id),
    );
    const exact = await rows(
      db,
      "publicationScopes",
      page
        .filter((r) => byHost.get(r.host)?.state === "Publication")
        .map((r) => policyId(r.host, r.revision)),
    );
    const [policies, hints, credits, jobs, stories, cache] = await Promise.all([
      rows(
        db,
        "rightsPolicies",
        page.map((r) => policyId(r.host, r.revision)),
      ),
      rows(
        db,
        "feedLicences",
        page.map((r) => r.story),
      ),
      rows(
        db,
        "articleCredits",
        page.map((r) => r.$id),
      ),
      rows(
        db,
        "fullResearch",
        page.map((r) => r.$id),
      ),
      rows(
        db,
        "newsStories",
        candidates.map((r) => r.story),
      ),
      rows(
        db,
        "researchCache",
        candidates.map((r) => cacheKey(r.url, r.digest)),
      ),
    ]);
    const sources = await rows(
      db,
      "newsSources",
      [...stories.values()].map((s) => s.source),
    );
    const charges = await rows(
      db,
      "charges",
      candidates.flatMap((r) => [
        r.$id,
        analysisId({ $id: r.story, digest: r.digest }),
      ]),
    );
    const used = new Set();
    if (candidates.length)
      for (const j of await db.list(
        "fullResearch",
        { sourceHash: [...new Set(candidates.map((r) => r.sourceHash))] },
        1000,
      ))
        used.add(j.sourceHash);
    for (const r of page) {
      if (jobs.has(r.$id)) continue;
      const normalized = articleURL(r.url, r.host);
      const identity = normalized ? new URL(normalized) : null;
      identity?.searchParams.sort();
      let reason = r.reason;
      if (reason === "Eligible") {
        const g = byHost.get(r.host),
          p = policies.get(policyId(r.host, r.revision)),
          s = stories.get(r.story);
        if (
          !identity ||
          !validGrant(g, now) ||
          !covers(g, r.url, exact.get(policyId(r.host, r.revision))) ||
          !p ||
          p.state !== g.state ||
          p.authority !== g.authority ||
          p.host !== g.host ||
          p.revision !== g.revision ||
          p.expires !== g.expires ||
          !purposes.every((use) => p.purposes.split(",").includes(use)) ||
          (p.basis !== "Agreement" &&
            p.basis !== decisions.get(r.$id)?.license) ||
          g.revision !== r.revision ||
          !bound(r, decisions.get(r.$id), credits.get(r.$id))
        )
          reason = "Permission missing or expired";
        else if (
          !(
            now - Date.parse(r.checked) >= 0 &&
            now - Date.parse(r.checked) < day
          ) ||
          !s ||
          fullId(s) !== r.$id ||
          storyDigest(s) !== s.digest ||
          sources.get(s.source)?.state !== "Active"
        )
          reason = "Stale";
        else if (
          conflicts(hints.get(r.story), r.digest, decisions.get(r.$id)?.license)
        )
          reason = "Feed licence conflict";
        else if (
          cache.get(cacheKey(r.url, r.digest))?.digest !== r.sourceHash ||
          sha(cache.get(cacheKey(r.url, r.digest)).content) !== r.sourceHash
        )
          reason = "Cache missing";
        else if (
          charges.has(r.$id) ||
          charges.get(analysisId(s))?.state === "Reserved"
        )
          reason = "Charge held";
        else if (
          urls.has(identity.href) ||
          hashes.has(r.sourceHash) ||
          used.has(r.sourceHash)
        )
          reason = "Duplicate";
        else {
          urls.add(identity.href);
          ready.push({
            ...s,
            url: r.url,
            reviewBinding: key(r.url, r.sourceHash, r.revision, r.scope),
          });
          hashes.add(r.sourceHash);
          covered.add(s.country);
        }
      }
      counts[reason] = (counts[reason] || 0) + 1;
    }
    after = page.length === 100 ? page.at(-1).$id : null;
  } while (after);
  return { counts, ready, covered: covered.size };
}
