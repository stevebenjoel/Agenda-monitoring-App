# Phase 20 · Release, backup and recovery

## Current state

The repository is prepared for isolated staging. Empty configuration serves the offline site. Operations commands exit unsuccessfully without their required settings. No scheduled process, remote backup, migration or production deployment starts during install, build or test.

### Before connecting the domain

Run the following checks from the checkout with Node 24 and the pinned pnpm version.

```sh
pnpm install --frozen-lockfile
pnpm audit --audit-level high
pnpm test
pnpm build
pnpm preflight
pnpm test:deployment
pnpm test:browser
```

Preflight checks blank examples, pinned versions, SHA-512 lock entries, selected secret patterns, public build files, Docker defaults and bundle budgets. It writes the lockfile inventory to .local/sbom.json. CI retains this CycloneDX inventory including development packages. These checks cannot detect every kind of credential. Review changes and use repository secret scanning. The image-size override for pptxgenjs keeps the dependency above both affected ranges. Reassess on every presentation library upgrade. See [JXL and HEIF advisory](https://github.com/advisories/GHSA-5p2g-fcmc-qvqq) and [ICNS advisory](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr).

Budgets are 200 kB gzip per asset, 350 kB gzip total and 1.2 MB uncompressed total. The deployment test measures 50 cached script reads at concurrency ten and requires p95 under one second on loopback. Repeat under realistic TLS, geographic latency, database load and voting bursts before launch. Record p95, errors, CPU, memory and query counts separately. Stop rollout on saturation or access control failures.

## Trust boundaries and incident response

| Risk | Controls and operator checks |
| --- | --- |
| Compromised browser or cross-site request | Serve only the canonical HTTPS hostname. Check Secure, HttpOnly, SameSite cookies, exact write origins, CSP, frame denial and no-store on private routes. Test two independent accounts, staff MFA and forced session revocation. |
| Forged client address or traffic flood | Keep gateway port private. Set TRUSTED_PROXY_IP only to an exact socket peer IP that overwrites X-Real-IP with the real client address. Otherwise the socket peer shares one bucket. Limits per process are 1,200 requests and 300 API requests per client per minute, plus route limits. Apply distributed edge limits and DDoS controls before multiple replicas. |
| Data exposure through cache, keys or logs | Cache only public assets. Preserve Vary and ETag. Disable proxy caching of API responses. Redact request bodies, URLs with queries, cookies, Authorization, signatures and environment values. Keep schema, worker, web, backup and restore secrets in separate services. |
| Poisoned evidence, partner feeds or worker results | Recheck private Appwrite bucket policies and scanner operation. Limit worker egress to approved TLS providers at the network layer. Block metadata, private and link-local destinations except required internal services. Exercise signature failures, revoked API keys, untrusted files, spending controls and editorial approval before release. |
| Compromised deployment or backup | Use immutable release images, read-only root filesystems, non-root execution and dropped capabilities. Keep offline copies and keys in separate access domains. Preserve incident evidence. Freeze writes and isolate the compromised service before rotating affected keys and sessions. Reconcile all changes since the last known clean snapshot. |

Scale the web service with immutable builds. The process caches up to 8 MiB of static representations with separate gzip, Brotli and identity validators. Restart on deployment. The readiness probe shares simultaneous checks across requests. The business APIs and downloads remain uncached.

## Automated backup service

After staging approval, provision schema v11 using the [Appwrite guide](APPWRITE_COOLIFY.md). Build Docker target `backups` as a separate Coolify service, with no public port. The default Docker target is still the website. Mount an existing private persistent directory writable by the node user. Use a dedicated directory for each source project. Do not mount it in the website or worker.

| Service | Required runtime settings |
| --- | --- |
| Backup and release checks | APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_DATABASE_ID, APPWRITE_BUCKET_ID and APPWRITE_BACKUP_KEY. Give only read access to schema, indexes, rows, bucket policies and file lists and downloads. |
| Archive operations | BACKUP_DIRECTORY as an absolute path and BACKUP_ENCRYPTION_KEY as a secret manager generated 32-byte random value encoded as 64 lowercase hex characters. Escrow securely outside the backup volume. Retain prior keys for their archives. |
| Restore only | DR_APPWRITE_ENDPOINT, DR_APPWRITE_PROJECT_ID, DR_APPWRITE_DATABASE_ID, DR_APPWRITE_BUCKET_ID, APPWRITE_RESTORE_KEY, BACKUP_FILE and CONFIRM_EMPTY_RESTORE. Use only the isolated target's schema-read, row and file read/create permissions. |
| Release check only | Add SITE_ORIGIN as the exact HTTPS origin without a trailing slash. Use the source read credential. |

Run a single replica of `node backend/recovery.mjs schedule` (the backups target default). It runs immediately and waits 12 hours after each successful run. Configure restart on failure with backoff. Alternatively use one external scheduler calling `node backend/recovery.mjs backup` twice daily. Do not enable both. Alert on nonzero exit, low disk space, increasing duration, missed offsite replication or no completed archive for 18 hours. A backup older than 24 hours blocks the release check. Shorten the external schedule during voting and award windows.

The job checks schema and reads all application tables and both buckets in pages. It stores the schema and source identifiers with the application data. It compresses blocks and authenticates their content and position with AES-256-GCM. See [OWASP cryptographic storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html). A completed archive passes decryption, record counts, file hash and attachment and publication reference checks before rename from .partial to .agbk. Inspect interrupted files and disk capacity separately. Use a protected external storage lifecycle for retention and immutable offsite replication. The application never deletes old backups. Test retrieval from the offsite copy.

**Coverage limit.** Logical exports span multiple API requests. Concurrent changes can produce different read times across tables. Quiesce writes for a consistent planned recovery point. Maintain separate coordinated platform backups covering Appwrite Auth, database, storage volumes, project settings, functions, provider secrets and encryption material. Preserve Coolify settings, signing keys and the exact application image in separate protected stores. Follow [Appwrite's self-hosted backup procedure](https://appwrite.io/docs/advanced/self-hosting/production/backups) or validate equivalent managed recovery. Application archives alone cannot rebuild identities or guarantee point-in-time recovery.

## Isolated restore drill and incident recovery

1. Freeze ingress and stop workers, cron, outbound messaging, webhooks and payment processing. Preserve the affected installation. Select a trusted release and recovery point. Record incident start, known lost writes and the chosen archive.
2. Retrieve the matching image, archive and key. Run `node backend/recovery.mjs verify` with the archive directory, encryption key and exact BACKUP_FILE basename. Omitting the basename selects the latest completed file for verification. Verification has no Appwrite dependency.
3. Provision an empty, isolated Appwrite project with a different project ID, using the matching schema and two empty private buckets. Keep outbound effects and public access disabled. Use a separate provisioning process for schema apply. Verify schema before restoring.
4. Set CONFIRM_EMPTY_RESTORE to `RESTORE-EMPTY-` followed by the exact destination project ID. Supply the selected basename explicitly. Run `node backend/recovery.mjs restore` with only the recovery settings. The command checks the whole archive before writing, refuses the original project ID and nonempty application tables or buckets, creates private rows and files, and reads each back. Writes span multiple requests. If interrupted, quarantine the partial destination and retry in another empty project. Never merge into active data.
5. A successful restore writes an authenticated .drill receipt alongside the archive. Protect receipt metadata. Test the platform restore independently. Appwrite manages new row creation timestamps during logical imports. Verify ownership, account IDs and original registration timestamps against restored identities. Compare data totals, evidence hashes, publication visibility, ballots and audit chains. Revoke obsolete API keys, reconcile subscription state, pending notifications, in-flight jobs and access changes before enabling any effects. Never use a drill copy for public traffic.
6. For incident cutover prefer the coordinated platform restore when available. Recheck credentials and access policies, run smoke tests against the private candidate and reconcile events newer than the backup. Resume services in stages with alerts. Keep a rollback route to the previous compatible image. A code rollback alone does not undo data changes.

## Release decision

Run `node backend/recovery.mjs ready` (or `pnpm production:check` from the checkout) from the isolated source operations job. It checks schema and bucket policies, the latest authenticated backup, a matching restore receipt no older than 30 days with measured import duration at most four hours, and a recent idle or processing worker heartbeat. It probes the configured HTTPS gateway without redirects, compares its deployment fingerprint and checks security headers and anonymous denials. The dashboard denial may create an audit entry. Only a zero exit passes. The check does not migrate data or restore an archive.

The proposed recovery targets are at most 24 hours of data loss and four hours for full service recovery. Drill receipt timing covers the logical import and verification only. Measure the entire recovery including identity, provisioning, DNS, service restart and reconciliation in staging. Require documented evidence of offsite recovery, mail, access controls, load and rollback before authorizing production. Repeat after schema or infrastructure changes.
