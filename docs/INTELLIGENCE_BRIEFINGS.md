# Phase 30 · Intelligence briefings

## Using the research desk

Open **Research Director → Intelligence briefings**. Select annual, quarterly or monthly reporting, optionally choose a country and a goal, then choose an indexed implementer for an institution report. All Africa is the default. Registry choices require a country and current verified attribution. Research, review, management and audit staff can read the underlying portfolio. Only researchers, reviewers and managers can request AI work or create watches. Drafts and watches belong to the requesting account.

The desk assembles a report from [verified development indicators](DEVELOPMENT_PROGRESS.md) on each read. It includes project coverage, score and goal breakdown, recent readings, a conditional projection and a sample of up to twelve indicator records with primary target references and source reports. The sample is deterministic, ordered by indicator identifier. Open Development progress to inspect the complete breakdown. Missing evidence produces no score. Project attainment is not a measure of national outcomes or causal effects.

**Download briefing** saves an internal plain-text copy with the evidence revision, references, relevant targets and any available AI interpretation. A fresh server read checks the evidence revision before download. A changed revision requires review. Store downloaded copies privately. They do not update after download.

## Predictive analysis

The server compares the selected period with the preceding two periods of the same frequency, including across calendar years. All three must have verified scores and the same set of project IDs, countries, fields, units, goals, baselines and targets. A missing period or a changed comparison group suppresses the projection. Scores use Phase 28 project weighting.

For equally spaced readings A, B and C, the least-squares slope is (C − A) / 2. The next-period scenario is their mean plus twice this slope, bounded to 0–100. The check shown beside it measures the absolute error of projecting C from A and B alone, with the same bounds. For example, 90, 70 and 50 give a next reading of 30 and a last-step error of zero. This single check does not establish statistical confidence. The model cannot anticipate shocks, policy changes, seasonality or revised targets. Projections never enter verified scores, awards, rankings or public datasets.

## AI expenditure and privacy

The report remains usable without AI. A paid draft requires administrator authorization, explicit confirmation by the requester and an eligible [research worker](HOSTED_RESEARCH.md). Use **Queue AI report** and then **Refresh briefing** to check the job. No drafting requests are initiated by page loads, downloads, watches or forecast calculations.

The model receives anonymized aggregate references for the portfolio, up to five lowest goal scores, an available projection, project count, periods and predefined research questions. Original article text, review notes, institutional names, account IDs, URLs and keys stay out of the prompt. The application supplies the numbers, citations and trend calculation. The existing AI response validator checks the reference list and restricts the title, interpretation and follow-up question. Staff must review model output before relying on it.

The worker reserves the existing per-run ceiling and enforces daily, monthly, user and call limits. A confirmed response is metered even if its content fails validation. Exhausted budgets defer dispatch for an hour. Unconfirmed usage stays reserved for administrator reconciliation in Operations. Identical account and evidence bindings cannot be billed a second time. The gateway only serves a draft matching the current evidence revision, scope and framework. Revision changes can make earlier drafts inaccessible. A draft is never automatically published.

## Automated intelligence alerts

Use **Monitor this briefing** to save a threshold of 1–100 for the exact selected period and filters. Each account can monitor up to 20 scopes. Start a separate watch for a new reporting period. The worker checks immediately when available and then hourly. Queue delays and a paused worker can delay checks. Choose **Open scope** to inspect the latest evidence or **Stop watch** to remove a subscription.

The first check alerts on missing evidence, a current score below the threshold or a projected shortfall. Current shortfalls take precedence over future ones. A score exactly at the threshold passes the current check. A first healthy check is silent. Later transitions, including recoveries, generate one inbox notification per status change. Repeated checks in the same status stay silent. A scope that exceeds processing limits is deferred, without inventing a score. Loss of staff access stops processing.

Notices include a short watch identifier and status. They omit the monitored name, metrics and underlying evidence. Email uses the [existing notification service](HOSTED_NOTIFICATIONS.md) with prior consent and delivery checks. No additional email channel is required. Stopping a watch prevents future checks and does not retract previously issued notices.

## Coolify activation

1. Preserve a tested backup and its matching release. Run `pnpm schema:plan`, `pnpm schema:apply` and `pnpm schema:check` in the separate [migration environment](APPWRITE_COOLIFY.md). Schema v16 adds the private `intelligenceTasks` table for queued drafts, results and watches.
2. Deploy matching gateway, worker and backup builds. Use existing worker AI limits and notification configuration. Phase 30 introduces no new environment variables. Keep the provisioning key out of runtime services.
3. Confirm worker readiness, access isolation, consent handling and a fresh backup on staging. Verify cost reconciliation with a bounded test request before allowing routine paid use. Keep verified input within the annual limits in [continental intelligence](CONTINENTAL_INTELLIGENCE.md). A briefing may read up to three annual portfolios.
4. Run `pnpm qa` for offline fixture coverage. Live Appwrite transactions, provider usage and email delivery require staging checks.
