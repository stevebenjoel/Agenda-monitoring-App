# Hosted publications · Phase 17

Open **/library** for search, geography and topic filters, individual report links and downloads. With blank settings the preview serves one illustrative Africa edition using the bundled World Bank data. Hosted catalogues start empty. No live variables or new secret names are needed for development.

## Prepare and release

1. In **Administration → Publications** (/admin/publications) a verified researcher, editor or administrator with MFA selects a geography, one to three distinct [registry indicators](INDICATOR_RESEARCH.md) and two different observation years from 2000 onward. The three-series access digest uses the 2015–2024 archive. Each selected indicator needs a comparable end-year observation for the selected geography. The server generates the text, numbers, provenance and version. Private mission narratives, inbox contents and institutional submissions are excluded.
2. Select **Generate draft**. The worker processes queued editions, generates the PDF and PPTX, and saves them privately. Refresh editions or check the inbox for review readiness. A failed rendering is retried up to three total attempts. After checking storage and worker logs, retry a failed edition or cancel it as the author.
3. A different editor or administrator opens the edition, compares the figures with the cited sources and checks the downloads. Record a reason, confirm the checks and publish or reject. The gateway verifies the stored file hashes before publication. Reasons and account IDs stay private.
4. Reusing the same geography, topic and period creates a new edition. Releasing it replaces the previous public version in one transaction. A reviewer can withdraw a public report immediately. Direct links and new download requests for replaced and withdrawn editions become unavailable. Previously downloaded copies cannot be recalled.
5. Optionally queue a follow-up draft daily, weekly, monthly, quarterly or annually. The schedule starts after approval and uses the [08:00 UTC calendar](HOSTED_NOTIFICATIONS.md). It preserves the selected period and topic. A new draft uses the snapshot installed at generation time. The statistics may stay unchanged across editions. Each edition requires fresh approval to continue. The author or editor can stop the next scheduled draft without withdrawing the published report.

## Formats and interpretation

### Phase 41 registry editions

All 827 series are available for selection. The [bundled release](INDICATORS.md) contains observations for 822. The five donor-side aid series require a worker update with applicable observations before they can appear in a report. For example, choose Nigeria, 2015–2024, population (`SP.POP.TOTL`) and national human rights institutions (`SG_NHR_CMPLNC`). Selecting the same codes in the same order, geography and period identifies the next edition. Each scheduled draft refreshes each series independently. If data become insufficient the worker defers the draft to the next interval and retains the public edition. Regional and continental reports exclude comparisons across incompatible local currencies.

Each series has a separate PDF summary and annual observations page, an editable presentation slide and a section in the public reader. The library topic filter matches any code in the edition. The report keeps each measure in its original units. The three-series limit keeps a complete edition in the existing 9,000-character Appwrite record. Shorten the range if the stored report exceeds that limit.

CSV exports include one row per series and year, with annual coverage, goal, aspiration, context flag, provider, origin, status and source hash. Changes, paired observations and any eligible projection and test error appear on the endpoint row. JSON preserves full precision and all frozen series. Verify its exact downloaded bytes against the edition fingerprint. Use the [licensed API](HOSTED_DEVELOPER.md#phase-41-registry-access) for current member-level values. Phase 41 requires no new Coolify variables or database migrations.

### Original access digest
- The following chart and coverage-gap descriptions apply to the access digest.
- HTML includes annual charts, accessible observation tables, coverage, methods, citations and a SHA-256 fingerprint of the JSON download.
- PDFKit generates a two-page A4 summary with annual levels and source links. PptxGenJS writes a widescreen presentation with editable charts and embedded workbooks. Incomplete series use editable tables so missing observations cannot be mistaken for zero.
- CSV contains annual rows with source metadata. Endpoint rows also give the change, reporting pairs and gap. Empty numeric fields indicate missing or inapplicable values. JSON preserves the snapshot, definitions and source hashes at full precision.
- The finding highlights the largest absolute available change. Regional and continental levels use unweighted medians. Matched changes use countries reporting in both endpoint years. Display values are rounded to one decimal. Reports cannot establish institutional impact.
- Public editions are in English. The [private subscription workflow](HOSTED_NOTIFICATIONS.md) continues to provide multilingual statistical summaries.

## Staging after domain setup

Follow the [gateway runbook](APPWRITE_COOLIFY.md) for backups and schema v11. The new publications table records immutable snapshot data, versioned decisions and file references. The separate private **intelligence-exports** bucket accepts PDF and PPTX files up to 5,000,000 bytes. The existing APPWRITE_BUCKET_ID must remain a distinct text evidence bucket. Both policies are checked at readiness. Keep bucket and file permissions empty.

Use the same image for the gateway and [worker](HOSTED_RESEARCH.md). Grant worker bucket inspection and file creation and removal capabilities for publication rendering and partial upload cleanup. The gateway needs bucket inspection and file reads for publication review and download. Verify actual key scopes in isolated staging. Never expose server keys in browser configuration.

Run `pnpm schema:plan`, `pnpm test`, `pnpm build`, `pnpm test:deployment` and `pnpm test:browser`. Offline checks use simulated storage. In staging verify private bucket access, antivirus processing, concurrent workers, an interrupted upload, independent review, opening the files in supported document readers, replacement and withdrawal. Audit orphaned private objects after worker interruptions. Reconcile them with all publication manifests before applying a retention policy.

For rollback pause processing, stop workers and restrict public traffic. Preserve both buckets, publication rows and decision events. Roll back gateway and worker together. Earlier versions do not enforce these publication states or serve the library.
