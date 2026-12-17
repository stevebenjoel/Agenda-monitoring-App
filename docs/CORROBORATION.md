# Phase 27 · Evidence confidence

## Deployment

Keep a verified backup with its matching release. In the separate migration environment follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) and run `pnpm schema:plan`, `pnpm schema:apply` and `pnpm schema:check`. Schema v15 adds private tables `newsChecks` for current decisions and `newsCheckLog` for version history. Deploy matching gateway, worker and backup builds, then test a new backup. Phase 27 adds no credentials, variables, external fetches or AI charges.

## Review a claim

Open Research Director → [Project histories](NEWS_PROJECTS.md) → Investigate evidence. Research, review, management and audit staff can inspect the evidence. Scores are computed on request for the current active reports. More than 100 indexed reports in a case stops the calculation to avoid partial scoring.

1. Compare the original stories, cited records, attribution and ownership. A reviewer records the editorial owner, origin URL, origin type, reporting period and checks performed for each report. Use the same owner spelling and stable public URLs. Never enter private links or access tokens. Reviewers must inspect documents themselves. The application validates URL format only.
2. Use a consistent reporting period (year, quarter or month) for equivalent claims. Each report currently has one period. Leave mixed or ambiguous periods unassigned until clarified. An unassigned account blocks scoring of that field across periods.
3. Compare stage, beneficiaries, investment, output, implementer, funder and location. Different sets of values in the same field and period open an investigation. Exact comparisons normalize Unicode and whitespace. Check units, names, language, dates and geography manually. A wording difference can trigger a false alarm. Figures are never summed.
4. Record the investigation or mark a claim disputed. Resolution requires a reviewer distinct from all current appraisers of that claim, a cited HTTPS record, a note and selection of one observed account. A changed report, assignment or appraisal changes the evidence fingerprint and prevents carrying the decision over to changed evidence. Each write checks the version and records the actor and audit event.
5. Refresh after other reviewers make changes. Evidence confidence stays internal and does not publish claims, verify projects or affect institutional scores and awards.

## How independence works

Shared publisher domains, article hosts, recorded owners, underlying URLs, Phase 26 duplicates and copied summaries link reports transitively. The summary comparison checks identical text of at least 45 characters or 75% overlap of the smaller set of four-word sequences with at least ten distinct sequences each. Numbers are masked for this overlap test only. Inspect shared signals and compare figures even when wording matches. Translations, paraphrases and undisclosed ownership can evade detection. Shared hosting and boilerplate can overgroup sources.

Only identity-checked original reporting and primary sources support the chosen account. Each supporting group contributes once, using its lowest-credibility eligible supporter. Unknown and syndicated reports remain visible for conflict detection. Mark rewrites as syndicated and identify the common origin even if they appear under different headlines.

## Default confidence rules

| Component | Weight | Rating |
| --- | ---: | --- |
| Credibility | 20 | Mean of representative assessments, 25 points each for identity, editorial standards, corrections and track record |
| Independence | 25 | Supporting groups divided by the greater of three or the minimum, capped at 100% |
| Primary documentation | 25 | 100 if any representative cites a primary document for this field, otherwise zero |
| Agreement | 15 | Supporting groups as a percentage of all groups reporting the field in that period |
| Context | 10 | Mean of geographic and period checks, 50 points each |
| Transparency | 5 | Percentage of representatives with attribution and interests disclosed |

The score is the rounded weighted mean of integer component ratings. Open or disputed conflicts and fewer than two independent supporting groups withhold the default score. The default bands start at 0 (Insufficient), 40 (Limited), 60 (Moderate), 75 (High) and 90 (Very high). Administrators can change the four cutoffs, minimum (2–10) and positive whole weights totaling 100 under Confidence rules. Changes apply to all projects on the next read. These are provisional review rules, without statistical calibration.
