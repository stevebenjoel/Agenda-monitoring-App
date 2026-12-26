# Phase 49.11 — Research permissions and candidate review

## Rollout

Back up and verify the existing v33 database before applying additive v34. Check 99 tables, 690 columns, 194 indexes and two buckets. The only addition is private rightsEvidence, keyed by the existing host and policy revision ID. It records coverage and administrator notes. The corresponding rightsPolicies row retains the decision, reviewer, authority, expiry, basis and permitted uses. No prior revision is rewritten. Missing historical notes remain unknown.

Deploy the website and then the AU55 worker from the same commit. No new variables are needed. Keep paid AI off and the worker in preview mode. The new scope invalidates earlier screening for admission. No preview, rights expansion, benchmark or billing change is automatic.

## Administration → Research Director → Original research

1. **TERMS-4911** — In Publisher permissions choose individual articles, Publisher policy or Agreement. Publisher policy requires a public terms page on the exact host. A matching badge produces Publisher policy review and remains excluded. Only use Agreement with documented host-wide rights. Never infer permission from a domain or a link.
2. **EXCEPT-4911** — Review Recent article rights decisions for guest contributions, syndicated or third-party material and restrictive notices. Text and metadata checks are heuristic. Inspect ownership, credit and exceptions manually. A supported article declaration still needs all eight uses and applicable attribution.
3. **SOURCES-4911** — Priority sources merges current reviewed primary records, institutional matches on the discovery page and licence leads with candidate links. It ranks up to twenty hosts. Open licence leads still shows excluded publishers. No new host is contacted or approved.
4. **META-4911** — Metadata signals screens the latest 100 stored news items on reload. It requires direct same-host active feeds and current discovery and metadata rights. It excludes stale digests, held jobs and conflicting rights. Up to ten local topic and goal leads are shown without saved text, remote reads, scoring, AI calls or publication.
5. **NOTES-4911** — Record attribution and exclusions (8–400 characters each) on each new decision. Keep secrets and personal details out. Review the latest 50 revisions in Permission history. Revoke remains available without new notes. Saving a request sends no correspondence.
6. **FIVE-4911** — Reload batch to inspect Candidate shortlist. Eligible checks need fresh rights, matching cache and unique URLs and content hashes. Changes to selected jobs, URLs, content, scope or permission revisions require a new review. Administrator approval is separate from paid activation. All existing economy, provider, module, pilot, reservation and budget gates still apply.

Run pnpm test:help and pnpm qa with simulated publishers and providers. No live processing is needed.
