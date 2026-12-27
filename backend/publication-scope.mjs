import { cleanUrl } from "./feeds.mjs";
import { policyId } from "./article-rights.mjs";
import { Failure } from "./administration.mjs";

export const scoped = (g) =>
  g?.state === "Scoped" || g?.state === "Publication";
export function publicationList(x, grant) {
  const urls =
    typeof x.publications === "string"
      ? x.publications
          .trim()
          .split(/\r?\n/)
          .map((s) => s.trim())
      : [];
  if (x.coverage !== "Publication") {
    if (urls.some(Boolean))
      throw new Failure(
        422,
        "Select Exact publications to restrict access to listed URLs.",
      );
    return;
  }
  if (
    !urls.length ||
    urls.length > 5 ||
    new Set(urls).size !== urls.length ||
    urls.some(
      (url) =>
        !url ||
        url.length > 512 ||
        cleanUrl(url) !== url ||
        new URL(url).hostname !== grant.host ||
        new URL(url).pathname === "/" ||
        url.includes("?"),
    )
  )
    throw new Failure(
      422,
      "List one to five different exact HTTPS publication URLs on this host without queries or fragments.",
    );
  return { host: grant.host, revision: grant.revision, urls: urls.join("\n") };
}
export function covers(g, url, record) {
  if (g?.state !== "Publication") return g?.state === "Scoped";
  return (
    record?.host === g.host &&
    record.revision === g.revision &&
    !!url &&
    typeof record.urls === "string" &&
    record.urls.split("\n").includes(url)
  );
}
export async function permittedURL(db, g, url) {
  return covers(
    g,
    url,
    g?.state === "Publication"
      ? await db.get("publicationScopes", policyId(g.host, g.revision))
      : null,
  );
}
