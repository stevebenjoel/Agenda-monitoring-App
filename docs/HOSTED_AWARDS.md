# Annual Agenda 2063 awards · Phases 13, 34 and 35

The hosted gateway serves /awards. The separate [local simulation](ANNUAL_AWARDS.md) remains available for demonstrations. No award cycle is created automatically. The 2027 dates and weights in the builder are proposals.

See [Public recognition](AWARD_RECOGNITION.md) to enable scheduled winner announcements, verify certificates and review withdrawal handling.

## Activation after domain setup

1. Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) for staging and backups. Apply and verify schema v19 in a dedicated staging project. The gateway uses rounds, nominations, ballots, jury, appeals and citations plus the new awardEntries, awardTrail and awardResults tables. They remain private.
2. Leave AWARDS_SIGNING_KEY blank to disable hosted awards. Later provision a dedicated, randomly generated 32-byte secret encoded as 64 hexadecimal characters in the web runtime only. Keep it stable across replicas and restarts. Use distinct keys for staging and production. Never pass it to Vite, the worker, schema process or build. Back it up securely. Changing it invalidates verification of prior signed records and requires a planned migration.
3. Assign separate named accounts with verified email and MFA to the staff roles below. Validate session revocation on role changes. Keep original evidence available and the underlying [assessment cycle](HOSTED_IMPACT.md) open. Closing it, withdrawing evidence or changing the current score can withhold the shortlist or results.
4. Run a full rehearsal before accepting real votes. Agree on eligibility, data retention, appeal handling, accessibility and independent oversight. Configure shared edge throttling and load test before scaling. The existing gateway rate limits are process-local.

## Automatic institutional nominations

In the annual round builder on /awards, enable automatic nominations and set a minimum project count. Leaving this option off preserves individual nominations from issued assessment scorecards. These two methods run in separate rounds. Choose an evidence year with complete annual results. Scheduling freezes the source mode, filter settings, deadlines, panel and weights.

The web gateway checks signed scheduled rounds at startup and every minute. It takes one signed snapshot during the nomination window when qualifying institutions are available. Leave enough time before voting opens to complete screening. No background worker signing key, new environment variable, new table or external AI call is needed. The existing worker still publishes research bulletins.

The gateway revalidates released annual indicators and their indexed implementers against the current evidence revision. Monthly, quarterly, unverified, unattributed and withdrawn records are excluded. Each institution receives the mean of its project scores. Each project score is the mean of its eligible indicators. Both steps round to one decimal place, following the [development score methodology](DEVELOPMENT_PROGRESS.md). The gateway applies the geography, exact registry category or cross-category option, minimum project count and minimum score before ranking. One institution can appear only once.

The first qualifying snapshot freezes the pool. The 25-entry limit includes pending and rejected nominations. If a tied group would cross the limit, the entire group remains outside the pool. Review the snapshot totals before opening voting. A tie spanning the entire pool can leave no nominees. Cancel and replace that round with narrower published eligibility rules. If nobody qualifies, scans continue until nominations close. Later qualifiers do not join a frozen pool.

An independent editor checks consent and eligibility before shortlisting. A signed source digest binds each entry to the exact set of released measurements. Changed, corrected or withdrawn underlying scores invalidate affected entries. A stale shortlisted entry blocks voting, judging, certification and display of results. Cancel or revoke the round and schedule a replacement after review. Changes never silently transfer votes to a different score.

The system checks for approved representatives, benchmark authors, bulletin publishers and recorded correction participants. In automatic rounds, these accounts cannot vote when their institution is shortlisted. They cannot screen or score their own entry. Integrity and approval staff must also be independent. New conflicts detected at audit can block certification. Judges should recuse for additional personal or financial conflicts. Account checks cannot establish every real-world affiliation.

Accounts registered at or after voting opens, or without a reliable registration date, have their ballots held for independent review in automatic rounds. A hold does not imply wrongdoing. The existing burst checks, private receipts, appeals, independent audit and dual approval process also apply. Verified email limits repeat voting on a single account but cannot guarantee one person per vote.

## Operating a round

