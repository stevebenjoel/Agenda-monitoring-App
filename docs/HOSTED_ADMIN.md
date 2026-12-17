# Hosted administration · Phase 15

The hosted dashboard uses Appwrite through the web gateway. Keep settings blank until the staging domain is ready. Local SQLite preview permissions and setup codes are separate. No new environment variable is required.

## Access

Follow the [first administrator procedure](APPWRITE_COOLIFY.md#first-administrator). Staff must verify email, enable MFA and complete a two-factor session. The gateway resolves the current role on each authorized request. Each account has one role. Institutional representation is separately reviewed.

| Role | Staff privileges |
| --- | --- |
| Member | No staff permissions |
| Researcher | Research missions and permitted assessment work |
| Editor | Review evidence, profiles and publication decisions |
| Auditor | Read operational metrics, role definitions and security records |
| Administrator | Research, review, audit and account management |
| Judge | Assigned awards judging |
| Integrity | Awards integrity review |

Judges and integrity officers use the awards desk. Administrators do not inherit either duty. See **/admin/roles** for the server policy. The role definitions are versioned in code.

## Account decisions

In **/admin/users** search by exact email or ID, or filter by role, suspension or deletion request. Queries are sent in the request body. Only administrators can read the roster. Pages contain up to 20 rows. A deletion request requires separate operator review and does not erase the account.

Choose **Manage access** for another account, select a role change, suspension, restoration or session reset and enter a short approval reference. Keep credentials and sensitive personal details out of the reason. Check the target and confirm. A suspended account must be restored before a new role is assigned. Self-changes and mismatched role or suspension states are rejected.

The gateway records the decision, applies the change and locks access in one database transaction. It then revokes sessions through Appwrite Auth. If revocation or confirmation fails, check **Pending session resets** and the session events. Verify service connectivity and runtime permissions. Retry the recorded reset. Never remove a lock manually to bypass revocation. Suspension blocks application access. It preserves the Auth account and existing records.

## Operations

Open **/admin/monitoring** for database response, private bucket policy checks, worker heartbeats, queue counts, public releases, security indicators and AI costs. The overview and monitoring refresh every 30 seconds while visible. The latest 20 workers are displayed. A heartbeat older than 90 seconds is stale. The recent denial count covers application access denials in the last 15 minutes, capped at 100. Ten or more show a review warning. This warning does not suspend users.

Use Research Director for job handling and [budget reconciliation](HOSTED_RESEARCH.md). Review access failures under **/admin/audit**. If the gateway or database is down, use Coolify service logs and the existing health and readiness probes. This dashboard does not send external alerts or monitor host CPU or memory.

## Security review

**Activity** shows application events including logins, denied requests, account changes, session resets and reads of the account roster and access decisions. Filter by actor, subject or exact action. Failed sign-ins use anonymous attribution. The denial logger is best effort when storage fails. Network, rate-limit and provider events require separate infrastructure logs.

**Access decisions** shows old and new states, actor, subject, reason, timestamp and revision. Each new decision records a SHA-256 digest covering those fields and the preceding digest. The unfiltered view also checks adjacent links including the next page boundary. Filtered views verify individual digests only. These checks apply to the new decision history. General events and earlier account changes have no corresponding digest chain.

Export each required page as JSON and protect it as confidential audit data. Retain independent copies with revision numbers and timestamps under an approved policy. A database writer could rewrite the chain or remove the newest entries. Compare against independent records, restrict administrative traffic and investigate unexpected differences before resuming changes. The application does not automatically archive exports.

## Staging and rollback

1. Run `pnpm schema:plan`. Back up and verify restoration before following the [Coolify runbook](APPWRITE_COOLIFY.md) to apply and check schema v10. Phase 15 introduced accessChanges and sessionLocks and lookup indexes on events and profiles. Retain server-only permissions.
2. Run `pnpm test`, `pnpm build`, `pnpm test:deployment` and `pnpm test:browser`. These use simulated services. Deploy the same revision of gateway and worker in isolated staging.
3. Verify real two-factor sessions and server permissions for each role. Test simultaneous changes, forced sign-out, failed revocation and retry with disposable accounts. Check storage policy, worker outages, the audit export and mobile layout.
4. Before rollback restrict traffic and resolve outstanding session locks. Older gateways do not enforce them. Verify affected Auth sessions are revoked, preserve audit tables and backups, and restore matched service revisions.
