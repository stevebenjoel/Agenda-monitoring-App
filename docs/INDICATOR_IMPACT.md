# Phase 40 · Indicator-linked impact and awards

All 827 [registry definitions](INDICATORS.md) can be selected across the assessment and project review workflows. One assessed outcome or verified project measure can carry one indicator code. A project with several measures may contribute to different series. A link records a reviewed contribution to a goal. It does not establish that the institution caused a change in a national statistic.

## Assessments

In **Impact assessments → Open an assessment**, choose a verified project and an outcome under the same Agenda goal. Check the source and record the project unit, baseline, target and rationale. Confirm the link before opening. The method freezes the definition fingerprint and the national reference available for the project country and year. A missing national observation is shown as missing. Changes to national data leave the frozen method and score intact.

For the outcome criterion, participants provide an actual value in the frozen unit and cite the underlying document. The reviewer must be independent of the submitter. Verified progress is `100 × (actual − baseline) / (target − baseline)`, bounded to 0–100. Decimal and decreasing targets are supported. For instance, reducing downtime from 10.5 hours to 5.5 against a target of 0.5 earns 50 points for the outcome. The configured weights, other five criteria, checks for conflicting evidence and independent recording still apply.

## Project scores and institutional rankings

1. In **Verify delivery and target**, confirm an independently supported Agenda goal and choose a corresponding registry series. Explain the contribution, verify the source and enter the project benchmark. Provide the matching institution registry ID for institutional attribution.
2. The system recalculates target attainment from corroborated delivery. Existing rules for counts, percentages and beneficiary targets apply. A changed definition, disputed evidence or withdrawn benchmark prevents a stale score from qualifying. An approved correction retains the alignment and goes through the benchmark checks again.
3. Use **Development progress** or **Live intelligence** to filter the portfolio. On the public intelligence page and country profiles, the same filter applies to independently released results. The release includes the code. Private review notes, contribution explanations and frozen national references stay out of public releases.
4. Filters apply before aggregation. Each project receives the mean of its qualifying measures and carries equal weight in its institution's score for that period. These rankings compare progress toward documented targets. Targets may differ in difficulty and units. Missing evidence earns no ranking.

## Award nominations

Choose an **Eligibility indicator** when scheduling an [award round](HOSTED_AWARDS.md). The signed rules restrict manual nominations to current independently recorded assessments with that outcome code. Automatic nominations calculate each institution's annual score using only current published measures for the chosen code, excluding monthly and quarterly duplicates. Project minimums, thresholds, area, category and conflict rules continue to apply. The system checks the underlying records again before accepting a shortlist.

Existing assessments, benchmarks and rounds retain their original scope. Leave the indicator blank to keep the wider scope. Historical evidence requires review before it can qualify for a specific series. National values, including contextual indicators, never independently produce points or nominations.

## Operations and verification

This phase uses existing Appwrite records, access controls and worker schedules. It adds no Coolify variables or database migrations. Existing release and review capacity limits remain in effect. The catalogue describes available measures, and actual coverage depends on reviewed evidence.

Run `pnpm qa` for the full local suite. The tests in `tests/indicator-impact.test.mjs` check the registry, frozen readings, review gates, release privacy and nomination eligibility. The simulated hosted flow in `tests/deployment.mjs` checks project alignment, assessment creation and public ranking filters.
