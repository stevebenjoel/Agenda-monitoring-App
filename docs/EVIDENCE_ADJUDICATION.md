# Evidence review and corrections · Phase 33

## Participation and AI consent

On an institutional profile, select a published record and submit evidence, an observation or a correction. AI analysis is optional. The checkbox authorizes sending the submission text to the configured provider for comparison with the selected public record. Do not include personal or confidential information. Common email, URL and phone patterns are removed from the text, but this cannot guarantee anonymization. The worker excludes account fields, uploaded files and submitted reference URLs. Claim and profile requests never enter this queue.

The worker compares text to a published bulletin, project metadata or institution identity. It returns a fixed set of labels for agreement, feedback theme, sentiment and the next check. It cannot retrieve or authenticate documents. Reviewers inspect the source documents and verify authorship, period, location and units themselves. The citizen summary counts analyzed submissions visible in Profile reviews, including multiple submissions from one person. It is not a representative survey.

The existing AI provider settings, paid switch, pause control, per-account limits, daily call limits, spending ceilings and reservation ledger apply. No provider call occurs without consent. A missing provider leaves jobs queued. Disabled paid access or an exhausted budget can close a queued job without a call. Interrupted calls are not automatically retried. Reconcile uncertain usage with the provider before releasing any reservation. Manual review remains available.

## Review workflow

1. Sign in with MFA as an Editor or Administrator. In Profile reviews, examine the submission and its sources, check conflicts and record an intake decision. Approval accepts the case for follow-up only.
2. For an accepted case, decline, record insufficient evidence, or confirm the finding without changing scores. Use the separate editorial workflow to amend descriptive text or source records. Submitters see the outcome and reason in their account. Keep internal information out of that reason.
3. For a current numerical bulletin, a reviewer may propose a replacement quantity. Provide a primary record and independent corroboration, both public HTTPS links on distinct hosts. Check actual independence, since distinct hosts may republish the same material. The proposal keeps the original unit, baseline, target, goal, period and institutional attribution.
4. A different reviewer must check both sources, the proposed quantity and release permission before confirming or declining. The submitter and active representatives of that institution cannot adjudicate. Suspended proposers, changed releases, withdrawn evidence and stale benchmark versions block application.
5. Applying the correction records a versioned benchmark, retires the old bulletin and queues a replacement. The original extracted claim stays in the evidence trail. The corrected quantity is used only while the underlying evidence revision still qualifies. Review any subsequent benchmark edit against the original and corrected figures.

Internal scores are recalculated on read. Public rankings temporarily exclude the withdrawn bulletin until the worker publishes its replacement and the portal refreshes. If publication is paused or the evidence changes, check the release queue. Both correction references become public. Reviewer notes, private submissions, AI labels and contact details remain private.

The score uses the existing bounded progress formula. For example, with baseline 10 and target 50, correcting 30 families to 42 changes a score from 50 to 80. Project averages feed institutional, country and Agenda 2063 comparisons. Sentiment, submission volume and AI classifications have no numerical weight.

## Coolify rollout

Preserve a backup with the matching application release. Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) and run `pnpm schema:plan`, `pnpm schema:apply` and `pnpm schema:check` in the migration environment. The current schema is v21. Version 19 added private `feedbackAnalysis` and `adjudications` tables. Deploy matching gateway, worker and backup builds. This phase introduces no additional environment variables.

On staging, use separate contributor, proposing reviewer and confirming reviewer accounts. Verify AI opt-in and budget controls, private file access, inbox delivery, bulletin replacement, refreshed rankings and recovery from a new backup. Local QA uses simulated Appwrite and AI services.
