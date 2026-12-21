# Phase 48 · Citizen interpretation and coverage

This increment implements the first public interpretation workflow in the [Monitor 2.0 strategy](MONITOR_2_STRATEGY.md). The [original acceptance register](PHASE48_REVIEW.md) remains open for manual review, operational sign-off and expansion.

## A · Production audit

Read-only sample on 21 December 2026, approximately 20:54–20:56 UTC. The public deployment reported ready. The public site API returned no directory records. The dispatch feed had no news. The registry exposed 827 codes. Sequential reads can differ as the worker continues processing. Counts by analysis state include multiple versions of a story.

| Measure | Observation |
|---|---|
| Collection | Live and unpaused. 56 RSS and 2 Atom feeds healthy across 55 country scopes. Five successful Tavily sources. 381 pending sources. |
| Analysis | 3,088 stories. 2,993 queued jobs, 137 drafts, 191 rejected, 27 blocked, 5 interrupted. Oldest queued job about 56 hours old. The daily call limit deferred analysis until 22 December 00:00 UTC. |
| Verification | 47 indexed findings linked to 46 case IDs. Latest worker batch scanned 13 cases, with 12 claims withheld for missing reporting periods, zero supported and zero conflicts. This is a batch, not an assessment of every case. |
| Directory | Zero project leads, verified leads, project registry rows, institutional registry rows, public source releases or queued/public editorial selections. No eligible public projects or institutions. |
| Statistics | 814 WDI and 8 UN current. Five WDI jobs without observations. Zero retries and zero unknown jobs. The deep check verified 822 stored series containing 680,050 observations, with no flagged series. The bundled observation count overlaps the stored data. |

**Diagnosis.** News case indexing does not create verified project leads. The [public project query](../backend/public.mjs) requires a released, active, independently reviewed source with a matching digest and supported metric. [Institution profiles](../backend/participation.mjs) derive from a qualifying project or an institution-linked published bulletin. The empty upstream release tables explain the public result. There is no evidence that clearing a browser cache or raising AI spending would resolve it.

In the private worker container, run `node backend/visibility.mjs` for aggregate counts and `node backend/worker.mjs --audit-indicators` for the heavier integrity check. The visibility command samples up to 5,001 findings and queued jobs and labels partial results. It reads no account credentials from user files. Use the existing worker environment. Keep diagnostics private. These commands have no write operations.

**Operator follow-up.** In Research Director → News & sources, inspect the rejected and blocked job reasons and the original texts for the withheld cases. Establish the actual reporting period, publisher identity and independent evidence. A publication date alone cannot prove a measurement period. Review the original source and request independent release through the applicable project or bulletin workflow. Recheck the API and directory after approval. Phase 49 should join reviewed news identities to passports while preserving approval boundaries. No production record was promoted or retried by this audit.

## B · Definitions and pilot

The [AU goals table](https://au.int/en/agenda2063/goals) and [Second Ten-Year Implementation Plan, printed page 8](https://au.int/sites/default/files/documents/Agenda%202063%20STYIP%20Feb%202024%20Launch%20Version.pdf#page=10) underpin the existing seven aspirations, twenty goals and seven Moonshot summaries. The register derives its editorial disposition, source and ordering policy from the same catalogue as the Atlas. Source permissions require review before reuse.

The historical [Nigeria National Development Plan, Volume I, page 88](https://nigeriareposit.nln.gov.ng/server/api/core/bitstreams/5369c439-89fc-4144-a718-650c7f43f465/content#page=88) lists population electricity access with a 55.4% baseline and 75% projection. This does not establish delivery. Household access and population access have different denominators. The sparse comparison uses Western Sahara for the WDI series and leaves missing observations unknown. No operating ministry mandate is inferred from a historical citation.

Edit [the versioned configuration](../src/mandates.json) via reviewed changes. Keep institution keys stable, assign each goal to one primary sector, bump the version when changing mappings and retain past versions in Git. Validate source links and document dates before adding plans. This is a configuration file, not an administrative editor. Nationwide plan ingestion, editable taxonomies with merge history, and formal independent sign-off remain future work.

## C and D · Interpretation and display

Use `/interpret` or a contextual link. The client resolves the series again and refuses a changed revision. Ranks and gaps use the existing continental calculation. Region filters select comparison peers. Positive and negative percentage differences use percentage points. Simple pasted percentages stay in browser memory. An optional verified-account request sends a validated series, dates, places and analysis mode through the existing metered question queue. The model can only select observed levels or changes. Narration and arithmetic use local code. No free-form AI processing of pasted documents is enabled.

Citizen and Professional share authorization and data. Core controls and interpretation support English, French, Portuguese, Swahili and Arabic. Source labels and several advanced explanations remain in English. Read Aloud depends on available device voices. Test the two pilot cases with fluent reviewers before making language-quality claims.

## Verification record

The local production build, offline preflight, gateway and browser workflows passed. The automated suite passed 265 tests. The public suite passed 42 accessibility scans and 84 viewport checks, including pasted comparisons and Arabic display. The hosted simulation passed 80 scans and 160 viewport checks. The help check covered 44 pairs. The public suite opened all six new topic IDs in both help sections. Traceability reconciled 98 implementation records against 215 baseline requirements and ten strategic modules.

The browser used local English voices. Voice availability for other languages and independent linguistic review remain unverified. Test doubles exercised metered selection. No paid model request was made by the test suite. The existing production worker was read for the operational sample above. New website and worker code await deployment. The build emitted non-fatal module directive warnings from lucide-react.

## Release

Deploy the same revision to web and worker to pick up interpretation mode selection. No new environment variable, dependency, schema migration, spending change or production data write is required. Roll back by redeploying the previous images. Run `pnpm test:help` and `pnpm qa`. Review the linked FAQ and documentation topics and check the worker report after deployment. Provider calls in automated tests use simulated responses.
