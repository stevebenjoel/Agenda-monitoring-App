# Phase 47 • Research quality and verification

Deploy the same revision to the website and private AU55 worker. Existing Appwrite tables, host permissions, paid AI controls, cost limits, release approvals and model settings apply. No new variables or schema migration are required. Older workers omit the new diagnostic fields. No previous job is submitted again by this change.

## Staff workflow

1. Open **Administration → Research Director → News & sources → Research quality**. Choose an analysis state. Counts include all versions. Each page summarises up to 40 jobs in creation order. Counts and pages are separate reads. Use **Reload snapshot** after processing or a source correction.
2. Expand a row for job ID, age and disposition. Only active, matching stories can show titles, original publisher hosts and accepted draft languages. Country describes collection scope. The publisher can be unknown when a feed supplies no publisher URL. A country or a feed is not evidence of source independence.
3. Administrators and auditors can reconcile metered page costs against indexed leads. The denominator covers matching indexed jobs on that page. A page filtered to Draft omits rejected costs. Use all states for a mixed sample. Open reservations require reconciliation and are excluded from recorded costs. Do not extrapolate a page to the whole backlog.
4. Review original language, translation, quotes, units, period and claimant in **News inbox**. Other stories have no project index by design. For a missing index, first verify the source is active and the digest is current. Investigate the original story and any newer version before considering the existing controlled index repair procedure.
5. In **Project histories**, review the next step for each claim. Assign a sourced period, group syndicated copies, verify publisher identity and ownership, document location and timing, and investigate disagreements. The latest Operations batch shows withheld reasons and conflicts separately. A support count never authorizes a score or release. Follow [corroboration](CORROBORATION.md) and [independent publication review](PUBLIC_INTELLIGENCE.md).

## Rejected or interrupted analysis

A new metered rejection records the first failed check. Malformed JSON, fields, language, unsafe text, numbers, quote type, classification, goal references and size have separate messages. The worker accepts a single complete JSON object in an optional Markdown code fence. Extra prose and unrecognized fields fail. Rejections store no raw reply. Earlier generic reasons remain unchanged. Unknown provider usage retains the reservation. Inspect Operations before any reconciliation. Do not replay rejected drafts automatically.

The parser preserves canonical accent variants by recovering the original source span. Numeric comparisons retain signs, decimal groups, count multiplicity and percent markers, including Arabic digit forms. Exact translated unit equivalence applies only to supported counts in the same field and period. Formatting variations can still require manual review. Numeric matching cannot establish meaning, attribution or accuracy.

**Budget behaviour.** The first budget denial defers the selected job and suspends further analysis scans on that worker until the applicable UTC daily or monthly boundary. Open holds allow an earlier check after one minute. A restart discards the worker wait. Persisted wake times and transactional reservations remain authoritative. Other collection work continues. The wait is visible in the Operations heartbeat and worker status. No change to provider pricing or budget authorization is implied.

## Statistical audit

Open **Refresh audit** in News & sources. Inspect the provider count, filter by state and follow a code to its source and release. An unscheduled code may have bundled data. An empty response records missing data. A current checkpoint alone cannot prove the stored values are intact.

Run the following in the deployed worker container for a deeper read-only check.

```sh
node backend/worker.mjs --audit-indicators
```

The command validates bundled provenance and checks stored data in batches of ten series. It checks chunk order and digest, known bulk archive identity for the same release, country, year and value bounds. Retained data from a prior refresh can be checked even during a retry. Counts for stored and bundled observations overlap. Never add them together. The command returns a nonzero status for incomplete coverage, flagged rows, unknown jobs or failures. Recheck flagged codes after a concurrent refresh. Source truth and independent statistical comparability require separate review. Avoid frequent polling of the deep audit.

## Evaluation and release gates

Run `node --test tests/extraction-eval.test.mjs tests/research-quality.test.mjs`. Synthetic parser checks cover five languages, two valid variants and nine invalid variants per language. These tests measure acceptance and rejection of controlled inputs. They cannot establish model precision or translation fidelity in production.

Before a model change, have fluent independent reviewers label permitted examples by source language, target, category, field, unit, reporting period and supporting span. Include misleading and duplicated reports, no-project items and conflicting dates. Separate calibration examples from a held-out set. Agree minimum per-language thresholds before evaluation. Report the sample size, claim precision and recall, exact quote accuracy, translation errors, abstentions and cost per usable finding. Never improve a pass rate by removing the source checks.

See the [strategic crosswalk](STRATEGIC_TRACEABILITY.md) and [delivery plan](PHASE47_ROADMAP.md). New deployments should first compare a small authorized batch with the historical baseline, including reasons by language where known. Do not turn on new external services or paid replays as part of this check.
