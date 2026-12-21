# Phase 45 · Private collection worker

Deploy the same Git revision to two Coolify applications. Keep the public app on the existing web target and domain. The private worker runs continuously without a public domain. This phase uses the existing 70 tables. No migration is needed on a current database.

See [Phase 46](PHASE46.md) for the archive download host, recovery, multilingual backlog controls and verified RSS feed.

## Start one worker

1. Create or select a separate private Dockerfile application from this repository. Use the root Dockerfile and build target `worker`. It starts `node backend/worker.mjs --au55` and checks internal readiness on port 8080. If using the default web image instead, override its start command with that same command and set the health check to `/ready`. Never change the web application's start command.
2. Supply runtime variables on the worker only. Use the same Appwrite endpoint, project ID, database ID and bucket ID as the web app. Set `BACKEND_MODE=appwrite` and supply a dedicated secret `APPWRITE_WORKER_KEY` with `rows.read`, `rows.write`, `buckets.read` and `files.write`. Keep web, migration, backup, payment and signing keys out of this service. See [role separation](APPWRITE_RUNTIME.md). The runtime image runs Node directly.
3. Review the feed list, polling limits, publisher permissions and allowed destinations before enabling collection. Starting with `--au55` or setting `ARD_AU55_ENABLED=true` on the hosted worker opts into registering the fixed sources in [collection.mjs](../backend/collection.mjs). Use the plain command `node backend/worker.mjs` with the flag unset for manual configuration only. `ARD_NEWS_ENABLED=false` stops news collection even with the profile enabled. Set a narrower `ARD_NEWS_HOSTS` to restrict new registrations and downloads. Existing source decisions are retained.
4. Allow outbound HTTPS to Appwrite, api.worldbank.org, unstats.un.org and the approved hosts below. Keep private network destinations blocked for feed downloads. Do not expose this worker through the public gateway.
5. Run `node backend/runtime-check.mjs worker` with the worker environment to verify the Appwrite role. Deploy one continuous instance. Keep the Research Director unpaused for collection. A global pause halts new work. Requests already in flight may finish.

The following explicit values match the collection defaults and leave paid analysis and messaging off. The statistical interval is in hours.

```dotenv
ARD_AU55_ENABLED=true
ARD_REGISTRY_SOURCES=WDI,UN
ARD_REGISTRY_HOURS=168
ARD_NEWS_ENABLED=true
ARD_NEWS_HOSTS=news.google.com,news.un.org,africanarguments.org,globalvoices.org
ARD_AI_ENABLED=false
ARD_NEWS_AI_ENABLED=false
AGENDA_EMAIL_ENABLED=false
```

`ARD_DISCOVERY_ENABLED` controls a separate external evidence catalogue. Leave it unset unless you have a compatible catalogue service. RSS and Atom discovery uses the news collector.

## Verify after deployment

- In the worker terminal run `node backend/worker.mjs --status`. It reads aggregate Appwrite state without starting work. A nonzero exit indicates a missing recent combined worker, a pause or a configuration or read error. The heartbeat must be younger than 90 seconds and report News and Indicator registry. A live heartbeat alone does not prove completed checks.

### Tavily search alongside feeds

Set `TAVILY_API_KEY` only on the private worker to enable Tavily news searches. Leave it blank to disable them. No schema migration is needed. Allow outbound HTTPS to `api.tavily.com`. The worker makes basic searches only, at most one per hour, with a persistent cap of 24 attempted searches per UTC day and 744 per UTC month. A failed or uncertain request still counts. These are application limits, not an account-wide Tavily credit limit: other applications may use the same account. Confirm the account's current credit plan and usage before enabling billing.

Searches rotate through the 55 member scopes. Each result is a private, unverified lead, attributed to a Tavily search source and linked to its original publisher. A search scope does not prove the article concerns that country. Review publisher terms and source rights before reuse. Existing news AI settings and spending controls still apply; eligible leads are queued as drafts, not published. Suspending a Tavily source stops new results from being saved for that scope. Pausing Research Director stops new searches. In the worker terminal, `node backend/worker.mjs --status` reports whether Tavily is enabled, daily and monthly attempts, active search scopes and scopes with a successful search in the last 24 hours. Check worker logs for failed requests; a healthy heartbeat does not prove search results were collected.

- Check **Administration → Research Director → Operations**. Expect a recent Idle or Processing heartbeat. Check **News & sources → Source registry** and **News inbox**. Use **Refresh list** and expand the country coverage count. The general dashboard counts all approved feeds. The command checks the 58 built-in feeds specifically. Its story and pending counts cover the full private registry.
- On a new database the profile schedules 55 country-specific Google News RSS searches, UN News Africa RSS and two regional Atom feeds from African Arguments and Global Voices. After successful checks expect 56 RSS, 2 Atom and 55 covered within 24 hours. A successful empty or unchanged feed counts as a technical check. A country search may return cross-border, irrelevant or duplicated stories. Inspect the original publisher and geography. Newly suggested sources remain Pending until an administrator reviews rights and approves them. Collection alone never publishes, verifies claims or changes scores.
- One worker starts at most one news check per 30 seconds and one series per 15 seconds. Allow at least 29 minutes for feeds and 3.5 hours for 827 indicators. Network latency and other tasks can extend both. Successful feeds are due after an hour. Failures back off from 15 minutes to one day. Jobs, including retries and empty series, should eventually cover all 827 codes. A failed WDI transport can retry against the same provider's worldwide endpoint with AU filtering. A stale release, missing country coverage or malformed response leaves the last usable series in place.
- In **Indicators**, compare the source, update date, status and observation year. Check an individual response such as `/api/registry/IT.NET.USER.ZS`. Worker indicates a saved refresh. Snapshot means bundled data is being served. Retry requires investigation if persistent. See [statistical refreshes](INDICATORS.md) and [news review](NEWS_COLLECTION.md).

## Stop or roll back

Stop the private worker or pause the Director before changing configuration. Stopping collection retains previously collected records. To suspend individual sources use the source registry. Restarts preserve pending, rejected and suspended decisions. Disabling the bootstrap alone leaves existing registrations intact. Stop the service or disable news and remove the statistical provider list in manual mode to stop both schedules.
