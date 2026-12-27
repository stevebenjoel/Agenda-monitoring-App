import { permittedURL } from "./publication-scope.mjs";
import { key, iso } from "./spending.mjs";
import { fullId, analysisId, storyDigest } from "./news-projects.mjs";
import { permits } from "./news-analysis.mjs";
import { localLink, validGrant, grantId } from "./preflight-news.mjs";
import { policyId, permitsRead } from "./article-rights.mjs";

export const exclusions = [
  "Publication excluded",
  "Charge held",
  "Duplicate",
  "Conflicting link",
  "Source changed",
  "Permission unavailable",
  "Feed licence conflict",
];
function identity(url) {
  const u = new URL(url);
  u.searchParams.sort();
  return u.href;
}
// Runs use distinct keys. A claimed URL stays taken after restart, failure or interruption.
// Never store the story text or clear a charge. Read all gates inside the slot transaction.
export async function filterPreview(t, run, cfg, s, host, now) {
  const job = fullId(s),
    skipId = key("exclude", run.token, job);
  const data = { run: run.token, host, story: s.$id, checked: iso(now) };
  if (await t.get("previewFilters", skipId)) return false;
  async function skip(outcome) {
    await t.add("previewFilters", skipId, { ...data, outcome });
    return false;
  }
  const current = await t.get("newsStories", s.$id);
  if (
    !current ||
    fullId(current) !== job ||
    storyDigest(current) !== s.digest ||
    current.country !== s.country ||
    current.source !== s.source ||
    !permits(cfg, await t.get("newsSources", s.source))
  )
    return skip("Source changed");
  const grant = await t.get("publisherRights", grantId(host));
  if (!cfg.articleHosts.has(host) || !validGrant(grant, now))
    return skip("Permission unavailable");
  const policy = await t.get("rightsPolicies", policyId(host, grant.revision));
  if (
    !permitsRead(policy) ||
    policy.host !== host ||
    policy.state !== grant.state ||
    policy.authority !== grant.authority ||
    policy.expires !== grant.expires ||
    policy.revision !== grant.revision
  )
    return skip("Permission unavailable");
  async function held(story) {
    return (
      (await t.get("charges", analysisId(story)))?.state === "Reserved" ||
      !!(await t.get("charges", fullId(story)))
    );
  }
  if (await held(s)) return skip("Charge held");
  if (await t.get("fullResearch", job)) return skip("Duplicate");
  const hint = await t.get("feedLicences", s.$id);
  const fresh = hint?.digest === s.digest && hint.host === host;
  if (fresh && ["Conflicting", "Restricted"].includes(hint.license))
    return skip("Feed licence conflict");
  const link = localLink(
    s,
    { ...cfg, canonical: fresh ? hint.direct : null },
    host,
  );
  if (link.blocked) return skip("Conflicting link");
  if (!(await permittedURL(t, grant, link.url)))
    return skip("Publication excluded");
  const url = identity(link.url || s.url);
  const id = key("preview-url", run.token, url);
  if (await t.get("previewFilters", id)) return skip("Duplicate");
  // An indirect story must not be used to bypass the publisher story's hold.
  if (link.url) {
    const aliases = new Map(
      (cfg.related || [])
        .filter((other) => identity(other.url) === url)
        .map((other) => [other.$id, other]),
    );
    // Feed rows use (country, URL) as their identity. Also check the direct
    // country and GLOBAL rows even if the current page only contains an alias.
    for (const country of new Set([s.country, "GLOBAL"])) {
      const ref = key(country, link.url);
      if (ref === s.$id || aliases.has(ref)) continue;
      const other = await t.get("newsStories", ref);
      if (other) aliases.set(ref, other);
    }
    for (const direct of aliases.values()) {
      if (direct.$id === s.$id || identity(direct.url) !== url) continue;
      const latest = await t.get("newsStories", direct.$id);
      if (
        !latest ||
        latest.digest !== direct.digest ||
        storyDigest(latest) !== direct.digest ||
        !permits(cfg, await t.get("newsSources", latest.source))
      )
        return skip("Source changed");
      if (await held(latest)) return skip("Charge held");
      if (await t.get("fullResearch", fullId(latest))) return skip("Duplicate");
      const originalHint = await t.get("feedLicences", latest.$id);
      if (
        originalHint?.digest === latest.digest &&
        ["Restricted", "Conflicting"].includes(originalHint.license)
      )
        return skip("Feed licence conflict");
    }
  }
  await t.add("previewFilters", id, { ...data, outcome: "Claimed" });
  return true;
}
export async function skipped(db, token) {
  const counts = await Promise.all(
    exclusions.map(async (outcome) => [
      outcome,
      await db.count("previewFilters", { run: token, outcome }),
    ]),
  );
  return Object.fromEntries(counts.filter(([, n]) => n));
}
