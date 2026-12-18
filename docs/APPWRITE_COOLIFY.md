# Appwrite and Coolify · Phases 9–10 and 22

## Current state

All service values in `.env.example` are blank. No provisioning runs on application startup, during builds or in CI. Nothing here requires a domain to run the offline tests.

| Entry point | Data and trust boundary |
| --- | --- |
| `pnpm dev` or `pnpm preview` | Loopback Vite and the local SQLite simulation on port 5173. The local administrator code applies only here. |
| `pnpm build` then `pnpm start` | Node on port 8080. Blank mode serves the public bundle and returns HTTP 503 for API requests. |
| Coolify with `BACKEND_MODE=appwrite` | Same-origin Node gateway with Appwrite Auth, TablesDB and private Storage. Missing settings stop startup. No SQLite fallback. |

The hosted gateway supports account registration, sign-in, verification and recovery links, email MFA, session revocation, preferences, bookmarks, deletion requests, institutional claims, corrections, private text attachments, reviewed descriptions, role administration, audit events and research intake. The [public directory](HOSTED_PUBLIC.md) shows independently released evidence. Offline examples remain fictional. The [hosted worker](HOSTED_RESEARCH.md) processes research requests in a separate Coolify service. The SQLite simulation and local awards desks remain separate. [Hosted awards](HOSTED_AWARDS.md) stay disabled while AWARDS_SIGNING_KEY is blank.

## Configuration after the domain is ready