| Role | Responsibility |
| --- | --- |
| Administrator | Choose annual cohort, evidence year, geography, category, thresholds, panel and UTC schedule. Two distinct administrators approve one winner after audit. Publish only from the announced publication time. |
| Member | Nominate an eligible project, cast a confirmed vote, retrieve a receipt or appeal a personal nomination or ballot. |
| Researcher | Bring a discovery-backed assessment to nomination through the same eligibility process. |
| Editor | Screen entries, confirm non-electoral scope and institutional permission, and record a decision. The round creator, nominator and people involved in scoring cannot screen that entry. |
| Judge | Accept an assignment by submitting three marks and a cited rationale, or declare a conflict and recuse. No changes after submission. |
| Integrity | Examine held receipts and appeals without ballot choices. Record a reason for each decision. Decide held ballots before closing their appeals. |
| Auditor | Check anonymized jury records, adjudications and quorum. Certify the recomputed tally independently. |

The builder offers national, regional and continental areas. Use an exact registry category or Development impact for a cross-category round. The nomination picker uses up to 50 recent recorded assessments. A committee should verify that all intended candidates are included before opening. Each institution has at most one pending or shortlisted project per round. Representation is declared by the nominator and checked manually. Neither an institution nor a research nomination receives automatic preference.

A signed round fixes the rules at scheduling. The server controls deadlines. After voting opens, nomination changes are blocked. A permanent cancellation or revocation requires a public notice. Schedule a fresh round for that cohort if necessary. Earlier ballots remain separate. Do not migrate votes between rounds.

## Voting and independent review

One verified member account may vote once per round. A pass is bound to the account and round for at most ten minutes. A retry of the same valid submission returns the existing ballot, while a conflicting choice fails. Storage uses a keyed round-specific pseudonym, unique indexes and transactional revision checks. Receipts and ballot records contain no raw account identifier. Treat them as sensitive pseudonymous records. Verification cannot guarantee that each account represents a distinct person.

The pilot flags a burst of six or more ballots in a rolling minute when the incoming account is less than a day old or registration time is unknown. Earlier valid ballots remain intact. A hold is a review signal only. Staff should compare supporting information and appeals, record decisions and document false positives. The gateway stores no device fingerprint for this check.

After voting closes, assigned judges score evidence quality, durability and inclusive delivery from 0 to 100. The assessment digest is bound to each jury record. Recusals never add points or satisfy quorum. Members can appeal during the jury period. Integrity staff can adjudicate then and during audit. Unresolved holds, appeals, insufficient valid votes, missing jury quorum or changed evidence block certification.

The proposed formula uses 60% verified impact (annual institutional score in automatic rounds or ADII in assessment rounds), 25% mean jury marks and 15% public support. Public support is 100 times valid votes for a project divided by the largest valid vote count in that round. No votes means no result. Ties use impact followed by jury score. For a remaining tie, two approvers must document and agree on the same selection. Public voting never changes ADII. The signed trail and aggregate digest allow consistency checks within the server trust boundary. Publication exposes aggregate results and a citation reference. This is independent recognition with no official African Union mandate.

## Verification and limits

The automatic round tests in [automatic-awards.test.mjs](../tests/automatic-awards.test.mjs) cover duplicate scans, eligibility, ballot holds, conflicts, jury decisions, certification, release and evidence withdrawal. Rehearse the timed scan against a staging gateway with an actual published annual bulletin, distinct MFA staff identities and a test voter before launch.

Run `pnpm test`, `pnpm build`, `pnpm test:deployment` and `pnpm test:browser`. The offline tests simulate Appwrite, identities and time. Real Appwrite transaction conflicts, proxy behavior, key recovery, performance and independent operational review remain staging gates.

The pilot lists 100 recent rounds and up to 100 judge accounts. A panel has up to eight judges. One round supports 25 nominations including rejected entries and 5,000 ballots. Concurrent writes share a signed round revision and can conflict. Refresh to confirm the receipt before retrying. These are implementation limits, not throughput guarantees. Public results use a certified aggregate snapshot. Restore compatible code, data and key together when recovering a deployment.
