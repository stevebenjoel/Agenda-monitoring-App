# Notifications and scheduled intelligence · Phase 16

## Member experience

Verified accounts use **My account → Notifications & subscriptions** at /account/notifications. The private inbox supports unread counts, marking individual items read and paging through older notices. Access changes, institutional review decisions, participation reviews, nomination decisions and research status changes create notices for the affected account. Sign-in and recovery emails remain separate.

One subscription per account selects Africa, a region or a country and one indicator or all three. Members can enable hourly checks for newly released matching evidence, choose a report schedule and independently request email copies of reminders or reports. A prior profile preference never enrolls anyone. Saving email preferences requires explicit consent. Settings changes invalidate previously queued copies.

**Unsubscribe from all updates** stops reports, evidence watches and optional email. It preserves inbox history and account notices. Account deletion requests also cancel subscriptions. Withdrawing that request does not restore consent. Messages already handed to the provider cannot be recalled.

## Report schedule

The [hosted worker](HOSTED_RESEARCH.md) checks due subscriptions in batches of ten. Editions are due at 08:00 UTC daily, on Mondays, on the first day of a month or calendar quarter, or on 1 January. The inbox shows the next run in the browser’s local time. Worker load can delay execution. After downtime, missed runs produce a single current edition. The global processing pause also pauses scheduling and dispatch.

[Single-series statistics](INDICATOR_RESEARCH.md) use the latest available registry year. The access digest uses the bundled historical WDI snapshot and compares 2019 with 2024. Reports show coverage, changes, gaps, citation links and source hashes. The statistical narrative uses the profile language. Interface text, notifications and project counts are in English. Public project counts reflect current independently released evidence when the worker runs. New evidence counts cover the interval since the previous edition or preference change. No additional paid model calls are made.

## Deployment after domain setup

1. Keep all runtime settings blank until authorized. Follow the [Appwrite and Coolify guide](APPWRITE_COOLIFY.md) for backups, staging and schema v11. Verify the private subscriptions and notifications tables and indexes before updating the web service and worker.
2. With email disabled, verify inbox isolation, release matching, scheduled reports, read status and cancellation using disposable accounts. The existing worker row permissions cover scheduling.
3. For an approved email trial, configure a sender and email provider inside Appwrite Messaging. Confirm that the verified address has an active Appwrite email target owned by that account. Add `users.read` and `messages.write` to the worker key as described in the [runtime guide](APPWRITE_RUNTIME.md). Use the same HTTPS SITE_ORIGIN as the gateway and set AGENDA_EMAIL_ENABLED=true on the worker only. Do not place mail credentials in browser code or the repository.
4. Validate consent with a controlled mailbox, test suspension and unsubscribe before dispatch, and confirm actual receipt, bounce processing and provider suppression settings. Check provider limits and data retention before public launch. No production mailbox or provider was exercised by the automated tests.
5. To stop optional email, disable the flag on all workers and restart them. For rollback pause processing and stop workers before reverting both services. Preserve subscription versions, consent history and message IDs. Review outstanding mail before re-enabling.

## Delivery review

The worker submits at most three emails per tick per worker. It rechecks the subscription version, account status, deletion flag, session lock, Auth registration and verified address. Mail older than 24 hours is suppressed at dispatch. Private activity emails contain a generic reminder and a sign-in link. Report emails contain the statistical report and a link to manage subscriptions.

**Administration → Monitoring** displays queue, failure and unconfirmed counts. **Security audit** records preference changes and email attempts by notification ID. While email is disabled, queued items wait for dispatch checks. The inbox reflects canceled subscription versions immediately.

Submission retries reuse the same Appwrite message ID, with at most three attempts and a two-minute lease. A conflicting ID or unresolved outcome requires review. Match the ID in Appwrite Messaging before any manual follow-up. Accepted indicates provider submission only. Final delivery, bounces and complaints require provider-side monitoring.

Run `pnpm test`, `pnpm build`, `pnpm test:deployment` and `pnpm test:browser` for offline validation. The deployment test exercises a simulated account and captures the inbox under .local.
