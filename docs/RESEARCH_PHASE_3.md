# Phase 3 · Local intelligence

## Walkthrough

1. Open Source discovery. The scheduled worker starts from a fictional directory. A link in that directory places the programme finance ledger in Pending. The separate reference list ranks documented AU, World Bank and WHO references by unresolved missions. These recommendations never grant access.
2. Select the ledger, enter a reason and allow local processing. The next scan discovers the bulletin, creates a follow-up topic mission and records a funder for the Riverlink project. Repeated scans of the same edition are idempotent. Pausing discovery does not stop existing missions.
3. Open Institutions. Riverlight Networks and Riverlight Network are intentionally similar fictional names with different IDs. They remain separate unless an operator records a merge. Separate them again to reverse the decision. Confirming an identity does not validate the institution's work.
4. Allow the field bulletin. Compare the reported stages of Riverlink. The disagreement remains visible and the project is counted once. Block the bulletin to remove its content from the active graph. The stored edition remains available for restoration if permission returns.
5. Open Knowledge graph, select a project, then choose Goal 10 as the path destination. The shortest path can traverse either direction. Read the arrows and evidence under the diagram for each step. A mission concerns the project's topic. Its regional figures must never be attributed to the institution. A proposed goal is a research hypothesis.

## Optional synthetic feed

Use Stage local JSON for one document, or put an array of documents in the ignored .local/discovery.json file. Use distinct source URLs for the two channels. Only fictional examples are allowed. No web requests are issued by this scanner.

```json
{
  "url": "https://demo.example/brief",
  "title": "Sample education bulletin",
  "published": "2026-12-01",
  "references": ["https://demo.example/annex"],
  "entries": [{
    "country": "EGY",
    "registry": "LAB-42",
    "name": "Example Learning Society",
    "type": "Nonprofit",
    "projectId": "DEMO-42",
    "project": "Example school pilot",
    "stage": "Planned",
    "topic": "School connectivity",
    "role": "Partners on"
  }]
}
```

Use one of the six existing catalog topics and a supported pilot country. Validation in research/discovery.mjs enumerates the allowed organization types, roles and stages. Limit each document to 20 entries and eight references. The local file permits 20 documents and 64 KiB. The operator endpoint accepts 4096 characters per request. A new source always awaits a decision. Replace a document with a later publication date for a revision. Invalid batches roll back and retry with exponential delay up to one hour.

## Implementation and limits

- The worker checks the hourly schedule inside the existing SQLite write transaction mechanism. The discovery table retains schedule state, versions, SHA-256 digests of normalized documents, source decisions and identity history. Hourly processing requires a running worker or local preview. Missed intervals coalesce into one scan. The browser is optional.
- POST /api/intelligence accepts scan, pause, resume, import, allow, block, review, reject, reopen, merge and undo. Decisions require reasons. GET /api/state includes the internal projection. This single-operator development service has no multi-user permissions.
- Registry IDs and project IDs are scoped to country. Name similarity suggests matches only within country and type. Merges redirect the derived view and retain original rows. Current allowed versions determine graph membership. Publication and retrieval timestamps are distinct. Edge state describes attribution or mapping review, not a confidence score.
- The worker uses the publication year and region to trigger one research mission per topic and scope per edition. A repeated edition does not requeue. National references are recommendations only. No open-web crawling, automated external onboarding, public profiles, live graph database or production integrations are enabled. Real-source authorization, external identity checks, semantic search, data retention policy and multi-user governance remain pending.
- Tests in tests/intelligence.test.mjs cover authorization, version order, retries, restart, staging, duplicate review, reversible merging, conflict retention and edge integrity. tests/browser.mjs exercises source decisions, identity review, graph paths and citations at desktop and mobile widths.