Use separate Appwrite projects for staging and production. Use the pinned `node-appwrite` 22.1.3 with Appwrite 1.8.1. Follow the [runtime and worker checklist](APPWRITE_RUNTIME.md) before enabling staging. Register the site hostname, configure password and session policies and test email delivery. See [Appwrite server sessions](https://appwrite.io/docs/products/auth/server-side-rendering), [MFA](https://appwrite.io/docs/products/auth/mfa) and [API key management](https://appwrite.io/docs/advanced/platform/api-keys).

| Runtime variable | Purpose |
| --- | --- |
| `BACKEND_MODE` | Leave blank or set to `offline` until ready. Explicit `appwrite` enables the gateway. |
| `SITE_ORIGIN` | Canonical HTTPS origin with no path. The gateway checks Host and write Origin against this value. |
| `APPWRITE_ENDPOINT` | HTTPS Appwrite API endpoint ending in `/v1`. |
| `APPWRITE_PROJECT_ID` | Project identifier. |
| `APPWRITE_DATABASE_ID` | Dedicated TablesDB database ID, shared with schema commands. |
| `APPWRITE_BUCKET_ID` | Dedicated private bucket ID, shared with schema commands. |
| `APPWRITE_API_KEY` | Runtime secret for session creation, user session revocation, row reads and writes, transactions, bucket policy inspection and file operations. |
| `PRESS_AUTO_PUBLISH`, `PRESS_LANGUAGES`, `PRESS_MASTODON_URL`, `PRESS_MASTODON_SECRET`, `PRESS_MEDIA_URL`, `PRESS_MEDIA_SECRET` | Optional web-only [outbound distribution](PRESS_DISTRIBUTION.md). Keep disabled until external publication is authorized. |
| `AWARDS_SIGNING_KEY` | Optional web runtime secret for hosted awards. Keep blank until staging. |
| `STRIPE_TEST_SECRET_KEY`, `STRIPE_TEST_WEBHOOK_SECRET` | Optional [Stripe test billing](HOSTED_BILLING.md) pair for the web gateway only. Leave blank until staging. |
| `PARTNER_*_SECRET` | Optional [signed feeds](HOSTED_DEVELOPER.md). Leave blank until each partner is approved. |
| `APPWRITE_SCHEMA_KEY` | Temporary provisioning secret. Never add to the website runtime or build. |

Use the [per-service scope lists](APPWRITE_RUNTIME.md) for each runtime key. For the migration process grant database, table, column, index and bucket schema access. Verify the actual scope names against the [TablesDB](https://appwrite.io/docs/references/cloud/server-nodejs/tablesDB), [Users](https://appwrite.io/docs/references/cloud/server-nodejs/users) and [Storage](https://appwrite.io/docs/references/cloud/server-nodejs/storage) references for the installed version. Use a dedicated project to limit the impact of server keys. Keep user data and key values out of logs.

## Schema v23

Phase 43 adds private institutional licences and benchmark usage records alongside the Phase 42 subscription rules. No extra Coolify variables or API key scopes are needed. Back up the project, apply the additive migration with the provisioning identity and run `pnpm schema:check` before starting the matching gateway and worker. Existing subscriptions need no backfill. A saved change initializes the watch settings. The gateway and worker use existing server-side row permissions.

Run `pnpm schema:plan` from the checkout to print the complete manifest without a network request. The source of truth is [backend/schema.mjs](../backend/schema.mjs). All identifiers are application-owned except the Appwrite Auth account ID. The gateway enforces ownership and joins in application code.

| Tables | Purpose |
| --- | --- |
| institutionLicences | One opt-in grant per paid Institution membership, linked to its authorized claim and scoped by goal and download permission |
| benchmarkUsage | Month, subscription plan, indicator code and delivery channel for [premium usage monitoring](HOSTED_BILLING.md) |
| indicatorWatches | Account-bound language, alert rules and previous observations for [personalized notifications](HOSTED_NOTIFICATIONS.md) |
| indicatorJobs, indicatorChunks | Private [indicator registry](INDICATORS.md) checkpoints and validated series |
| pressDeliveries | Private delivery queue, destination fingerprints and outcomes for social and media distribution |
| feedbackAnalysis, adjudications | [Private evidence analysis, correction proposals and decisions](EVIDENCE_ADJUDICATION.md) |
| participation | [Private request details and authority checks](INSTITUTIONAL_PARTICIPATION.md), keyed by request ID |
| profiles, bookmarks, requests, events, attachments | Account metadata, preferences, claims, revisions, moderation, audit and private file digests |
| newsSources, newsStories | [Private publisher registry, polling state and unverified news](NEWS_COLLECTION.md) |
| newsAnalyses | [Private translations, source phrases, proposed goals and processing status](NEWS_ANALYSIS.md) |
| publicSelections | [Reviewed headline links and automatically generated research bulletins](PUBLIC_INTELLIGENCE.md) |
| intelligenceTasks | [Private AI briefing queue, draft reports and monitored scopes](INTELLIGENCE_BRIEFINGS.md) |
| newsChecks, newsCheckLog | [Private source assessments, investigations, confidence policy and version history](CORROBORATION.md), [verified benchmarks](DEVELOPMENT_PROGRESS.md) |
| newsFindings, newsSightings, newsReviews | [Project history index, additional feed listings and reviewer decisions](NEWS_PROJECTS.md) |
| institutions, projects, sources, missions, evidence, observations, edges | Research registry, source versions, measurements and graph links |
| methods, assessments, questionnaires, reports, usage | Method versions, scored records, forms, publication references and spending counters |
| cycles, contributions, surveys, scorecards | [Hosted impact assessments](HOSTED_IMPACT.md), private evidence, gap questionnaires and recorded results |
| apiLicenses, apiCalls, partnerSettings, partnerImports | [Licensed API access, usage and private partner aggregates](HOSTED_DEVELOPER.md) |
| plans, memberships, invoices | [Private test orders, terms and invoice history](HOSTED_BILLING.md) |
| publications | [Public research library, versioned decisions and downloads](HOSTED_PUBLICATIONS.md) |
| subscriptions, notifications | [Private inbox, evidence alerts, email and scheduled reports](HOSTED_NOTIFICATIONS.md) |
| accessChanges, sessionLocks | [Account decisions, audit history and session revocation](HOSTED_ADMIN.md) |
| releases, questions | [Public evidence decisions and optional statistical highlights](HOSTED_PUBLIC.md) |
| leads, briefs | [Discovery and report editions](HOSTED_DISCOVERY.md), document hashes and reviewer decisions |
| jobs, schedules, workers, controls, charges | Durable research, recurrence, heartbeats, processing switches and AI reservations |
| rounds, nominations, ballots, jury, appeals, citations, awardEntries, awardTrail, awardResults | Annual cohorts, confidential records, adjudication, signed history and certified aggregates |

1. Use an isolated staging project. For an existing project back up the database and files and verify restoration before applying changes.
2. Supply the endpoint, three IDs and temporary schema key through the migration process environment. The scripts read process variables. They do not load an environment file automatically.
3. Run `pnpm schema:apply` to add missing resources and wait for each column and index. Run `pnpm schema:check` to verify the result without writes. Rerun after interruption. The installer stops on incompatible field types, required flags, index definitions and access policies. It never drops resources or patches existing settings. Review unexpected extra resources separately.
4. Revoke the migration key. Run the site with the dedicated runtime secret. Keep all table and bucket permissions empty and per-row and per-file access disabled. Only the server gateway and authorized worker should access these resources. The separate private intelligence-exports bucket is reserved for generated PDF and PPTX files. Keep APPWRITE_BUCKET_ID assigned to the original text evidence bucket.

### First administrator

Register through the hosted site with a controlled test email. Verify it and enable two-step sign-in in **My account**. In the Appwrite console verify the Auth user ID and registration time against the matching profile row. An authorized project operator can then change that row’s `role` to `Administrator`. Record the initial grant in the operator change log. Sign out and sign back in with both factors before using Administration. All subsequent role changes use the application dashboard. There is no hosted setup password or bootstrap URL.

### Storage and recovery

Profile claims and descriptions accept a single private UTF-8 text attachment up to 8 KiB. The gateway generates the file ID, requests bucket encryption and antivirus, and checks byte count and SHA-256 before download. Files are served as attachments to the owner or authorized reviewer. Public descriptions omit filenames, reviewer notes and private affiliations. Verify actual encryption and scanner availability before accepting sensitive submissions.

Appwrite Auth, TablesDB and Storage are separate services. A transport failure during registration or upload can leave an Auth user without a profile or an unreferenced private file. Reconcile Auth IDs against profiles and bucket file IDs against attachments after failures. Preserve suspected records until commit status is known. The gateway rejects unmatched identities. Account deletion requests require manual handling. Define retention, backup, restore and incident procedures before production.

## Coolify

Use the repository-root [Dockerfile build](https://coolify.io/docs/applications/builds/dockerfile) with container port **8080**. Terminate TLS at the proxy and preserve the canonical host. Put values in runtime configuration only. Do not use Vite variables, Docker build arguments or repository files for secrets. Use one replica during initial validation. Apply shared rate limits at the edge before scaling because process counters are local to each replica.

The non-root image contains the production bundle, gateway, production dependencies and the two public snapshots required by the API. It requires no persistent volume. Set [health checks](https://coolify.io/docs/applications/configuration/health-checks) to **GET /health**. This tests liveness and reports the mode. **GET /ready** returns 503 offline and checks five core tables and both bucket policies when enabled. It does not validate mail delivery or every key scope.

Follow the [Phase 20 runbook](PRODUCTION_RECOVERY.md) for the optional TRUSTED_PROXY_IP setting, the separate backups Docker target, isolated credentials, recovery drills and the release gate. Do not mount archives or inject recovery variables into the web or worker service.

### Acceptance and rollback

- Run `pnpm test`, `pnpm build`, `pnpm test:browser` and `pnpm test:deployment`. The deployment test starts an offline server and simulates the hosted browser API. CI also builds the image and probes it with a read-only filesystem.
- In staging, verify `/ready`, registration, verification, password recovery, staff MFA and session invalidation. Use two independent accounts to test a claim, private download, approval and revocation. Confirm that a third account and an anonymous browser cannot fetch the private file. Check that the public directory contains only the approved text.
- Before launch test failed writes, scope failures, scanner behavior, backup recovery and the exact proxy configuration. Keep the site in offline mode until these checks pass.
- To disable account operations set `BACKEND_MODE=offline` and restart the service. To roll back code, restore the previous compatible image. Preserve Appwrite data. Restore from a tested backup if data recovery is necessary.
