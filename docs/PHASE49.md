# Phase 49 • Original research and retrieval

## Operator checklist

Use the corrected v24 schema for provisioning, backup and restore. The legacy Appwrite server rejected the initial 16,000-character inline declaration for `fullResearch.body`. The corrected declaration uses 20,000 characters for off-page storage. The application still checks drafts against 16,000 characters. Keep the v23 backup with its matching recovery code.

- [ ] Record the current web and worker image digests. Pause collection, drain active requests and stop the old worker. In a maintenance window, use the **previous release** and the isolated backup environment to run `pnpm backup`. Set `BACKUP_FILE` to the returned archive name and run `pnpm backup:verify`. Keep the archive, encryption key and recovery instructions separate. Stop on failure.
- [ ] On the new revision with Node 24 and the locked pnpm dependencies, run `pnpm install --frozen-lockfile` and `pnpm schema:plan`. Use a separate provisioning process with APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_DATABASE_ID, APPWRITE_BUCKET_ID and APPWRITE_SCHEMA_KEY. Run `pnpm schema:apply`, then `pnpm schema:check`. Expect v24 with 73 tables. The three additions are fullResearch, researchCache and dataRequests. Keep their rows private. No bucket changes. Never attach the provisioning key to either service.
- [ ] Deploy the same commit to the Dockerfile web and worker targets. Keep existing service credentials separate. Use the v24 revision for subsequent backups and test a restore in isolation. Verify web /health and /ready and run `node backend/runtime-check.mjs worker` in the isolated worker environment. Keep one private AU55 instance with the existing Node /ready check on port 8080.
- [ ] Retain the working collection, provider, translation, quota and pricing variables. Two **new worker-only settings** control original acquisition. Set `ARD_FULL_RESEARCH=pilot` and `ARD_ARTICLE_HOSTS` to a comma-separated list of exact lowercase publisher hostnames authorized for full-text retrieval, private caching and AI processing. Review terms, retention and publisher access before listing any host. No wildcard, scheme, path, redirect or news.google.com. Feed approval alone grants no article rights. Keep ARD_NEWS_AI_HOSTS restricted to approved feeds. Existing Tavily integration can supply direct publisher links within its independent credit cap. Do not add new search keys for this migration.
- [ ] Resume collection and paid processing only under the approved caps. Confirm the heartbeat, worker readiness and Original pilot in Operations. The default `off` keeps the older excerpt workflow. Pilot and backlog modes replace excerpt processing while retaining historical jobs and charges. Never run two versions concurrently.
- [ ] In the worker environment run the read-only commands below. Save time-stamped results privately. Compare two successive snapshots. The checks are sequential, so counts can move.

```sh
node backend/worker.mjs --status
node backend/visibility.mjs
node backend/worker.mjs --audit-indicators
node backend/research-audit.mjs
```

The indicator audit checks stored digests and provider data. Compare editions by code, publisher release, revision and checkpoint. Country totals cover verified worker storage only. A missing series can still have a bundled snapshot. A nonzero exit requires investigating coverage or schedules. The visibility command counts the original excerpt queue separately.

### Pilot and release gates

1. Use Administration → Research Director → Original research. Inspect Pilot by Outcome, country and publisher. The worker alternates country and host groups in discovery pages, preferring approved direct articles. It stops selecting after 100. Check representation across languages, publishers and countries before signing off. One batch cannot guarantee continental coverage.
2. Compare the headline, complete article, exact cited passages, translation, observed dates, location, implementer and goal. English summaries are reading copies. Check limitations against the original. HTML requires a unique readable article or main body. A short, restricted, ambiguous or oversized body, PDF, JS-only page or aggregator may remain unavailable. Extraction cannot prove that a publisher served every paragraph. Check article completeness manually. For a named publisher, a reviewer can supply a checked matching URL before a charge. Never circumvent access controls.
3. Reconcile Held and Interrupted jobs in Operations against provider receipts. Check the prior excerpt charge for Held. Only requeue a checked publisher URL after resolving the previous reservation. An interrupted original remains in history after reconciliation. Never replay uncertain calls or guess a zero charge. Acquisition uses a revision cache and expiring leases, up to three fetch attempts and a content duplicate check. A new article job has a separate versioned charge identity.
4. In Project histories review source independence, syndication, supporting documents, actual reporting period and conflicting claims. For missing or conflicting periods record the evidence and period in the review note. Leave unresolved claims withheld. A publication date alone cannot determine the reporting period. Two independently documented original reports must support the stage and implementer with adequate confidence and context.
5. Confirm the registry IDs, project phase, institution, country and goal-linked indicator. Select Propose verified lead. A different reviewer verifies the pending lead in Evidence. A separate authorized publisher checks release rights and approves publication. Inspect /projects and /institutions against the linked original, paragraph, digest, year, role and stage. Record the live example and its independent reviews. If none qualifies, record zero and keep this acceptance step open. Never publish a test record.
6. Check all 100 outcomes and costs before administrator **Accept pilot**. Enable `ARD_FULL_RESEARCH=backlog` on the worker only after acceptance. Redeploy the worker. Monitor eligibleUnscheduled, Queued, Fetching, Running, Retry, Held and unknown charges to completion. Review unavailable and failed jobs separately. New arrivals can change the totals. No automatic cap expiry exists.
7. Verify a signed-in missing-data check under /indicators and a country record check under /intelligence. Follow Refresh requests and Inbox. A check can resolve from saved results. An absent statistical observation uses official refresh scheduling and preserves the last good edition on failure. Other checks can advance a due approved country feed and watch for public releases for up to 24 hours. They cannot authorize publication or promise a new research report. Verify that guests cannot see private requests.
8. **After confirmed backlog completion**, restore the following settings, redeploy the worker and check the heartbeat and effective limits. Lower caps can pause paid work if current usage already exceeds them. Do not reset ledgers.

