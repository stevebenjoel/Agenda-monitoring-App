# Notifications and scheduled intelligence · Phase 42

## Member experience

Verified accounts use **My account → Notifications & subscriptions** at /account/notifications. The private inbox supports unread counts, marking individual items read and paging through older notices. Access changes, institutional review decisions, participation reviews, nomination decisions and research status changes create notices for the affected account. Sign-in and recovery emails remain separate.

One subscription per account selects Africa, a region or a country. Choose up to three different indicators from the 827-series registry or keep the original three-series access digest. Members can enable hourly checks for newly released matching evidence, choose a report schedule and independently request email copies of reminders or reports. A prior profile preference never enrolls anyone. Saving email preferences requires explicit consent. Settings changes invalidate previously queued copies.

**Unsubscribe from all updates** stops reports, indicator watches, evidence watches and optional email. It preserves inbox history and account notices. Account deletion requests also cancel subscriptions. Withdrawing that request does not restore consent. Messages already handed to the provider cannot be recalled.

## Statistical alerts

Select a registry indicator under **Topic**, then set an alert rule for each selected series. Saving sets a new comparison baseline. The worker checks enabled rules hourly, including when scheduled reports are off. The source refresh cadence is separate. An hourly check does not imply an hourly data release.

| Rule | Trigger |
| --- | --- |
| New year, level or coverage change | A first usable observation, a later year, a revised level or a different count of reporting countries |
| Level rises or falls | A strictly higher or lower comparable value |
| Crosses above or below | A transition from at or below the threshold to above it, or from at or above to below it |
| No statistical alerts | The indicator can still appear in reports and evidence alerts |

Enter thresholds in the source unit. For example, 70 for a percentage means 70%. Country alerts compare the latest published level. Regional and African alerts compare the median across reporting countries. A change in reporting membership can change the median. Read the coverage before interpreting a movement. Missing values, older releases and incompatible units never trigger a threshold crossing. Local currency values are excluded from cross-country comparisons. A new baseline is recorded after a unit change.

The worker combines simultaneous matches into one inbox alert with source links and fingerprints. Changes to watched values drive statistical alerts. The separate evidence checkbox tracks newly released project evidence across the selected codes. Saving preferences or unsubscribing invalidates pending emails. Profile language is the default. English, French, Portuguese, Swahili and Arabic can be selected independently for delivery.

## Report schedule

The [hosted worker](HOSTED_RESEARCH.md) checks due subscriptions in batches of ten. Editions are due at 08:00 UTC daily, on Mondays, on the first day of a month or calendar quarter, or on 1 January. The inbox shows the next run in the browser’s local time. Worker load can delay execution. After downtime, missed runs produce a single current edition. The global processing pause also pauses scheduling and dispatch.

[Registry statistics](INDICATOR_RESEARCH.md) use each selected series’ latest available year. Missing data remain visible as gaps. The access digest uses the bundled historical WDI snapshot and compares 2019 with 2024. Reports show coverage, changes, gaps, citation links and source hashes. Alert summaries, report narratives, project counts and email instructions use the selected language. Official series names, publisher names and codes retain source wording. Multi-indicator press releases and feeds include every approved series and its frozen source details in all five language versions. External dispatch uses the existing [press settings](PRESS_DISTRIBUTION.md). Public project counts reflect current independently released evidence when the worker runs. New evidence counts cover the interval since the previous edition or preference change. No additional paid model calls are made.

## Deployment after domain setup

1. Keep all runtime settings blank until authorized. Follow the [Appwrite and Coolify guide](APPWRITE_COOLIFY.md) for backups, staging and schema v22. Verify the private indicatorWatches, subscriptions and notifications tables and indexes before updating the web service and worker.
2. With email disabled, verify inbox isolation, release matching, scheduled reports, read status and cancellation using disposable accounts. The existing worker row permissions cover scheduling.
3. For an approved email trial, configure a sender and email provider inside Appwrite Messaging. Confirm that the verified address has an active Appwrite email target owned by that account. Add `users.read` and `messages.write` to the worker key as described in the [runtime guide](APPWRITE_RUNTIME.md). Use the same HTTPS SITE_ORIGIN as the gateway and set AGENDA_EMAIL_ENABLED=true on the worker only. Do not place mail credentials in browser code or the repository.
4. Validate consent with a controlled mailbox, test suspension and unsubscribe before dispatch, and confirm actual receipt, bounce processing and provider suppression settings. Check provider limits and data retention before public launch. No production mailbox or provider was exercised by the automated tests.
5. To stop optional email, disable the flag on all workers and restart them. For rollback pause processing and stop workers before reverting both services. Preserve subscription versions, consent history and message IDs. Review outstanding mail before re-enabling.

## Delivery review

The worker submits at most three emails per tick per worker. It rechecks the subscription version, account status, deletion flag, session lock, Auth registration and verified address. Mail older than 24 hours is suppressed at dispatch. Private activity emails contain a generic reminder and a sign-in link. Report and indicator emails include the statistics, source citations, a dashboard link and subscription controls. Account reminders omit private decision details.

**Administration → Monitoring** displays queue, failure and unconfirmed counts. **Security audit** records preference changes and email attempts by notification ID. While email is disabled, queued items wait for dispatch checks. The inbox reflects canceled subscription versions immediately.

Submission retries reuse the same Appwrite message ID, with at most three attempts and a two-minute lease. A conflicting ID or unresolved outcome requires review. Match the ID in Appwrite Messaging before any manual follow-up. Accepted indicates provider submission only. Final delivery, bounces and complaints require provider-side monitoring.

Run `pnpm test`, `pnpm build`, `pnpm test:deployment` and `pnpm test:browser` for offline validation. The deployment test exercises a simulated account and captures the inbox under .local.
