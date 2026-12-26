# Phase 49.10 · Publisher review and unpaid previews

The 26 December preview claimed five slots. One historical hold, one indirect link and three unsupported declarations left no eligible originals. These are historical outcomes. The release does not reinterpret prior decisions, change rights or clear charges.

## Controls

- **DECL-4910** recognizes exact Creative Commons deed variants, article JSON-LD licence objects and licence properties scoped to a single schema.org article. Generic site badges cannot grant rights. Preserve author and title checks for CC BY 3.0, notices, third-party exceptions, conflicting signals, restrictive directives and all eight permitted uses.
- **LINK-4910** checks exact publisher hosts, explicit target consistency and approved direct stories in the current and adjacent preview pages. A normalized headline of at least 24 characters can connect a country feed to a GLOBAL original within 48 hours. Geographic scope remains unchanged. Ambiguous matches fail closed. No opaque URL decoding or page scripts.
- **DEDUP-4910** records a per-run publisher URL claim in the same transaction as each slot. Known tracking parameters and fragments are removed, and query names are sorted. Known aliases cannot take another slot after a restart. Different URLs that only prove identical after retrieval can still consume checks. Content hashes and freshness checks still apply.
- **HOLDS-4910** excludes known reserved excerpts and charged originals before allocation, including matched publisher records. No holds are released. Recheck after allocation. A failure or new hold after claiming consumes the slot. A fully excluded pool can exhaust with zero reads.
- **LEADS-4910** combines up to 250 supported feed signals and 100 recent article checks. Feed-level hints can supplement missing item declarations. Active sources, current digests and matching publisher links are required. An excluded page can identify a publisher for manual review without counting as a usable link. No new host is approved automatically.
- **GUIDE-4910** explains skipped candidates, claimed outcomes and article decisions in Original research. Skips are grouped separately under Preview quality. A historical run has no retroactive skip counts. Verify ownership and exact terms before any new authorization.

## Rollout

Create and verify an encrypted backup before applying additive Appwrite schema v33. The new private previewFilters table stores run, host, story identifier, outcome and UTC check time. It stores no article text. Verify 98 tables, 685 columns, 193 indexes and both storage buckets. Deploy the website and then the private AU55 worker from the same revision. No new environment variables are needed. Keep the existing approved host, preview mode, publisher delay and paid AI off. A new build and screening scope require fresh authorization. No run starts automatically.

Use Administration → Research Director → Original research → Reload batch. Compare Skipped before allocation, Preview quality, Recent article rights decisions and Open licence leads. Review outstanding charges separately. A temporary retrieval grant still cannot authorize private article caching or AI processing. A five-check preview cannot authorize a paid benchmark.

## Verification

Run `pnpm test:help` and `pnpm qa`. The regression fixtures in `tests/phase4910.test.mjs` use simulated publishers and an in-memory database. No live article retrieval or paid model call is needed.
