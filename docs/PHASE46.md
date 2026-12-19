# Phase 46 · Statistical recovery and verified intelligence

Deploy the web application and private AU55 worker from the same revision using the [Phase 45 setup](PHASE45.md). The current 70-table installation needs no migration. Keep the worker private. Existing source approvals, spending ceilings and publication decisions remain in force.

## Recover World Bank observations

The AU55 profile starts a shared download when the World Bank endpoints fail validation, time out or return an older release. On restart, existing World Bank retries can trigger the download immediately. Allow outbound HTTPS to `databankfiles.worldbank.org` as well as the existing API hosts. The [official bulk ZIP](https://databankfiles.worldbank.org/public/ddpext_download/WDI_CSV.zip) is roughly 284 MB for the December release. Run one worker to avoid repeated transfers across replicas.

The worker streams the CSV without extracting files to disk. A broken transfer may resume up to four times if the server returns the exact byte range, entity tag and modification date. Checks include archive size, CRC, release date, the bundled SHA-256 for the same release, all 819 registered WDI codes, 54 reporting geographies per series, duplicate rows and value bounds. Failed validation discards the transfer. Missing values stay missing.

The archive stays in worker memory for reuse for 24 hours. A worker restart clears that cache. UN jobs continue during transfer. A fresh archive prioritizes previously failed WDI jobs and preserves existing leases. The worker still starts at most one indicator job every 15 seconds. It needs at least 3.5 hours to process the full catalogue. Failed archive checks wait 30 minutes, then double up to six hours. Series retries use exponential backoff with a small per-code delay capped at the configured interval. An earlier validated archive cannot replace a newer dated worker release.

1. Open **Administration → Research Director → Operations**. Look for World Bank API, Downloading archive, Bulk with a date, or Archive retry pending. Check the heartbeat timestamp.
2. Run `node backend/worker.mjs --status` inside the worker container. Compare current and retry counts over time. Inspect worker logs for transport, provider validation or older API release warnings.
3. In **Indicators**, inspect Refresh source, release date, earliest retry time and observation year. A worker refresh may confirm unchanged observations.

## Enable multilingual processing

Leave AI disabled until the operator has authorized source processing, model rates and spending limits. Follow [News analysis](NEWS_ANALYSIS.md) to configure worker credentials and the shared cost controls. Review syndication rights before sending any excerpt to a model. Never set the news AI host list to every collection host without checking permissions.

- Enable `ARD_AI_ENABLED=true` and `ARD_NEWS_AI_ENABLED=true` only on the worker. Set `ARD_NEWS_AI_HOSTS` to the approved subset of collected feed hosts. Confirm the paid AI control in **Operations**. This control affects other AI tasks too.
- Choose `ARD_NEWS_TRANSLATION=auto` for country-based output or a fixed `en`, `fr`, `pt`, `sw` or `ar`. English is always available. The automatic choice uses the feed country as an editorial preference, independent of the detected source language.
- Set `ARD_NEWS_BACKLOG=true` only if earlier leads may also be processed. The worker scans up to 20 stories a minute, then waits six hours between complete sweeps. Existing jobs are skipped for the same story digest. Turning off the sweep stops new historical queuing. Disable News AI to stop processing queued tasks. A model request already in progress may finish.
- Inspect **News & sources → News inbox**. Compare stored excerpts with original quotations, quantities and translations. Drafts can be rejected or interrupted. Reconcile unresolved reservations before authorizing additional spend.

## Corroboration and publication

Every minute the news worker scans a page of up to 15 indexed findings and rechecks the corresponding projects against active reports, source ratings, ownership, copied text, period and conflict decisions. The next heartbeat reports the latest batch in Operations. A project may appear on several pages. Counts describe one batch, never a continental total.

Exact translated counts can match within a project, claim type and reporting period. Quotes stay in the original language. Distinct units, ambiguous quantities and conflicting accounts need review. Staff must assess publisher independence, review reported measurements and confirm the benchmark and release rights. A second reviewer must approve the current bulletin. The worker processes up to five queued releases per tick and revalidates evidence in the publication transaction.

**Intelligence → Research bulletins → Verified intelligence RSS** exposes `/api/intelligence.xml`. Its contents are regenerated from current independently released indicators. Headlines remain separate at `/api/headlines.xml`. No private article excerpts, AI drafts, staff notes or unpublished scores enter the new feed. Withdrawals and stale evidence remove bulletins from new responses. External feed readers may retain earlier copies.
