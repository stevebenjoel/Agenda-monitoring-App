import { parse } from "parse5";
import { key, iso } from "./spending.mjs";
import { Failure } from "./administration.mjs";
export const purposes = [
  "discovery",
  "metadata",
  "retrieval",
  "cache",
  "AI",
  "translation",
  "commercial",
  "republication",
];
export const policyId = (host, revision) => key("rights-v2", host, revision);
export const reasons = [
  "Feed licence conflict",
  "Attribution incomplete",
  "Retrieval restricted",
  "Missing licence",
  "Conflicting licences",
  "Restricted licence",
  "Third-party exception",
  "Purpose restricted",
  "Unsupported licence",
];
export function policyFor(x, host, revision) {
  if (
    !["Agreement", ...licenses.values()].includes(x.basis) ||
    !Array.isArray(x.purposes) ||
    x.purposes.length > purposes.length ||
    x.purposes.some((v) => !purposes.includes(v))
  )
    throw new Failure(422, "Select the licence basis and permitted uses.");
  return {
    host,
    revision,
    basis: x.basis,
    purposes: purposes.filter((v) => x.purposes.includes(v)).join(",") || "-",
  };
}
export function permitsRead(p) {
  return (
    p && purposes.slice(0, 3).every((v) => p.purposes.split(",").includes(v))
  );
}
export function licenceHint(url) {
  if (
    /\/by-(nc|nd)|all rights reserved|noncommercial|non-commercial|noai/i.test(
      url,
    )
  )
    return "Restricted";
  return licenses.get(String(url).trim().replace(/\/$/, "")) || "Unverified";
}
const licenses = new Map([
  ["https://creativecommons.org/licenses/by/3.0", "CC BY 3.0"],
  ["https://creativecommons.org/licenses/by/4.0", "CC BY 4.0"],
  ["https://creativecommons.org/licenses/by-sa/4.0", "CC BY-SA 4.0"],
  ["https://creativecommons.org/publicdomain/zero/1.0", "CC0"],
  ["https://creativecommons.org/publicdomain/mark/1.0", "Public Domain Mark"],
  [
    "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3",
    "OGL v3",
  ],
]);
// Page metadata cannot grant network access. Only evaluate it after the operator and administrator gates.
export function decide(body, policy, grant) {
  let exception = false,
    restricted = false;
  const links = new Set();
  let declared = false;
  const names = new Set(),
    titles = new Set(),
    notices = new Set();
  const add = (set, v) => {
    if (typeof v === "string" && v.trim())
      set.add(v.trim().replace(/\s+/g, " "));
  };
  let incomplete = false;
  function walk(n) {
    const a = Object.fromEntries((n.attrs || []).map((v) => [v.name, v.value]));
    if (
      ["link", "a"].includes(n.tagName) &&
      a.rel?.toLowerCase().split(/\s+/).includes("license")
    ) {
      links.add(a.href || "-");
      if (n.tagName === "link" && n.parentNode?.tagName === "head")
        declared = true;
    }
    if (n.tagName === "meta") {
      const field = (a.name || a.property || a.itemprop || "").toLowerCase();
      if (n.parentNode?.tagName === "head") {
        if (field === "author" || field === "dc.creator") add(names, a.content);
        if (field === "og:title" || field === "dc.title")
          add(titles, a.content);
        if (field === "copyright" || field === "dc.rights")
          add(notices, a.content);
      }
      if (
        [
          "license",
          "dc.license",
          "dcterms.license",
          "article:license",
        ].includes(field)
      ) {
        links.add(a.content || "-");
        if (n.parentNode?.tagName === "head") declared = true;
      }
      if (
        /robots|bot/.test(field) &&
        /noai|noarchive|nosnippet|none/i.test(a.content)
      )
        restricted = true;
    }
    if (n.tagName === "script" && a.type === "application/ld+json") {
      try {
        const obj = JSON.parse(n.childNodes[0]?.value);
        for (const item of Array.isArray(obj)
          ? obj
          : Array.isArray(obj?.["@graph"])
            ? obj["@graph"]
            : [obj]) {
          if (
            ["Article", "NewsArticle", "Report", "ScholarlyArticle"].includes(
              item?.["@type"],
            )
          ) {
            add(titles, item.headline || item.name);
            add(notices, item.copyrightNotice);
            for (const a of [item.author ?? []].flat()) {
              const name = typeof a === "string" ? a : a?.name;
              if (typeof name !== "string" || !name.trim()) incomplete = true;
              add(names, name);
            }
          }
          if (
            item?.license &&
            ["Article", "NewsArticle", "Report", "ScholarlyArticle"].includes(
              item["@type"],
            )
          )
            declared = true;
          if (item?.license)
            links.add(typeof item.license === "string" ? item.license : "-");
          if (String(item?.isAccessibleForFree).toLowerCase() === "false")
            restricted = true;
        }
      } catch {
        restricted = true;
      }
    }
    if (n.tagName === "script" || n.tagName === "style") return;
    if (
      n.value &&
      /syndicated|republished (?:from|with)|originally (?:appeared|published) (?:on|by|in)|third[- ]party (?:rights|content)|courtesy of|reproduced with permission|except where (?:noted|indicated)|unless otherwise (?:noted|stated)|tous droits réservés|todos los derechos reservados|todos os direitos reservados|جميع الحقوق محفوظة/i.test(
        n.value,
      )
    )
      exception = true;
    if (
      n.value &&
      /all rights reserved|no (?:ai|reproduction|redistribution)|may not be (?:republished|reproduced)|non[- ]commercial (?:use|only)/i.test(
        n.value,
      )
    )
      restricted = true;
    for (const c of n.childNodes || []) walk(c);
  }
  walk(parse(body));
  const ids = [...new Set([...links].map((v) => v.trim().replace(/\/$/, "")))];
  const license =
    licenses.get(ids[0]) ||
    (!ids.length && policy.basis === "Agreement" ? "Agreement" : "Unverified");
  const evidence = licenses.has(ids[0]) ? ids[0] + "/" : grant.authority;
  let reason = "Eligible";
  if (links.size && !declared) reason = "Unsupported licence";
  else if (exception) reason = "Third-party exception";
  else if (ids.length > 1) reason = "Conflicting licences";
  else if (restricted || /\/by-(?:nc|nd)/i.test(ids[0]))
    reason = "Restricted licence";
  else if (!ids.length && policy.basis !== "Agreement")
    reason = "Missing licence";
  else if (
    license === "Unverified" ||
    (policy.basis !== "Agreement" && policy.basis !== license)
  )
    reason = "Unsupported licence";
  // Shared reports may be translated, distributed and licensed. Do not send partial grants into this pipeline.
  else if (!purposes.every((v) => policy.purposes.split(",").includes(v)))
    reason = "Purpose restricted";
  if (reason === "Eligible" && license === "CC BY 3.0") {
    const author = [...names].join(", "),
      title = [...titles][0],
      notice = [...notices].join(" · ") || "-";
    if (
      incomplete ||
      !author ||
      titles.size !== 1 ||
      author.length > 400 ||
      title.length > 300 ||
      notice.length > 512
    )
      reason = "Attribution incomplete";
    else
      return {
        reason,
        license,
        evidence,
        credit: { title, author, notice, license: evidence },
      };
  }
  return { reason, license, evidence };
}
export async function writeDecision(t, id, info, decision, now) {
  const { host, url, revision, sourceHash } = info;
  const { credit, ...fields } = decision;
  if (credit && fields.reason === "Eligible" && sourceHash !== "-")
    await t[(await t.get("articleCredits", id)) ? "patch" : "add"](
      "articleCredits",
      id,
      { ...credit, url, sourceHash, revision },
    );
  await t[(await t.get("articleRights", id)) ? "patch" : "add"](
    "articleRights",
    id,
    { host, url, revision, sourceHash, checked: iso(now), ...fields },
  );
}
export function bound(check, d, credit) {
  return (
    d?.reason === "Eligible" &&
    (d.license !== "CC BY 3.0" ||
      (!!credit?.author &&
        !!credit.title &&
        credit.url === d.url &&
        credit.sourceHash === d.sourceHash &&
        credit.revision === d.revision &&
        credit.license === d.evidence)) &&
    d.host === check.host &&
    d.url === check.url &&
    d.sourceHash === check.sourceHash &&
    d.sourceHash !== "-" &&
    d.revision === check.revision
  );
}
