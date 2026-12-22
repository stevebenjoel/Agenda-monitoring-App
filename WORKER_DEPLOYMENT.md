# Agenda 2063 private collection worker

Start with the [Phase 49.1 preview and schema v25 checklist](docs/PHASE49_1.md). Keep paid pilot selection disabled until the preview is reviewed.

For historical v24 deployments follow the [Phase 49 migration and acceptance checklist](docs/PHASE49.md) for the current rollout. The original collection-only defaults below describe the initial setup. Preserve the approved paid configuration during the supervised pilot.

Prepared from the repository's `docs/PHASE45.md` and the production web configuration on 19 December 2026. Coolify application `agenda-2063-private-worker` was deployed on 19 December 2026. Its worker connectivity and empty transaction rollback check passed, and its first status check reported a live heartbeat.

- Create a separate private Coolify Dockerfile application from `stevebenjoel/Agenda-monitoring-App`, branch `main`, root Dockerfile, target `worker`.
- Run one instance with no public domain. The target starts `node backend/worker.mjs --au55` and checks `/ready` on port 8080.
- Copy the production values of `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_DATABASE_ID` and `APPWRITE_BUCKET_ID` from the web application into the worker's runtime environment. Set `BACKEND_MODE=appwrite`.
- Supply a dedicated `APPWRITE_WORKER_KEY`, scoped to `rows.read`, `rows.write`, `buckets.read` and `files.write`. Do not supply `APPWRITE_API_KEY` or schema, backup, payment or signing keys to the worker.
- Set `ARD_AU55_ENABLED=true`, `ARD_REGISTRY_SOURCES=WDI,UN`, `ARD_REGISTRY_HOURS=168`, `ARD_NEWS_ENABLED=true`, `ARD_NEWS_HOSTS=news.google.com,news.un.org,africanarguments.org,globalvoices.org`, `ARD_AI_ENABLED=false`, `ARD_NEWS_AI_ENABLED=false` and `AGENDA_EMAIL_ENABLED=false`.
- Before starting collection, review the feed destinations and publisher permissions. Ensure outbound HTTPS can reach Appwrite, the World Bank, UN statistics and the approved feed hosts.
- Before starting the continuous worker, run `node backend/runtime-check.mjs worker` in an isolated process with the worker environment. This creates and rolls back an empty transaction. Compare environment variable names with the source machine's local worker environment, which is not present in this workspace.
- After deployment, run `node backend/worker.mjs --status` in the worker. Confirm its heartbeat is recent and collection is unpaused; check feed and indicator progress over time. The heartbeat alone does not establish successful collection.

The AU55 profile schedules 58 feeds and statistical refreshes. It preserves existing usable series when a publisher returns a stale release; collection does not publish news automatically. See the repository's Phase 45 guide for timing, review and rollback details.
