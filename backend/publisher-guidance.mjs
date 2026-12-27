// Fixed operator guidance. No publisher-supplied markup or automatic approvals.
const guidance = {
  "Publication excluded":
    "Compare the resolved URL with the current list under Permission history. Unlisted works remain blocked.",
  "Charge held":
    "Review the original charge in News reservations. Keep unresolved holds and avoid replay.",
  Duplicate:
    "Compare the existing story and publisher URL. Use a distinct article for another sample.",
  "Conflicting link":
    "Compare publisher metadata and destination URLs. Find one unambiguous direct source.",
  "Source changed": "Check the current source status and latest feed revision.",
  "Permission unavailable":
    "Review the host, current permission revision and retrieval scope.",
  "Feed licence conflict":
    "Reconcile the original feed and page declarations before another check.",
  "Publisher policy review":
    "A documented publisher policy matches the site badge. Verify article coverage and exceptions separately before reuse.",
  "Site licence only":
    "A general licence link cannot establish article rights. Request an article-specific declaration.",
  "Licence mismatch":
    "Compare the exact article licence and version with the recorded publisher basis.",
  "Unsupported licence":
    "Verify the licence URL, article metadata and approved basis. A site footer alone is insufficient.",
  "Attribution incomplete":
    "Confirm a single article title and all credited authors. Preserve the original notices.",
  "Missing licence":
    "Find an explicit article licence or a documented agreement covering this work.",
  "Restricted licence":
    "Check use restrictions and publisher directives. Exclude restricted material.",
  "Conflicting licences": "Ask the publisher which terms govern this article.",
  "Third-party exception":
    "Confirm ownership and obtain separate rights for third-party content.",
  "Purpose restricted":
    "Check missing uses in Publisher permissions. Temporary access cannot authorize caching or AI.",
  "Unresolved link":
    "Locate a direct article on the approved host. Do not follow an unverified redirect.",
  "Host disabled": "Check the worker’s approved article hosts.",
  "Publisher unknown": "Confirm the publisher in the source feed.",
  "Retrieval restricted":
    "Verify the current publisher policy allows retrieval.",
  "Permission missing or expired":
    "Review the publisher permission and its expiry.",
  "Inactive or changed":
    "Review source status, story revision and screening age.",
  "Article too large":
    "Use a shorter complete source within the extraction limit.",
  "Local review": "Review development relevance against the original source.",
  "Publisher delay": "Respect the configured delay before the next check.",
  Retry: "Check availability and wait for the retry interval.",
  Unavailable: "Review accessibility and extraction limits with the publisher.",
  Pending:
    "Reload batch after the worker finishes. Do not repeat an in-flight request.",
  Eligible:
    "Check credits, reporting context and freshness before separate paid authorization.",
  "Cache missing":
    "Recheck publisher rights and obtain a fresh authorized preview.",
};
export function publisherGuidance(runs, reasons, decisions) {
  const keys = new Set([
    ...Object.keys(runs.skipped || {}),
    ...Object.keys(reasons),
    ...(runs.samples || []).map((s) => s.outcome),
    ...decisions.map((d) => d.reason),
  ]);
  return Object.fromEntries(
    [...keys].map((k) => [
      k,
      Object.hasOwn(guidance, k)
        ? guidance[k]
        : "Review the source and current permissions before proceeding.",
    ]),
  );
}