```dotenv
ARD_DAILY_CALLS=150
ARD_DAILY_MICRO_USD=1000000
ARD_MONTHLY_MICRO_USD=15000000
ARD_USER_DAILY_MICRO_USD=1000000
ARD_MISSION_MICRO_USD=10000
```

For rollback, pause paid work and collection, drain or reconcile leases, then restore both previous image digests. Retain all additive tables, cache, charges and audit records. Suspend any affected public releases before reverting to a version that cannot interpret their evidence. Do not start an old excerpt processor under temporary high caps.

## Acceptance evidence

The local release checks passed with 273 automated tests, 51 paired help topics, 103 feature records, 215 master requirements and ten strategic modules checked for traceability. The production build and offline preflight passed. Public QA completed 42 accessibility scans and 84 viewport checks. The simulated hosted workflow completed 80 scans and 160 viewport checks, including sign-in, tracked retrieval and the research workspace. Gateway and browser workflows passed. Browser checks used local services. Traceability verifies coverage of the specifications and does not certify that every requirement is complete.

Read-only production sample on 22 December 2026 around 02:32 UTC, before migration. Worker idle with zero reported errors, 514 daily calls. The temporary 10,000 calls and USD 45 daily, monthly and user daily limits remained active with USD 0.01 per mission. No higher allowance is justified by this sample. The latest 500 rejections included 486 malformed JSON responses, eight English number mismatches, five invalid Other project extractions and one translated number mismatch. The 105 blocked jobs reflected changed or ineligible stories. There were 45 interruptions and 46 reservations including work in flight. Preserve reservations pending provider confirmation.

There were 3,181 stories, 82 indexed findings, 81 cases and no verified lead, registered project, institution or public evidence release. 453 of 500 recent links used Google News. Screening withheld 27 claims for missing periods. The statistical schedule showed 822 current, five empty and zero retries. Earlier AI inputs used titles and excerpts. Those results do not count toward original research.

A bounded real OpenRouter interpreter check on saved Nigeria and Ghana electricity observations with an isolated local account returned three valid highlights. The local meter recorded 155 input tokens, 80 output tokens and 126 micro USD at configured rates. This does not establish production account readiness or full-article model accuracy.

| Isolated fixture | Selected | Acquired | Analysed | Validated | Awaiting review | Published | Unavailable | Failed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pilot | 100 | 100 | 100 | 100 | 100 | 0 | 0 | 0 |
| Remaining test backlog | 6 | 6 | 6 | 6 | 6 | 0 | 0 | 0 |

These overlapping stages use metered output for analysed, accepted draft structure for validated and currently visible evidence for published. Failed combines blocked and rejected jobs. Duplicates, uncertain charges and interrupted jobs have separate diagnostics. The synthetic batch exercises scheduling and accounting with deterministic responses from two simulated publishers. It cannot measure real extraction yield. A separate two-source test followed a fictional Tema solar project through verification and release, checked the citation and public identity, then confirmed source suspension hid the record. Other fixtures cover failed acquisition, expired leases, uncertain usage, duplicate content, invalid periods, access separation and notifications.

**Live acceptance remains open.** No production migration, full-source pilot, backlog run or live publication was performed. Capture the same report after deployment and independently review a representative live release. Review real model performance across languages before broadening processing.
