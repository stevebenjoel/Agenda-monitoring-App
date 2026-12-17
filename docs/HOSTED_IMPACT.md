# Hosted impact assessments and participation · Phase 12

This is an internal, independent Agenda 2063 Development Impact Index (ADII) workflow. Each assessment covers one institution's verified project for one reporting year. The application does not publish rankings or combine projects into an institution-wide score.

## Setup and review

1. Keep the [gateway](APPWRITE_COOLIFY.md) and [worker](HOSTED_RESEARCH.md) offline until staging is authorized. No additional secrets are required. Verify schema v11 before starting either service. The additive tables are cycles, contributions, surveys and scorecards. The existing methods table stores immutable methodology versions. File-backed publication tables remain separate.
2. Discover and independently verify the [project evidence](HOSTED_DISCOVERY.md). An administrator with staff MFA opens Administration → Impact assessments, confirms institutional identity, non-political eligibility and permission to show the label, then selects the project, weights, scope and rationale. Each round freezes a new method version. To change the method, close the round and open another. Previous contributions do not carry over.
3. Verified members visit /participate. Observations, corrections, cited document excerpts and questionnaire answers require explicit consent. Project labels are visible to verified members. Participants see their receipts and review notes. Reviewers see submission text without profile fields. Members can withdraw even after closure. Withdrawal removes the payload and review note from the contribution row. The receipt hash, account link, audit events, earlier scorecard summaries and backups can persist. Set retention and deletion procedures before collecting real submissions.
4. Reviewers must confirm the original document, publisher, locator, population, baseline, units and reporting period independently. A hash identifies the submitted content. It cannot establish authenticity. Contributors cannot decide their own submissions. Only verified documents supply measurements. Other input may prompt follow-up research. Reviewers can revoke documents. A reviewer who neither opened the round nor supplied verified documents can record the internal result.
5. New or revoked project evidence can suspend the round. Check the source registry before opening another round. Withdrawing, contradicting or revoking a measurement changes the computed assessment and marks affected records as superseded. Closing a round stops submissions and removes it from active views.

## Proposed methodology

| Criterion | Initial weight | Input |
| --- | ---: | --- |
| Outcomes | 30 | Change from baseline divided by planned change |
| Alignment | 20 | Mapped commitments divided by applicable commitments |
| Inclusion | 15 | Distinct people reached divided by the eligible target |
| Sustainability | 15 | Outputs operating after 12 months divided by outputs due |
| Transparency | 10 | Verified disclosures divided by required disclosures |
| Scalability | 10 | Successful replications divided by planned replications |

Six positive integer weights must total 100. An indicator-specific methodology can exclude scalability. The denominator is the sum of applicable weights. Each criterion uses 100 × (actual − baseline) / (target − baseline), bounded to 0–100. Only outcomes allow a nonzero baseline. The final weighted mean is rounded to two decimal places. Missing measurements and disagreement between verified values withhold the score. Identical measurements receive no extra weight. Delivery must be in implementation or completed. Defaults remain configurable and subject to approval.

## Questionnaires

A researcher selects an audience and language. Institution, community, expert and inspection templates are available in English, French, Portuguese, Swahili and Arabic. The audience guides wording. All verified members can respond to approved forms. Each version expires 30 days after creation and accepts one active response per account. A conditional citation field appears when a respondent indicates that a record is available.

Gap questions prioritize conflicting and missing criteria. Optional AI rewriting uses the shared worker budget and global paid switch. Only the language, audience and predefined gap questions go to the provider. The model must return a single questions array with one short question per supplied gap. The worker validates structure and applies text filters. A different reviewer must check privacy, neutrality, language and meaning before approval. If AI is unavailable, disabled or rejected, the original gap questions remain available for review. An uncertain dispatch retains the reservation for administrator reconciliation in Research Director → Operations. Refresh the assessment after worker processing.

## Limits and staging checks

The pilot takes typed excerpts up to 1,500 characters, aggregate integer measurements and short answers. It does not accept binary evidence uploads. Pattern checks cannot identify every sensitive disclosure. Keep confidential records out of the system. The interface lists 100 recent open cycles, 100 recent personal receipts, 50 eligible source records, 50 surveys and 50 scorecards per selected round where applicable. The round limit is 500 submissions including withdrawn entries.

Run `pnpm test`, `pnpm build`, `pnpm test:deployment` and `pnpm test:browser`. The hosted tests simulate Appwrite, the catalogue and model. In isolated staging, repeat with separate administrator, researcher, reviewer and member accounts. Verify MFA, cross-account access denial, concurrent decisions, lost model responses, failed commits, duplicate prevention, revoked evidence, backups and restoration before rollout.
