# Requirements traceability

The [implementation handoff](specifications/README.md) pairs the original baseline with the 19 December 2026 strategic addendum. The [strategic crosswalk](STRATEGIC_TRACEABILITY.md) maps the supplement to this matrix. [Phase 49.13](PHASE49_13.md) adds screening diagnostics and private evidence briefs. [Phase 49.12](PHASE49_12.md) adds eight local intelligence controls. [Phase 49.11](PHASE49_11.md) adds rights review, local metadata and benchmark selection. [Phase 49.10](PHASE49_10.md) adds six publisher and preview controls. [Phase 49.9](PHASE49_9.md) adds eight local research and benchmark controls. [Phase 49.8](PHASE49_8.md) adds local screening and staged deployment reminders. [Phase 49.7](PHASE49_7.md) adds ten expenditure controls. [Phase 49.6](PHASE49_6.md) adds six supervised research controls. [Phase 49.5](PHASE49_5.md) extends publisher discovery and pilot controls. [Phase 49.4](PHASE49_4.md) adds direct GPT-6 Luna with shared controls. [Phase 49.3](PHASE49_3.md) adds eight AI reliability and deployment controls. [Phase 49.2](PHASE49_2.md) adds five controls for rights and official evidence. [Phase 49.1](PHASE49_1.md) adds seven implementation records to Phase 49. CI checks both original files. Its IDs and acceptance criteria remain in effect.

Baseline v1.0, 16 December 2026. IDs reference section and original line in Agenda_2063_Monitor_Master_Codex_Implementation_Specification.md. The source paragraph governs each row, including clauses beyond the excerpt. A planned target is a component and acceptance scenario, not an existing test. Compound requirements remain open until all clauses pass.

## Local implementation and verification scope

|ID|Scope|Location|Acceptance evidence|
|---|---|---|---|
|ARD-01|Automatic fixture intake and source agreement|research/catalog.mjs, engine.mjs|tests/research.test.mjs — discovery and citations|
|ARD-02|Plan and source policy|research/plan.mjs|tests/research.test.mjs — invalid tools and cycles|
|ARD-03|Persistent checkpoints and retrieval caps|research/engine.mjs|tests/research.test.mjs — pause and restart|
|ARD-04|Notes and scheduled follow-up|research/engine.mjs|tests/research.test.mjs — recheck idempotency|
|ARD-05|Retry ceiling and cancellation|research/engine.mjs|tests/research.test.mjs — deadlines|
|ARD-06|Model failure handling and daily limits with test doubles|research/model.mjs, engine.mjs|tests/research.test.mjs — outage and concurrent reservations|
|ARD-07|Local request restrictions|research/local.mjs|tests/research.test.mjs — origin, host, size, role|
|ARD-08|Local operator workflow|src/main.tsx|tests/browser.mjs — Edge desktop and 360px|
|ARD-09|Real model, approved external data, Appwrite auth, shared hosting|Blocked|Await approved configuration and live smoke tests|
|ARD-10|Versioned goals, selected targets and classifier|research/framework.mjs|tests/phase2.test.mjs — numbering, ambiguity and abstention|
|ARD-11|Mapping decisions and search|src/Framework.tsx, research/engine.mjs|tests/browser.mjs and tests/phase2.test.mjs — select, reject invalid IDs and search|
|ARD-12|Opt-in contextual series|research/connectors.mjs|tests/phase2.test.mjs and docs/RESEARCH_PHASE_2.md — provider contracts, scope, limits and isolation|
|ARD-13|Grounded review with test doubles|research/brief.mjs, research/model.mjs|tests/phase2.test.mjs — exact citations, quota and fallback|
|ARD-14|Local discovery, source approvals, versioning and scheduler|research/discovery.mjs|tests/intelligence.test.mjs — grant, revoke, retry, resume and replay|
|ARD-15|Institutional leads and role attribution|research/graph.mjs|tests/intelligence.test.mjs — separate IDs, reversible merge and conflicts|
|ARD-16|Graph projection and explorer|research/graph.mjs, src/Intelligence.tsx|tests/intelligence.test.mjs and tests/browser.mjs — edge integrity, paths and citations|
|GEO-01|55 AU members, five regions and offline map|data/members.mjs, data/build-atlas.mjs, src/Atlas.tsx|tests/atlas.test.mjs and tests/browser.mjs — membership, geometry, no API and map navigation|
|GEO-02|Country profiles, indicator series, regional comparison and CSV|src/atlasData.ts, src/Atlas.tsx|tests/atlas.test.mjs and tests/browser.mjs — coverage, dashboard, selections and export|
|GEO-03|Scenario gaps and missing observations|src/atlasData.ts, src/Atlas.tsx|tests/atlas.test.mjs and tests/browser.mjs — paired differences, shortfall and missing data|
|PUB-01|Snapshot drafts, review, withdrawal, CSV and print|research/editorial.mjs, src/Studio.tsx|tests/editorial.test.mjs and tests/browser.mjs — monthly idempotency, notes and print layout|
|PUB-02|Five-language questions, evidence and history|research/briefing.mjs, research/peers.mjs|tests/editorial.test.mjs — locale parity, peer selection, refusal, feedback and deletion|
|PUB-03|Model-selected summaries with test doubles|research/editorial.mjs|tests/editorial.test.mjs — invented IDs, fallback and shared allowance|
|PUB-04|Local speech and readable fallback|src/ReadAloud.tsx|tests/browser.mjs — native voice enumeration and simulated playback controls|
|IMP-01|Eligibility, coverage, weighted scoring and frozen versions|research/assessment.mjs|tests/impact.test.mjs — missing, conflict, cap and reweighting|
|IMP-02|Local moderation and snapshots|research/participation.mjs|tests/impact.test.mjs — consent, review, appeal, restart and stale records|
|IMP-03|Multilingual gap questionnaires|research/questionnaire.mjs|tests/impact.test.mjs — model doubles, allowance, versions and expiry|
|IMP-04|Local participant and reviewer interface|src/Impact.tsx|tests/browser.mjs — draft, freeze, submit, moderate and respond|
|AWD-01|Annual rounds, evidence and nominations|research/awards.mjs, participation.mjs|tests/awards.test.mjs — cohort, stale cards, deadlines and replacement round|
|AWD-02|Local voting and adjudication|research/awards.mjs|tests/awards.test.mjs — SQL uniqueness, expiry, replay, holds and appeals|
|AWD-03|Judging and certification|research/awards.mjs|tests/awards.test.mjs — citations, quorum, ties, altered ballots, two approvals and revocation|
|AWD-04|Local awards interface|src/Awards.tsx|tests/browser.mjs — assessment to shortlist and voting with isolated time|
|WEB-01|Public atlas, indicators, directory and framework|packages/shared/src/Portal.tsx, src/Atlas.tsx|tests/portal.test.mjs and browser.mjs — fixture consistency, profile filtering and 360px layout|
|WEB-02|Local sessions, permissions and account administration|research/portal.mjs, local.mjs|tests/portal.test.mjs — expiry, secret handling, rotation, revocation and denial across private endpoints|
|WEB-03|Institution representation and publication|packages/shared/src/Portal.tsx, apps/admin/src/Dashboard.tsx|tests/portal.test.mjs and browser.mjs — organization scope, independent review, publication and withdrawal|
|WEB-04|Operational and governance dashboards|apps/admin/src/Dashboard.tsx|tests/browser.mjs and portal.test.mjs — live counters, permission-specific responses and role management|
|APP-01|Schema v11 and bucket policy|backend/schema.mjs, migrate.mjs|tests/appwrite.test.mjs — SDK with simulated transport, repeated apply and drift detection|
|APP-02|Appwrite identity, staff MFA, review and private attachments|backend/service.mjs, sdk.mjs|tests/appwrite.test.mjs — session and role gates, file integrity, ownership and projection|
|APP-03|Runtime configuration, request protections and offline behavior|backend/config.mjs, server.mjs, runtime-check.mjs|tests/appwrite.test.mjs, runtime.test.mjs and deployment.mjs — host, origin, limits, cookies, CSP and offline service|
|BIL-43|Premium registry comparisons, institutional licensing and revenue monitoring|backend/premium.mjs, backend/billing.mjs, src/Billing.tsx|tests/premium.test.mjs and deployment.mjs - scope, revocation and usage|
|NTF-42|Personalized indicator alerts, email summaries and multilingual dissemination|backend/indicator-alerts.mjs, backend/notifications.mjs, backend/press.mjs, src/Inbox.tsx|tests/notifications.test.mjs and press.test.mjs - thresholds, opt-out and multilingual bundles|
|LIC-495|CC BY 3.0 credit and exception screening|backend/article-rights.mjs, backend/schema.mjs, src/FullResearch.tsx|tests/phase495.test.mjs — article attribution and withdrawal|
|HINT-495|RSS and Atom licence discovery|backend/feeds.mjs, backend/news.mjs|tests/phase495.test.mjs — signals cannot authorize retrieval|
|LINK-495|Direct publisher review and canonical resolution|backend/preflight-news.mjs, backend/pilot-review.mjs|tests/phase495.test.mjs — exact hosts, conflicts and existing holds|
|INST-495|Institutional leads and priority|backend/institutions-index.mjs, backend/full-research.mjs|tests/phase495.test.mjs — reviewed domains, scope and expiry|
|GRANT-495|Permission revision tracking and review|src/Pilot.tsx, backend/bridge.mjs|tests/phase495.test.mjs and deployment.mjs — access controls, history and filters|
|EXPAND-4913|Review source opportunities|backend/institutions-index.mjs, src/MetadataReview.tsx|tests/phase4913.test.mjs, tests/public-qa.mjs — source-opportunities|
|EXCLUDE-4913|Diagnose exclusions|backend/metadata-archive.mjs, src/MetadataReview.tsx|tests/phase4913.test.mjs, tests/public-qa.mjs — archive-exclusions|
|HOLD-4913|Inspect held stories|backend/research-review.mjs, src/MetadataReview.tsx|tests/phase4913.test.mjs, tests/public-qa.mjs — archive-holds|
|LANG-4913|Review multilingual signals|backend/local-claims.mjs, src/MetadataReview.tsx|tests/phase4913.test.mjs, tests/public-qa.mjs — local-languages|
|FAMILIES-4913|Check source families|backend/local-claims.mjs, src/MetadataReview.tsx|tests/phase4913.test.mjs, tests/public-qa.mjs — source-families|
|BRIEF-4913|Read a private evidence brief|backend/metadata-archive.mjs, src/MetadataReview.tsx|tests/phase4913.test.mjs, tests/public-qa.mjs — evidence-brief|
|YIELD-4913|Measure research conversion|backend/metadata-archive.mjs, src/MetadataReview.tsx|tests/phase4913.test.mjs, tests/public-qa.mjs — research-conversion|
|GUARDS-4913|Check screening safeguards|backend/preflight-news.mjs, src/MetadataReview.tsx|tests/phase4913.test.mjs, tests/public-qa.mjs — screening-controls|
|ARCHIVE-4912|Review archived metadata|backend/metadata-archive.mjs, src/MetadataReview.tsx|tests/phase4912.test.mjs, tests/public-qa.mjs — historical-screening|
|CONTINUOUS-4912|Monitor continuous screening|backend/director.mjs, src/MetadataReview.tsx|tests/phase4912.test.mjs, tests/public-qa.mjs — continuous-screening|
|DIRECTORY-4912|Inspect institutional sources|backend/institutions-index.mjs, src/MetadataReview.tsx|tests/phase4912.test.mjs, tests/public-qa.mjs — institutional-directory|
|WORKS-4912|Limit rights to publications|backend/publication-scope.mjs, src/Pilot.tsx|tests/phase4912.test.mjs, tests/public-qa.mjs — exact-publications|
|OFFICIAL-4912|Check official series|backend/registry.mjs, src/MetadataReview.tsx|tests/phase4912.test.mjs, tests/public-qa.mjs — official-connectors|
|CLAIMS-4912|Inspect local claims|backend/local-claims.mjs, src/MetadataReview.tsx|tests/phase4912.test.mjs, tests/public-qa.mjs — local-claims|
|COMPARE-4912|Check claim comparisons|backend/local-claims.mjs, src/MetadataReview.tsx|tests/phase4912.test.mjs, tests/public-qa.mjs — metadata-comparison|
|PRODUCTIVITY-4912|Track research productivity|backend/sdk.mjs, backend/metadata-archive.mjs, src/MetadataReview.tsx|tests/phase4912.test.mjs, tests/public-qa.mjs — research-productivity|
|TERMS-4911|Assess publisher policies|backend/article-rights.mjs, src/Pilot.tsx|tests/phase4911.test.mjs, tests/public-qa.mjs — publisher-coverage|
|EXCEPT-4911|Investigate content exceptions|backend/article-rights.mjs, src/Pilot.tsx|tests/phase4911.test.mjs, tests/public-qa.mjs — article-exceptions|
|SOURCES-4911|Find alternative sources|backend/research-review.mjs, src/Pilot.tsx|tests/phase4911.test.mjs, tests/public-qa.mjs — priority-sources|
|META-4911|Review feed metadata|backend/research-review.mjs, src/Pilot.tsx|tests/phase4911.test.mjs, tests/public-qa.mjs — metadata-signals|
|NOTES-4911|Record rights evidence|backend/preflight-news.mjs, src/Pilot.tsx|tests/phase4911.test.mjs, tests/public-qa.mjs — evidence-notes|
|FIVE-4911|Inspect benchmark candidates|backend/supervision.mjs, src/Pilot.tsx|tests/phase4911.test.mjs, tests/public-qa.mjs — candidate-shortlist|
|DECL-4910|Check licence declarations|backend/article-rights.mjs, src/Pilot.tsx|tests/phase4910.test.mjs, tests/public-qa.mjs — article-declarations|
|LINK-4910|Review indirect links|backend/preflight-news.mjs, src/Pilot.tsx|tests/phase4910.test.mjs, tests/public-qa.mjs — publisher-aliases|
|DEDUP-4910|Review skipped duplicates|backend/preview-filter.mjs, src/Pilot.tsx|tests/phase4910.test.mjs, tests/public-qa.mjs — preview-duplicates|
|HOLDS-4910|Check excluded reservations|backend/preview-filter.mjs, backend/supervision.mjs, src/Pilot.tsx|tests/phase4910.test.mjs, tests/public-qa.mjs — preview-holds|
|LEADS-4910|Find publisher evidence|backend/rights-review.mjs, backend/feeds.mjs, src/Pilot.tsx|tests/phase4910.test.mjs, tests/public-qa.mjs — publisher-signals|
|GUIDE-4910|Investigate exclusions|backend/publisher-guidance.mjs, backend/bridge.mjs, src/Pilot.tsx|tests/phase4910.test.mjs, tests/public-qa.mjs — preview-guidance|
|VALID-499|Check earlier models|backend/research-packets.mjs, backend/news-analysis.mjs, src/ResearchQuality.tsx|tests/phase499.test.mjs, tests/public-qa.mjs — validated-reuse|
|SIMILAR-499|Compare similar headlines|backend/local-research.mjs, backend/research-packets.mjs, backend/news-analysis.mjs, src/ResearchQuality.tsx|tests/phase499.test.mjs, tests/public-qa.mjs — similar-headlines|
|NAMES-499|Identify names locally|backend/local-research.mjs, backend/research-packets.mjs, backend/news-analysis.mjs, src/ResearchQuality.tsx|tests/phase499.test.mjs, tests/public-qa.mjs — local-names|
|COMPACT-499|Check selected passages|backend/research-packets.mjs, backend/full-research.mjs, src/FullResearch.tsx|tests/phase499.test.mjs, tests/public-qa.mjs — compact-passages|
|TOKENS-499|Check generation limits|backend/research-packets.mjs, backend/full-research.mjs, src/FullResearch.tsx|tests/phase499.test.mjs, tests/public-qa.mjs — output-limits|
|DELTA-499|Review article updates|backend/research-packets.mjs, backend/full-research.mjs, src/FullResearch.tsx|tests/phase499.test.mjs, tests/public-qa.mjs — article-updates|
|SIMULATE-499|Simulate research costs|backend/pilot-review.mjs, backend/supervision.mjs, src/Pilot.tsx|tests/phase499.test.mjs, tests/public-qa.mjs — cost-simulation|
|BENCH-499|Review five articles|backend/pilot-review.mjs, backend/supervision.mjs, src/Pilot.tsx|tests/phase499.test.mjs, tests/public-qa.mjs — five-benchmark|
|LOCAL-498|Review local screening|backend/local-research.mjs, backend/news-analysis.mjs, backend/research-quality.mjs, src/ResearchQuality.tsx|tests/phase498.test.mjs, tests/public-qa.mjs — local-screening|
|REUSE-498|Inspect a reused draft|backend/local-research.mjs, backend/news-analysis.mjs, backend/research-quality.mjs, src/ResearchQuality.tsx|tests/phase498.test.mjs, tests/public-qa.mjs — draft-reuse|
|COPIES-498|Review repeated excerpts|backend/local-research.mjs, backend/news-analysis.mjs, backend/research-quality.mjs, src/ResearchQuality.tsx|tests/phase498.test.mjs, tests/public-qa.mjs — repeat-excerpts|
|SELECT-498|Understand selection order|backend/local-research.mjs, backend/news-analysis.mjs, backend/research-quality.mjs, src/ResearchQuality.tsx|tests/phase498.test.mjs, tests/public-qa.mjs — local-priority|
|ORIGINAL-498|Check original article exclusions|backend/local-research.mjs, backend/preflight-news.mjs, backend/full-research.mjs|tests/phase498.test.mjs, tests/public-qa.mjs — original-screening|
|DEPLOY-498|Manual worker deployment reminders|backend/reliability.mjs, apps/admin/src/Director.tsx|tests/phase493.test.mjs — reminder, completion and real failures|
|COST-497|Read AI costs|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — ai-costs|
|TAGS-497|Compare charge groups|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — charge-groups|
|HISTORY-497|Check historical costs|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — historical-costs|
|SWITCH-497|Choose AI modules|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — spending-controls|
|QUEUE-497|Control the news queue|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — excerpt-quarantine|
|TRIP-497|Review quality stops|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — quality-stops|
|YIELD-497|Review cost per result|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — research-costs|
|SEARCH-497|Monitor search spending|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — search-spend|
|ECON-497|Check economy limits|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — economy-mode|
|BILL-497|Compare provider statements|backend/economy.mjs, backend/expenditure.mjs, src/Expenditure.tsx|tests/phase497.test.mjs, tests/deployment.mjs — billing-check|
|PACE-496|Shared per-publisher request delays|backend/pacing.mjs, backend/worker.mjs, backend/news.mjs|tests/phase496.test.mjs — exact hosts, restart and simultaneous access|
|LIMIT-496|Administrator-started bounded previews|backend/supervision.mjs, backend/preflight-news.mjs|tests/phase496.test.mjs — persistent caps, stops and expiry|
|OPEN-496|Open licence discovery across active feeds|backend/rights-review.mjs, src/Pilot.tsx|tests/phase495.test.mjs, tests/phase496.test.mjs — current signals and holds|
|RIGHTS-496|Permission scope and renewal intelligence|backend/rights-review.mjs, backend/bridge.mjs|tests/phase496.test.mjs — missing uses, expiry and revision mismatch|
|QUALITY-496|Preview extraction, attribution and geography|src/Pilot.tsx, backend/supervision.mjs|tests/phase496.test.mjs, tests/public-qa.mjs — outcomes, counts, paired guidance|
|GATE-496|Separate pilot approval and expenditure gates|backend/full-research.mjs, backend/supervision.mjs|tests/full-research.test.mjs, tests/phase496.test.mjs — eligibility, budget and revocation|
|PLAN-495|Geographic coverage, readiness and costs|backend/pilot-review.mjs, src/Pilot.tsx|tests/phase495.test.mjs and public-qa.mjs — allowances, holds, role visibility and paired guidance|
|AIA-494|Direct Luna and model-specific briefing budgets|backend/openai.mjs, backend/spending.mjs, backend/director.mjs|tests/phase494.test.mjs · strict schema, token limits, pricing and opt-in routing|
|AIB-494|Model access freshness, suspension and incident visibility|backend/reliability.mjs, apps/admin/src/Director.tsx|tests/phase494.test.mjs and phase493.test.mjs · authorization, quota, cooldown and overrun|
|AIC-494|Operator fallback and historical holds|backend/receipts.mjs, src/Pilot.tsx|tests/phase494.test.mjs and phase493.test.mjs · isolated keys, receipt evidence and no duplicate dispatch|
|AID-494|Operator guidance and deployment matching|src/help.json, backend/worker-build.mjs|tests/public-qa.mjs and phase493.test.mjs · paired help links and heartbeat checks. Live billing and builds require operator verification|
|PUB-41|Registry publications, PDF reports, data exports and licensed access|backend/editions.mjs, backend/render-publication.mjs, backend/developer.mjs, src/Publications.tsx|tests/publications.test.mjs and developer.test.mjs - recurring bundles, exports and API coverage|
|IMP-40|Registry-linked project evidence, institutional rankings and scoped award nominations|backend/indicator-links.mjs, backend/progress.mjs, backend/awards.mjs, src/IndicatorField.tsx|tests/indicator-impact.test.mjs and deployment.mjs - signed scope, mappings and evidence gates|
|RES-39|All registry series in autonomous research, Ask, scheduled reports and predictive analysis|backend/studies.mjs, src/study.ts, src/StudyPanel.tsx|tests/studies.test.mjs and deployment.mjs - coverage, projections, frozen editions and questions|
|GEO-38|Registry maps, country dashboards, continental ranks and benchmark gaps|src/IndicatorAtlas.tsx, src/indicatorAnalysis.ts, src/AfricaMap.tsx|tests/indicator-atlas.test.mjs and public-qa.mjs - all series, ranks, scales and missing observations|
|REG-37|Development indicator registry for 55 members and multi-source refresh|backend/registry.mjs, data/observations.mjs, src/Registry.tsx|tests/registry.test.mjs and deployment.mjs - coverage, updates, missing values and filters|
|MED-36|Multilingual press releases, RSS, social publishing and media syndication|backend/press.mjs, backend/distribution.mjs, src/Press.tsx|tests/press.test.mjs and deployment.mjs - publication gates, delivery controls and translation|
|AWD-35|Scheduled announcements, public results, live certificate verification, institutional badges and Hall of Fame|backend/honours.mjs, src/Hall.tsx|tests/honours.test.mjs and deployment.mjs - publication, privacy, revocation, downloads and accessibility|
|AWD-34|Automatic nominations from annual project scores, public voting, independent jury and fraud holds|backend/award-discovery.mjs, backend/awards.mjs, src/HostedAwards.tsx|tests/automatic-awards.test.mjs and deployment.mjs - verified eligibility, conflicts, withdrawal and certification|
|INST-33|Opt-in AI evidence comparison, feedback themes, correction decisions and automatic score and ranking updates|backend/adjudication.mjs, backend/feedback.mjs, src/Adjudication.tsx|tests/participation.test.mjs and deployment.mjs - consent, metering, adjudication and ranking changes|
|INST-32|Institutional verification, private evidence, corrections and citizen observations|backend/participation.mjs, src/Participation.tsx|tests/participation.test.mjs and deployment.mjs - access, withdrawal, target and consent|
|NEWS-31|Public continental releases, headline feed, country profiles, institution rankings and automated bulletins|backend/dispatches.mjs, src/Dispatches.tsx|tests/dispatches.test.mjs and deployment.mjs - consent, withdrawals, RSS, rankings and profiles|
|NEWS-30|AI reports, country and institution briefings, predictive scenarios and intelligence alerts|backend/outlook.mjs, src/Briefings.tsx|tests/outlook.test.mjs and deployment.mjs - evidence, metering, trend coverage and watch transitions|
|NEWS-29|Live continental map, country ranking, institution comparison and Agenda 2063 progress|backend/progress.mjs, src/Continental.tsx, src/AfricaMap.tsx|tests/continental.test.mjs and deployment.mjs - coverage, ties, filters and refresh|
|NEWS-28|Verified indicators, project impact, institution performance and Agenda 2063 tracking|backend/progress.mjs, src/Development.tsx|tests/progress.test.mjs and deployment.mjs - conversion, review, withdrawal and aggregation|
|NEWS-27|Independent corroboration, source credibility, syndication, conflicting claims and configurable confidence|backend/corroboration.mjs, src/Corroboration.tsx|tests/news-projects.test.mjs and deployment.mjs - source families, scores, investigation and reviewer workflow|
|NEWS-26|Project discovery, institutional roles, duplicate detection and history review|backend/news-projects.mjs, news.mjs, src/NewsProjects.tsx|tests/news-projects.test.mjs and deployment.mjs — identity, syndication, chronological reports and assignment review|
|NEWS-25|Multilingual AI news translation, development claims and proposed goal mapping|backend/news-analysis.mjs, spending.mjs, src/NewsAnalysis.tsx|tests/news-analysis.test.mjs and deployment.mjs — simulated translation, grounding, corrections and spending|
|NEWS-24|Global registry, AU feed templates, RSS and Atom collection, source approval and monitoring|backend/feeds.mjs, news.mjs, src/News.tsx|tests/news.test.mjs and deployment.mjs — 55 members, ingestion, approval, failure and suspension|
|ARD-20|Hosted missions, leases, scheduling and independent review|backend/director.mjs, intelligence.mjs, worker.mjs|tests/director.test.mjs, runtime.test.mjs and appwrite.test.mjs — recovery, catch-up, access, conflicts and review|
|ARD-21|Model gate, reservations, usage and reconciliation|backend/spending.mjs|tests/director.test.mjs — concurrent dispatch, timeout, overrun and UTC rollover|
|ARD-23|Bounded catalogue discovery and independent source decisions|backend/discovery.mjs, director.mjs|tests/discovery.test.mjs — schedule, deduplication, integrity, scope and ownership|
|ARD-24|Institutional records and project relationships|backend/discovery.mjs, src/ResearchLibrary.tsx|tests/discovery.test.mjs — syndication, conflict, identity collision and withdrawal|
|ARD-25|Metered AI report drafting, fallback and stale editions|backend/briefs.mjs, spending.mjs, docs/HOSTED_DISCOVERY.md|tests/discovery.test.mjs and deployment.mjs — simulation only. Live catalogue and provider testing pending.|
|ARD-22|Worker monitoring, schedules and controls|apps/admin/src/Director.tsx, docs/HOSTED_RESEARCH.md|tests/deployment.mjs — simulated hosted workflow and mobile width. Live staging pending.|
|IMP-07|Hosted project assessments and versioned methodology|backend/impact.mjs, research/assessment.mjs|tests/hosted-impact.test.mjs — weighted results, exclusions, missing evidence, conflicting measurements and supersession|
|IMP-05|Private consent, document submissions and citizen observations|src/HostedImpact.tsx, backend/impact.mjs|tests/hosted-impact.test.mjs and deployment.mjs — moderation, privacy, duplicate submissions and withdrawal|
|IMP-06|Hosted questionnaire generation and distribution|backend/survey-worker.mjs, research/questionnaire.mjs|tests/hosted-impact.test.mjs and deployment.mjs — paid ceiling, fallback, approval, expiry and responses. Live provider pending.|
|AWD-05|Hosted annual rounds and screened institutional nominations|backend/awards.mjs, impact.mjs|tests/hosted-awards.test.mjs — live assessment checks, permissions, schedule freeze and rollback detection|
|AWD-06|Pseudonymous ballots, holds and appeals|backend/award-view.mjs, awards.mjs|tests/hosted-awards.test.mjs and deployment.mjs — expiry, duplicate attempts, confidential receipts, velocity and independent adjudication|
|AWD-07|Assigned jury, independent audit and certified publication|src/HostedAwards.tsx, research/tally.mjs, docs/HOSTED_AWARDS.md|tests/hosted-awards.test.mjs — recusals, quorum, tampering, two approvals and revocation. Live staging and load tests pending.|
|WEB-14|Hosted evidence releases and profile withdrawal|backend/public.mjs, packages/shared/src/Portal.tsx, src/ResearchLibrary.tsx|tests/public-intelligence.test.mjs, tests/deployment.mjs|
|DAT-14|Continental, regional and country dashboards with citations|src/PublicIntel.tsx, src/atlasData.ts|tests/deployment.mjs|
|ASK-14|Five-language statistical and framework assistance, metered highlight selection|src/AgendaAnswers.tsx, backend/questions.mjs, research/briefing.mjs|tests/public-intelligence.test.mjs, tests/deployment.mjs. Live services pending|
|ADM-15|Hosted accounts, role enforcement, administrator safeguards and session recovery|backend/administration.mjs, backend/service.mjs, apps/admin/src/Administration.tsx|tests/appwrite.test.mjs, tests/deployment.mjs|
|OPS-15|Worker status, storage policy, queues, denial alerts and AI spending|apps/admin/src/Dashboard.tsx, backend/administration.mjs|tests/appwrite.test.mjs, tests/deployment.mjs|
|AUD-15|Security events and linked access decisions|backend/administration.mjs, docs/HOSTED_ADMIN.md|tests/appwrite.test.mjs, tests/deployment.mjs. External retention pending|
|NTF-16|Private alerts, scoped inbox, consent and subscription cancellation|backend/notifications.mjs, src/Inbox.tsx, backend/service.mjs|tests/notifications.test.mjs, tests/appwrite.test.mjs, tests/deployment.mjs|
|EML-16|Opt-in email, recipient checks, replay controls and delivery audit|backend/notifications.mjs, backend/worker.mjs, docs/HOSTED_NOTIFICATIONS.md|tests/notifications.test.mjs. Provider and live delivery validation pending|
|RPT-16|Scheduled statistical reports and evidence watches|backend/notifications.mjs, research/briefing.mjs|tests/notifications.test.mjs, tests/deployment.mjs|
|PUB-17|Independent review, recurring drafts, replacement and withdrawal|backend/publications.mjs, src/Publications.tsx|tests/publications.test.mjs, tests/appwrite.test.mjs, tests/deployment.mjs|
|EXP-17|Automated PDF and editable PPTX generation, CSV and JSON exports|backend/editions.mjs, backend/render-publication.mjs|tests/publications.test.mjs, tests/deployment.mjs. Live file service validation pending|
|LIB-17|Public report search, citations, annual tables and protected downloads|src/Publications.tsx, backend/server.mjs|tests/deployment.mjs, tests/appwrite.test.mjs|
|BIL-18|Configurable test subscriptions, portal, signed payment verification and access expiry|backend/billing.mjs, config.mjs, server.mjs, service.mjs|tests/billing.test.mjs, tests/deployment.mjs — simulated provider, staging pending|
|BIL-19|Premium intelligence, controlled CSV, invoice and revenue monitoring|src/Billing.tsx, backend/billing.mjs, docs/HOSTED_BILLING.md|tests/billing.test.mjs, tests/deployment.mjs|
|DEV-19|Licensed reads, subscription enforcement, key management and usage|backend/developer.mjs, server.mjs, src/Developer.tsx|tests/developer.test.mjs, tests/deployment.mjs — staging checks pending|
|INT-19|Seven optional partner mappings, approval, signature checks, replay protection and private intake|backend/partners.mjs, docs/HOSTED_DEVELOPER.md|tests/developer.test.mjs — partner agreements and live integration pending|
|SEC-20|Gateway hardening, dependency audit, static cache, asset budgets and SBOM|backend/server.mjs, assets.mjs, preflight.mjs, .github/workflows/quality.yml|tests/appwrite.test.mjs and tests/deployment.mjs — loopback only, staging load pending|
|DR-20|Scheduled encrypted archives, isolated restore and deployment gate|backend/archive.mjs, recovery.mjs, docs/PRODUCTION_RECOVERY.md|tests/recovery.test.mjs — simulated Appwrite drill, full platform recovery pending|
|QA-21|Public and hosted accessibility, keyboard interaction and reflow|packages/shared/src/Portal.tsx, src/portal.css, src/Atlas.tsx, src/Billing.tsx, src/Developer.tsx|tests/public-qa.mjs, tests/accessibility.mjs, tests/deployment.mjs, tests/gateway-qa.mjs — automated checks, manual review pending|
|TRC-21|Source coverage, stable IDs, evidence links and status validation|tests/traceability.mjs|tests/traceability.test.mjs — document drift and missing evidence|
|CREDIT-493|OpenRouter account balance, key allowance and fresh credit checks|backend/reliability.mjs, backend/spending.mjs|tests/phase493.test.mjs|
|STOP-493|Suspend paid work while preserving collection|backend/director.mjs, backend/reliability.mjs|tests/phase493.test.mjs|
|FAULT-493|Sanitized incidents and operator diagnostics|backend/spending.mjs, apps/admin/src/Director.tsx|tests/phase493.test.mjs, tests/deployment.mjs|
|TIMEOUT-493|Bounded provider timeouts|backend/spending.mjs|tests/phase493.test.mjs|
|RETRY-493|Rate limits and bounded connection retries|backend/news-recovery.mjs, backend/news-analysis.mjs|tests/phase493.test.mjs|
|METER-493|Receipt matching and single settlement|backend/receipts.mjs, src/Pilot.tsx|tests/phase491.test.mjs, tests/phase493.test.mjs|
|RECOVER-493|Requeue documented non-execution under existing rights and caps|backend/news-recovery.mjs, backend/full-research.mjs|tests/full-research.test.mjs, tests/phase493.test.mjs|
|DEPLOY-493|Web-side worker comparison and administrator alerts|backend/server.mjs, backend/reliability.mjs|tests/phase493.test.mjs, tests/deployment.mjs|
|LICENCE-492|Article licence and exception screening|backend/article-rights.mjs, backend/preflight-news.mjs|tests/phase492.test.mjs|
|USES-492|Purpose checks and revision binding|backend/full-research.mjs, backend/preflight-news.mjs|tests/phase492.test.mjs, tests/full-research.test.mjs|
|SOURCE-492|Reviewed agency records and registry comparisons|backend/primary.mjs, src/Primary.tsx|tests/phase492.test.mjs|
|PERMIT-492|Requests, expiry, restriction and permission history|src/Pilot.tsx, backend/bridge.mjs|tests/phase492.test.mjs, tests/public-qa.mjs|
|COMPARE-492|Independent numeric comparisons and promotion conflicts|backend/primary.mjs, backend/bridge.mjs, src/FullResearch.tsx|tests/phase492.test.mjs, tests/full-research.test.mjs|
|LINK-491|Public Google News destinations on the authorized publisher host|backend/preflight-news.mjs, backend/feeds.mjs|tests/phase491.test.mjs|
|RIGHTS-491|Dated permissions and revocation|backend/preflight-news.mjs, src/Pilot.tsx|tests/phase491.test.mjs, tests/deployment.mjs|
|COST-491|Provider metadata lookup and explicit settlement|backend/receipts.mjs, backend/director.mjs|tests/phase491.test.mjs|
|JSON-491|Structured responses and local formatting recovery|backend/news-json.mjs, backend/spending.mjs|tests/phase491.test.mjs|
|SELECT-491|Screened original selection and backlog gating|backend/full-research.mjs|tests/full-research.test.mjs|
|BUILD-491|Worker code comparison and instance age|backend/worker-build.mjs, apps/admin/src/Director.tsx|tests/phase491.test.mjs|
|READY-491|Non-generating preview and eligibility reporting|backend/preflight-news.mjs, src/Pilot.tsx|tests/phase491.test.mjs, tests/deployment.mjs|
|FULL-49|Original article acquisition, citations and reporting periods|backend/original.mjs|tests/full-research.test.mjs|
|BATCH-49|Pilot, approval, leases and charge protection|backend/full-research.mjs, backend/research-audit.mjs|tests/full-research.test.mjs|
|LEAD-49|Independent project evidence and current release checks|backend/bridge.mjs, backend/discovery.mjs|tests/full-research.test.mjs|
|REQUEST-49|Tracked retrieval and Inbox outcomes|backend/retrieval.mjs, src/Retrieval.tsx, backend/audit-indicators.mjs|tests/full-research.test.mjs, tests/research-quality.test.mjs|
|DESK-49|Staff review and sign-in layout|src/FullResearch.tsx, packages/shared/src/Portal.tsx|tests/deployment.mjs|
|VIS-48|Directory and worker reconciliation|backend/visibility.mjs|tests/phase48.test.mjs — distinct news and public records|
|MAP-48|Framework mapping dispositions and historical plan pilot|src/AlignmentMatrix.tsx, src/mandates.json|tests/phase48.test.mjs — editorial links, no official designation|
|INT-48|Revision-bound interpreter, local pasted text and optional highlights|src/Interpret.tsx, src/interpretation.ts, backend/questions.mjs|tests/phase48.test.mjs, tests/public-qa.mjs — provider quality remains open|
|VIEW-48|Citizen and professional navigation and language controls|src/citizen.tsx, src/citizen.css|tests/public-qa.mjs — partial interface localization|
|QUAL-47|Versioned story dispositions, metered diagnostics, multilingual extraction and budget waits|backend/news-analysis.mjs, backend/spending.mjs, src/ResearchQuality.tsx|tests/research-quality.test.mjs, tests/extraction-eval.test.mjs — real provider accuracy pending|
|AUD-47|Catalogue checkpoint audit and evidence review guidance|backend/research-quality.mjs, backend/corroboration.mjs, src/Corroboration.tsx|tests/research-quality.test.mjs, tests/deployment.mjs — simulated browser and mixed checkpoints|
|TRC-47|Dual specification coverage and strategic dependencies|docs/STRATEGIC_TRACEABILITY.md, tests/traceability.mjs|tests/traceability.test.mjs — checks coverage and source drift|
|APP-04|Deployment preparation|Dockerfile, .github/workflows/quality.yml, docs/APPWRITE_COOLIFY.md|Container and live staging validation pending|

## Specification coverage

## 1. Mission, identity and boundaries

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S1-L22|Build an independent, authoritative-by-evidence African development observatory, not a conventional poll or awards website. Its core functions ar…|Planned|governance / check independence and scope disclosures|
|S1-L23|1. Discover and monitor contributions to Agenda 2063 across all 55 AU member states and five geographic regions, at continental, regional, nation…|Planned|governance / check independence and scope disclosures|
|S1-L24|2. Enable autonomous AI research that chooses research priorities, generates questions, constructs and executes investigation pathways, revises p…|Planned|governance / check independence and scope disclosures|
|S1-L25|3. Monitor institutions, policies, projects, development indicators, financing, beneficiaries and progress over time.|In progress (NEWS-28, NEWS-29, NEWS-30)|tests/outlook.test.mjs, tests/continental.test.mjs, tests/progress.test.mjs, governance / check independence and scope disclosures|
|S1-L26|4. Enable public participation, including evidence submissions, citizen surveys, nominations and category-specific recognition voting.|Planned|governance / check independence and scope disclosures|
|S1-L27|5. Produce transparent, reproducible institutional impact assessments, comparable country indicators and independently audited annual continental…|Planned|governance / check independence and scope disclosures|
|S1-L28|6. Identify development opportunities, gaps and potential partnerships without confusing findings with commercial endorsements.|Planned|governance / check independence and scope disclosures|
|S1-L29|7. Become a trusted resource for researchers, citizens, governments, businesses, diplomatic missions and development partners.|Planned|governance / check independence and scope disclosures|
|S1-L31|Working identity: Agenda 2063 Monitor; proposed institutional descriptor: African Continental Agenda 2063 Development Observatory. Provide editab…|Planned|governance / check independence and scope disclosures|

## 2. Official framework and indicator registry

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S2-L35|Use the AU's official Agenda 2063 framework with seven aspirations, 20 goals and Second Ten-Year Implementation Plan (STYIP) 2024–2033, including…|In progress (MAP-48)|tests/phase48.test.mjs — all codes classified editorially. Official series matching remains open.|
|S2-L36|Aspirations: https://www.au.int/en/agenda2063/aspirations|In progress|framework / verify versioned indicators against approved imports|
|S2-L37|STYIP launch version: https://au.int/sites/default/files/newsevents/workingdocuments/43517-wd-Agenda_2063_STYIP_Feb_2024_Launch_Version.pdf|In progress|framework / verify versioned indicators against approved imports|
|S2-L39|Create a versioned taxonomy hierarchy: framework → implementation plan → aspiration/goal and Moonshot → strategic objective → priority/interventi…|In progress|framework / verify versioned indicators against approved imports|
|S2-L41|Seed seven aspiration themes: prosperity and sustainability; integration; governance and justice; peace; culture; people-driven development; inte…|In progress|framework / verify versioned indicators against approved imports|
|S2-L43|Each indicator supports identifier, name/localizations, definition, numerator/denominator, unit, directionality, aggregation method, scope, appli…|In progress|framework / verify versioned indicators against approved imports|

## 3. Complete monitoring taxonomy

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S3-L47|Maintain separate configurable axes: (a) institutional type, (b) sector, (c) geography, (d) project type, (e) framework links, (f) award category…|Planned|taxonomy / exercise translated category history|
|S3-L49|Seed institutional categories: countries; national ministries; government agencies, commissions and parastatals; states/provinces/counties/munici…|Planned|taxonomy / exercise translated category history|
|S3-L51|Seed sectors and corresponding award tracks (editable, not official AU awards):|Planned|taxonomy / exercise translated category history|
|S3-L52|Agriculture — Agricultural Transformation|Planned|taxonomy / exercise translated category history|
|S3-L53|Food security — Hunger-Free Africa Impact|Planned|taxonomy / exercise translated category history|
|S3-L54|Manufacturing/value addition — African Industrialization|Planned|taxonomy / exercise translated category history|
|S3-L55|Trade, exports and integration — Continental Trade and Integration|Planned|taxonomy / exercise translated category history|
|S3-L56|Technology — Digital Transformation and Innovation|Planned|taxonomy / exercise translated category history|
|S3-L57|Education — Education and Human Capital|Planned|taxonomy / exercise translated category history|
|S3-L58|Healthcare — Healthcare and Public Health|Planned|taxonomy / exercise translated category history|
|S3-L59|Infrastructure — Sustainable Infrastructure|Planned|taxonomy / exercise translated category history|
|S3-L60|Energy — Energy Access and Clean Energy|Planned|taxonomy / exercise translated category history|
|S3-L61|Environment/climate — Climate Action and Environmental Sustainability|Planned|taxonomy / exercise translated category history|
|S3-L62|Peacebuilding — Peacebuilding and Conflict Prevention|Planned|taxonomy / exercise translated category history|
|S3-L63|Youth — Youth Empowerment|Planned|taxonomy / exercise translated category history|
|S3-L64|Gender inclusion — Women Empowerment and Gender Inclusion|Planned|taxonomy / exercise translated category history|
|S3-L65|Finance — Financial Inclusion and Economic Empowerment|Planned|taxonomy / exercise translated category history|
|S3-L66|Housing — Affordable Housing and Sustainable Cities|Planned|taxonomy / exercise translated category history|
|S3-L67|Transportation — Mobility and Logistics|Planned|taxonomy / exercise translated category history|
|S3-L68|Tourism — Tourism and Cultural Heritage|Planned|taxonomy / exercise translated category history|
|S3-L69|Humanitarian services — Humanitarian and Community Development|Planned|taxonomy / exercise translated category history|
|S3-L70|Science — Research and Innovation|Planned|taxonomy / exercise translated category history|
|S3-L71|Disability inclusion — Inclusive Development and Accessibility|Planned|taxonomy / exercise translated category history|
|S3-L72|Diaspora — Diaspora Development Impact|Planned|taxonomy / exercise translated category history|
|S3-L73|Media — Development Journalism|Planned|taxonomy / exercise translated category history|
|S3-L74|Employment — Job Creation and Skills Development|Planned|taxonomy / exercise translated category history|
|S3-L75|Corporate responsibility — Corporate Social Impact|Planned|taxonomy / exercise translated category history|
|S3-L76|Public service — Outstanding Development Project|Planned|taxonomy / exercise translated category history|
|S3-L77|Water and sanitation; ocean/blue economy; biodiversity; regional connectivity; culture and creative economy; governance and institutional capacit…|Planned|taxonomy / exercise translated category history|
|S3-L79|Each category gets a directory, filterable activity/evidence feed, research priorities, indicator set, methodology, comparison/coverage view, nom…|Planned|taxonomy / exercise translated category history|

## 4. Geographic intelligence

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S4-L83|Seed 55 AU member jurisdictions and five AU regions from verified AU reference data with effective dates. Support regional economic communities (…|In progress|geography / reconcile membership and boundaries against approved editions|
|S4-L85|Country pages: profile, national development plan, official targets and indicators, historical trends, ministries, agencies, local projects, corp…|In progress|geography / reconcile membership and boundaries against approved editions|

## 5. Architecture and technology

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S5-L89|Use a monorepo, with independently deployable services and documented contracts. Proposed stack:|Planned|infra / boot environment and verify identity and isolation|
|S5-L90|Next.js/React/TypeScript, Tailwind, accessible UI; PWA first, future native Android/iOS clients via same APIs. SSR for public searchability; loca…|Planned|infra / boot environment and verify identity and isolation|
|S5-L91|Appwrite Auth for users and identity; Appwrite databases for narrowly scoped app preferences/notifications/profile UI metadata if needed; Appwrit…|In progress|infra / boot environment and verify identity and isolation|
|S5-L92|PostgreSQL + PostGIS + pgvector; canonical relational graph of entities/relationships; Neo4j optional derived graph projection, no required dual …|Planned|infra / boot environment and verify identity and isolation|
|S5-L93|Python/FastAPI AI research API and workers; LangGraph or equivalent for decision graphs; Temporal durable orchestration for long-running research…|Planned|infra / boot environment and verify identity and isolation|
|S5-L94|Provider-agnostic LLM gateway (OpenAI and configurable alternatives), embedding/OCR/translation/transcription/TTS adapters; Firecrawl/Scrapy auth…|Planned|infra / boot environment and verify identity and isolation|
|S5-L95|Docker Compose local; Coolify/container deployments in separate dev/staging/prod, managed secrets, optional external managed databases and object…|In progress|infra / boot environment and verify identity and isolation|
|S5-L97|Prefer simplest reliable implementation per phase; use interfaces for deferred components. No hard dependency on Neo4j/OpenSearch/n8n if canonica…|Planned|infra / boot environment and verify identity and isolation|
|S5-L99|Proposed repository:|Planned|infra / boot environment and verify identity and isolation|

## 6. Autonomous Research Director (ARD) — primary innovation

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S6-L115|The AI is not a chatbot that waits for a prompt. Build a durable, bounded, observable autonomous research orchestration service that operates eve…|In progress|research / run mission through recovery and adjudication|
|S6-L117|Intake modes: autonomous discovery, scheduled recurring monitoring, admin natural-language objective, citizen/institution submission, nomination,…|In progress|research / run mission through recovery and adjudication|
|S6-L119|At intake:|In progress|research / run mission through recovery and adjudication|
|S6-L120|1. Interpret objective; identify required framework mappings, entities and indicators; detect sensitive topics and permitted scope. If ambiguity …|In progress|research / run mission through recovery and adjudication|
|S6-L121|2. Generate research questions, subquestions, hypotheses (explicitly marked hypotheses), evidence requirements and alternatives; avoid leading qu…|In progress|research / run mission through recovery and adjudication|
|S6-L122|3. Build dynamic dependency-directed acyclic graph (DAG) of tasks with parallelizable independent branches. Each node has question, prerequisites…|In progress|research / run mission through recovery and adjudication|
|S6-L123|4. Select eligible models and permitted tools; discover official datasets, registries, reports, academic and news sources in relevant languages.|In progress|research / run mission through recovery and adjudication|
|S6-L124|5. Execute searches/retrieval, extraction and structured normalization; record citations down to page/table/span, and source versions.|In progress (QUAL-47, FULL-49, JSON-491)|tests/full-research.test.mjs, tests/extraction-eval.test.mjs — original quotes checked. Document page references pending.|
|S6-L125|6. Verify material claims independently. Compare findings with baselines, targets, context, rival explanations and negative/contradictory evidenc…|In progress (AUD-47)|tests/dispatches.test.mjs — review guidance. Independent investigation still needed.|
|S6-L126|7. Assess coverage and sufficiency at branch and mission levels. If gaps remain, generate new follow-up questions, alternative source searches or…|In progress|research / run mission through recovery and adjudication|
|S6-L127|8. Produce claim-level results, data observations, project/activity proposals, source bibliography, methodology, limitations, contradictory claim…|In progress|research / run mission through recovery and adjudication|
|S6-L128|9. Send findings to verification/publication workflow; subsequently re-open/revalidate on new source editions or corrections.|In progress|research / run mission through recovery and adjudication|
|S6-L130|Workflow state model: NEW → TRIAGE → PLAN_DRAFT → PLAN_VALIDATED → QUEUED → RUNNING (parallel research tasks) → VERIFYING → SYNTHESIZING → REVIEW…|In progress|research / run mission through recovery and adjudication|
|S6-L132|Default configurable research limits (estimates, not contractual pricing): rapid 6 questions/20 retrievals/depth 2; comprehensive 15 questions/80…|In progress|research / run mission through recovery and adjudication|
|S6-L134|Structured planning contract (validate JSON schema; no unrestricted model commands):|Planned|research / run mission through recovery and adjudication|
|S6-L145|Validate DAG acyclicity, permissions, allowed tools, uniqueness, resource allocation and question alignment. Record research rationale and source…|In progress|research / run mission through recovery and adjudication|
|S6-L149|Create configurable role registry with instructions, schemas, model routing, permitted tools, budget and review triggers:|In progress|research / run mission through recovery and adjudication|
|S6-L150|Research Director/Director-General: coordinate missions and coverage.|In progress|research / run mission through recovery and adjudication|
|S6-L151|Research Architect: questions, hypotheses, DAG and methods.|In progress|research / run mission through recovery and adjudication|
|S6-L152|Media/News Correspondent: multilingual news and public announcements.|In progress (NEWS-24, NEWS-25)|tests/news-analysis.test.mjs — live editorial review pending|
|S6-L153|Country/Government Researcher and Policy Analyst: official policy, statistics, implementation milestones.|Planned|research / run mission through recovery and adjudication|
|S6-L154|Corporate Researcher and Institution Discovery Analyst: identity, investments, outputs.|In progress (NEWS-26)|tests/news-projects.test.mjs — candidate institutions, roles and registry matches|
|S6-L155|Sector specialists: economic, agricultural, industrial, technology, environment/climate, health, education, trade, infrastructure, finance, youth…|Planned|research / run mission through recovery and adjudication|
|S6-L156|Statistical Analyst: standardized quantitative time series, comparisons and uncertainty.|Planned|research / run mission through recovery and adjudication|
|S6-L157|Framework Mapping Agent: proposed goal/Moonshot/indicator links.|In progress (NEWS-25)|tests/news-analysis.test.mjs — news scope covers goals and aspirations|
|S6-L158|Evidence Fact Checker: corroboration, original-source detection, discrepancy checking.|In progress (NEWS-27)|tests/news-projects.test.mjs, research / run mission through recovery and adjudication|
|S6-L159|Critical Reviewer: challenge causal claims and omissions, separate invalid conclusions.|In progress|research / run mission through recovery and adjudication|
|S6-L160|Data Quality/Auditor: freshness, completeness, source reliability, entity duplicates.|In progress (NEWS-26, REQUEST-49, READY-491)|tests/news-projects.test.mjs, tests/research-quality.test.mjs — duplicates, suspension and stored country coverage|
|S6-L161|Translation Officer: language detection, original/translated spans and quality checks.|In progress (NEWS-25)|tests/news-analysis.test.mjs — excerpt-level checks, human quality review pending|
|S6-L162|Anti-Manipulation Agent: flag duplicate evidence, suspicious ballots and coordinated submissions for review, not automatic accusations.|Planned|research / run mission through recovery and adjudication|
|S6-L163|Nomination/Awards Researcher: apply published eligibility criteria, build candidate evidence packet.|Planned|research / run mission through recovery and adjudication|
|S6-L164|Editorial Director/Publication Agent: source-grounded reports, briefings, summaries, charts and translations.|Planned|research / run mission through recovery and adjudication|
|S6-L165|Opportunity Discovery Agent: evidence-backed development gaps and possible implementation pathways.|Planned|research / run mission through recovery and adjudication|
|S6-L166|Implement roles as reusable configured capabilities, not 20 expensive always-running model instances.|In progress|research / run mission through recovery and adjudication|
|S6-L170|Triggers: new article or annual report; changed policy or project announcement; corporate expansion; new statistics; citizen report or nomination…|In progress|research / run mission through recovery and adjudication|
|S6-L172|End-to-end example: an authorized source reports a new rural broadband initiative. AI creates questions about actual rollout, funding, households…|In progress|research / run mission through recovery and adjudication|
|S6-L176|Every role inherits this policy: discover and verify development contributions using evidence. Independently formulate research questions and pat…|In progress|research / run mission through recovery and adjudication|

## 7. Source intelligence, ingestion and automation

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S7-L180|Implement Source Registry with URL/domain, owner, type, jurisdiction/language, access method, credentials reference, allowed endpoints, robots/te…|In progress|sources / prove permissions, provenance and revocation|
|S7-L182|Candidate sources to evaluate and configure (URLs are starting points, not guaranteed APIs):|In progress|sources / prove permissions, provenance and revocation|
|S7-L183|African Union (au.int), AUDA-NEPAD (nepad.org), AfDB (afdb.org), World Bank Open Data (data.worldbank.org), UNECA (uneca.org), APRM (aprm.au.int)…|In progress (AUD-47)|tests/refresh.test.mjs — WDI recovery implemented. Other publishers need assessment.|
|S7-L184|National statistical offices, ministries, central banks, regulators, official government gazettes, procurement/completion records, development fi…|Planned|sources / prove permissions, provenance and revocation|
|S7-L185|Public company registries, official financial disclosures and sustainability reports, corporate websites.|Planned|sources / prove permissions, provenance and revocation|
|S7-L186|Licensed online media, RSS feeds, radio/television transcripts, approved social APIs, video/audio captions, geospatial/satellite data through law…|In progress (NEWS-24)|tests/news.test.mjs — RSS and Atom only. Broadcast, social and geospatial connectors pending.|
|S7-L187|International and regional datasets; preserve geography and reporting-period definitions.|In progress (AUD-47)|tests/registry.test.mjs, tests/collection.test.mjs — WDI and UN only. Regional definitions need review.|
|S7-L189|Connector interface: discover(cursor, timeRange, filters); fetch(sourceId, locator, conditionalHeaders); parse(document); normalize; healthcheck.…|In progress|sources / prove permissions, provenance and revocation|
|S7-L191|Ingestion pipeline: discover → fetch → validate license/security → fingerprint → deduplicate/version → parse/OCR/translate → extract atomic claim…|In progress (QUAL-47, BATCH-49, FULL-49, LINK-491, RIGHTS-491, SELECT-491)|tests/full-research.test.mjs, tests/news-analysis.test.mjs — excerpt extraction and indexing. Document OCR remains open.|
|S7-L193|Suggested configurable schedules in UTC with country/local time display: media 30–60 min; institutional sites daily; official indicators on relea…|In progress|sources / prove permissions, provenance and revocation|

## 8. Continental registry and institutional onboarding

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S8-L197|Discover institutions from credible public sources without requiring initial registration. Extract public official name, normalized/alternate nam…|In progress|registry / verify ownership and reversible merges|
|S8-L199|Institution states: discovered/provisional (internal) → identity reviewed → public profile → claimed → verified representative, with rejected/sus…|In progress (INST-32)|tests/participation.test.mjs and tests/appwrite.test.mjs|
|S8-L201|Project/activity register: name, responsible institutions and roles, geos, sector, beneficiaries (aggregated), implementation stages/dates, finan…|In progress|registry / verify ownership and reversible merges|

## 9. Evidence, claims and verification

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S9-L205|Every nontrivial statement in profiles, analytics and research output has an atomic Claim with version, subject/predicate/value/unit/period/locat…|In progress|evidence / trace each claim and correction to cited passages|
|S9-L207|Verification labels: independently verified, officially documented, corroborated, self-reported, pending, disputed, outdated, rejected. Official/…|In progress|evidence / trace each claim and correction to cited passages|
|S9-L209|Human review console: side-by-side original evidence and AI extraction, translation, duplicate cluster, source links, conflicting claims, suggest…|In progress|evidence / trace each claim and correction to cited passages|

## 10. Knowledge graph, statistical analysis and gap discovery

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S10-L213|Represent relationships: institution operates_in country; implements/finances/partners_on project; project contributes_to goal/indicator; claim s…|In progress|analytics / compare units and refuse missing or duplicated observations|
|S10-L215|Observation store: indicator/version, geography, institution/project if applicable, period, value/unit, source version, release date, quality fla…|In progress|analytics / compare units and refuse missing or duplicated observations|
|S10-L217|Opportunity engine: detect gaps against targets, capacity bottlenecks, infrastructure needs and underserved areas. Generate evidence-backed oppor…|In progress|analytics / compare units and refuse missing or duplicated observations|

## 11. Institutional impact index and assessment methodology

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S11-L221|Create independent ADII (Agenda 2063 Development Impact Index) methodology for eligible non-political organizations/projects, distinct from offic…|In progress|assessment / recompute a frozen rubric with incomplete data|

## 12. Citizen participation, questionnaires and feedback

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S12-L225|Support account registration/login, email verification, opt-in country/diaspora attribution, profile privacy, notification preferences, consent a…|In progress|participation / verify consent, moderation and token expiry|
|S12-L227|AI generates targeted institutional questionnaires, community/beneficiary surveys, expert interview guides and project inspection forms from unan…|In progress|participation / verify consent, moderation and token expiry|

## 13. Nominations, public voting and continental awards

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S13-L231|Annual recognition track: AI discovery → automated investigation → evidence verification → eligibility check → independent approval and consent w…|In progress|recognition / simulate concurrent ballots, jury and appeal|
|S13-L233|All institutional categories must have category-specific recognition participation; for countries, ministries, parastatals and public institution…|In progress|recognition / simulate concurrent ballots, jury and appeal|
|S13-L235|Voter workflow: verify account (email OTP and optional appropriately authorized phone verification), consent and eligibility, select cycle/catego…|In progress|recognition / simulate concurrent ballots, jury and appeal|
|S13-L237|Award scoring proposed for approved eligible non-political projects/organizations: 60% evidence-based ADII, 25% independent jury assessment, 15% …|In progress|recognition / simulate concurrent ballots, jury and appeal|
|S13-L239|Award admin pages: cycle builder, categories, ballots, AI nominee discovery, shortlists, jury assignments, anonymized ballots, fraud queue, audit…|In progress|recognition / simulate concurrent ballots, jury and appeal|

## 14. Reports, Ask Agenda AI and text-to-speech

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S14-L243|Auto-generate source-grounded publications from approved dataset snapshots: daily development intelligence digest; weekly sector brief; monthly c…|In progress|publishing / check citations, access controls and accessible exports|
|S14-L245|Ask Agenda 2063 AI: conversational assistant grounded in the user's authorized approved evidence database; multilingual chat, conversation histor…|In progress|publishing / check citations, access controls and accessible exports|
|S14-L247|Include Read Aloud / text-to-speech on every AI message and report, plus optional listen-to-entire-conversation. Player supports play/pause/resum…|In progress|publishing / check citations, access controls and accessible exports|

## 15. Screen-by-screen frontend specification

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S15-L251|Design original polished institutional UI: deep African green, restrained diplomatic gold, white/neutral surfaces, high-contrast typography; thou…|In progress (QA-21)|tests/public-qa.mjs, tests/deployment.mjs — keyboard, contrast, mobile and RTL checks. Full manual and PWA assessment pending.|
|S15-L253|Public navigation:|In progress (VIEW-48, INT-48)|tests/public-qa.mjs — display controls, contextual links and multilingual interpretation. Other journeys remain open.|
|S15-L254|/ — continental overview: actual coverage counts, current verified intelligence, development indicators, country explorer, trends, research and a…|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L255|/framework — official aspirations/goals/Moonshots, searchable indicator definitions and methodology crosswalk.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L256|/countries and /countries/[slug] — interactive map/list and country page; /compare country indicator comparator.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L257|/regions/[slug] — regional trends and member countries.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L258|/institutions, /institutions/[slug] — filters by type/sector/geo, profile and evidence timeline.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L259|/sectors/[slug], /categories/[slug] — sector/institution category directory, trend/coverage, research, recognition links.|Planned|web / exercise listed journeys on mobile and desktop by role|
|S15-L260|/projects, /projects/[id] — project discovery, verifiable progress and linked outcomes.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L261|/indicators/[id] — definition, observations/revisions, benchmark, sources and chart/table export.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L262|/intelligence — verified intelligence feed, filters, source/original and development stage.|In progress (NEWS-31)|tests/dispatches.test.mjs and tests/deployment.mjs|
|S15-L263|/evidence/[id] — claim/evidence detail, status, source links, corrections.|Planned|web / exercise listed journeys on mobile and desktop by role|
|S15-L264|/research, /research/[id] — public approved mission outputs, questions, methodology and evidence; do not reveal private prompts/PII.|Planned|web / exercise listed journeys on mobile and desktop by role|
|S15-L265|/reports, /reports/[slug] — publications, citations, translation, listen/read/export.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L266|/opportunities — development gap intelligence, uncertainty and relevant evidence.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L267|/ask — AI conversational research assistant with sources and TTS controls.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L268|/participate — submit evidence, citizen survey, feedback, nomination and eligibility.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L269|/awards, /awards/[cycle], /awards/[cycle]/[category] — categories/candidate cards, criteria, schedule and ballot with secure submit/receipt; resu…|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L270|/verify-award/[ref] — certificate verification and status.|Planned|web / exercise listed journeys on mobile and desktop by role|
|S15-L271|/methodology, /about, /partners, /privacy, /terms, /corrections, /accessibility, /help — transparency/independence, governance, sponsorship discl…|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L273|Authenticated areas:|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L274|/account — profile, locale/TTS, notifications, privacy requests, vote receipts, nomination/submission status, chats, saved research/watchlists.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L275|/institution/dashboard — claim profile, staff roles, project/evidence submission, questionnaires, review responses, status, analytics, alignment …|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L276|/review — verifier queue and side-by-side evidence, adjudication with reason, assignments and deadlines.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L277|/jury — conflict declarations, assigned nominees, rubric, sealed submissions and review status.|Planned|web / exercise listed journeys on mobile and desktop by role|
|S15-L278|/admin dashboard — operational overview, real source health, research tasks, coverage, model usage/cost, backlog and governance.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L279|/admin/research — command centre objective/geography/period/depth/mode/limits, preview questions/DAG, launch/pause/resume/cancel, branch status, …|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L280|/admin/mission-control — agent registry, scheduler, execution log, live events, failures, retry/replay, source health, spending caps, approval qu…|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L281|/admin/sources — connector configuration, authorization records, credentials reference, test connection, sync schedules, import/replay.|Planned|web / exercise listed journeys on mobile and desktop by role|
|S15-L282|/admin/framework, /admin/indicators, /admin/taxonomies, /admin/geography — editable versioned registries with preview and approval.|Planned|web / exercise listed journeys on mobile and desktop by role|
|S15-L283|/admin/institutions, /admin/projects, /admin/evidence — discovery queue, merge, evidence, moderation, audit, correction.|Planned|web / exercise listed journeys on mobile and desktop by role|
|S15-L284|/admin/surveys, /admin/outreach — questionnaires, submissions, approved distribution.|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L285|/admin/assessments, /admin/awards, /admin/voting, /admin/jury, /admin/appeals — methodology, eligible candidates, results, fraud and audit.|Planned|web / exercise listed journeys on mobile and desktop by role|
|S15-L286|/admin/publications, /admin/integrations, /admin/users, /admin/roles, /admin/audit, /admin/settings — editorial approval, adapters, permissions a…|In progress|web / exercise listed journeys on mobile and desktop by role|
|S15-L287|/admin/billing — budget controls, subscription plans, entitlement checks, optional provider integration and invoice status.|In progress (BIL-18, BIL-19)|web / exercise listed journeys on mobile and desktop by role|
|S15-L289|Each screen must use real APIs, authorization, filters, pagination, export where appropriate and honest loading/empty/error states. Provide mobil…|In progress|web / exercise listed journeys on mobile and desktop by role|

## 16. Canonical data model and API contracts

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S16-L293|Use UUID/ULID identifiers, UTC timestamps, audit metadata, locale tables, foreign keys, unique constraints, version numbers and transactional wri…|Planned|contracts / migrate and check permissions and idempotency|
|S16-L294|users (external Appwrite identity unique), roles, permissions, user_roles, org_memberships, consent_records, preferences, subscriptions, notifica…|In progress|contracts / migrate and check permissions and idempotency|
|S16-L295|geography, geography_versions, regions, geo_memberships, taxonomy, taxonomy_versions, localized_labels, institution_categories, sectors.|Planned|contracts / migrate and check permissions and idempotency|
|S16-L296|frameworks, framework_versions, aspirations, goals, moonshots, objectives, indicators, indicator_versions, framework_links, indicator_targets, na…|Planned|contracts / migrate and check permissions and idempotency|
|S16-L297|institutions, institution_aliases, institution_registry_ids, institution_geographies, institution_sectors, institution_claims, institution_merges…|In progress|contracts / migrate and check permissions and idempotency|
|S16-L298|sources, source_permissions, connectors, schedules, ingestion_runs, documents, document_versions, document_spans, source_clusters, claims, claim_…|In progress|contracts / migrate and check permissions and idempotency|
|S16-L299|research_missions, research_questions, plan_versions, research_tasks, task_dependencies, task_attempts, retrievals, agent_configs, prompt_version…|In progress|contracts / migrate and check permissions and idempotency|
|S16-L300|surveys, survey_versions, questions, conditional_rules, invite_tokens (hashed), responses, response_evidence, citizen_reports, moderation_cases, …|In progress|contracts / migrate and check permissions and idempotency|
|S16-L301|methodologies, methodology_versions, rubrics, criteria, assessment_runs, assessment_scores, score_evidence, award_cycles, award_categories, eligi…|In progress|contracts / migrate and check permissions and idempotency|
|S16-L302|publications, publication_versions, citation_links, report_snapshots, exports, chat_sessions, chat_messages, message_citations, tts_assets, watch…|In progress|contracts / migrate and check permissions and idempotency|
|S16-L303|Use restricted schemas for voter identifiers and sensitive content; ballots reference per-round pseudonyms derived with server-controlled key and…|In progress|contracts / migrate and check permissions and idempotency|
|S16-L305|REST versioned /api/v1 with OpenAPI-generated clients and schema validation:|Planned|contracts / migrate and check permissions and idempotency|
|S16-L306|GET /frameworks, /indicators, /observations, /countries, /regions, /compare, /institutions, /projects, /claims, /sources, /reports, /awards and d…|Planned|contracts / migrate and check permissions and idempotency|
|S16-L307|POST /institutions/claim, /evidence/submissions, /citizen-reports, /surveys/{id}/responses, /corrections, /nominations, /appeals.|In progress|contracts / migrate and check permissions and idempotency|
|S16-L308|POST /research/missions (objective, geography, period, depth, scope, budget, allowed outputs); GET /research/missions/{id}, /plans, /tasks, /even…|In progress|contracts / migrate and check permissions and idempotency|
|S16-L309|POST /ask/sessions and /messages; response streams with final citation structure and permission-checked retrieval; POST /tts requests, DELETE use…|Planned|contracts / migrate and check permissions and idempotency|
|S16-L310|POST /awards/{roundId}/ballots; GET receipt; public results after approval; admin /ballot-rounds, /fraud-reviews, /jury-scores, /result-snapshots…|Planned|contracts / migrate and check permissions and idempotency|
|S16-L311|Admin CRUD/approve for sources/connector test and sync, taxonomy/framework import, roles, reviews, budgets, reports, integrations and schedules.|In progress (COST-491, BUILD-491, RIGHTS-491)|contracts / migrate and check permissions and idempotency|
|S16-L312|GET /exports and /developer/data endpoints with rate limits, licensed fields, API keys, entitlements, audit and pagination.|In progress (DEV-19)|contracts / migrate and check permissions and idempotency|
|S16-L313|Specify exact schemas, allowed transitions, errors (401/403/404/409/422/429/503 etc), request IDs, idempotency keys, cursor pagination, filtering…|In progress|contracts / migrate and check permissions and idempotency|

## 17. Governance, roles, independence and organizational workflows

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S17-L317|Proposed oversight: Continental Development Intelligence and Assessment Council; Scientific/Methodology Council; Continental Verification Secreta…|Planned|roles / reject unauthorized and conflicted decisions|
|S17-L318|Roles: public reader, verified citizen/voter, institution representative and owner, correspondent, researcher, editor, verifier, lead verifier, m…|In progress|roles / reject unauthorized and conflicted decisions|
|S17-L320|Automation policy: auto-discover, classify, translate, extract, plan, create internal provisional identities/reports, monitor and draft. Human ap…|In progress (QUAL-47, LEAD-49)|tests/full-research.test.mjs, tests/dispatches.test.mjs — private AI leads and independently approved releases. Field workflows pending.|

## 18. External flagship integrations and sustainability

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S18-L324|Implement independently configurable adapters and signed webhooks, not assumptions about existing endpoints. Partners: Community Peace Monitor (o…|In progress (INT-19, DEV-19, BIL-18)|integrations / reject invalid signatures and isolate sponsorship|
|S18-L326|Financial sustainability modules: public free essential information and voting; paid institutional advanced analytics, research reports, licensed…|In progress (INT-19, DEV-19, BIL-18)|integrations / reject invalid signatures and isolate sponsorship|

## 19. Security, privacy, responsible AI and threat controls

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S19-L330|Threat-model the entire system and test mitigation. TLS, secure cookies/session tokens, MFA for privileged roles, RBAC/ABAC server-side authoriza…|In progress|security / test access, injection, retention and incident controls|
|S19-L332|AI security: content treated as data; separate policy/tool broker from model; structured outputs, schema validation, no secrets in prompts, autho…|In progress (QUAL-47)|tests/news-analysis.test.mjs, tests/research-quality.test.mjs — AI validation and budgets. Broader tool isolation review pending.|
|S19-L334|Privacy/legal: document applicable jurisdictions and data protection obligations (including Nigerian and other relevant laws; obtain legal review…|Planned|security / test access, injection, retention and incident controls|

## 20. Monitoring, performance, reliability, deployment

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S20-L338|Operator dashboard: actual active agents/missions, task DAG status, evidence fetched/verified, coverage gaps, source fresh/stale/failures, model …|In progress (AUD-47, VIS-48)|tests/deployment.mjs, tests/phase48.test.mjs — refresh, directory and queue audits. Full task graph monitoring pending.|
|S20-L340|Proposed staging load targets (adjust to measured budget): 95th percentile cached public reads <1s, typical uncached reads <2s, ballot transactio…|In progress (SEC-20, DR-20)|operations / test deployment, recovery and load thresholds|
|S20-L342|DevOps: environment.example with keys documented, local compose setup using test providers, database migrations/seeds, reproducible build, deploy…|In progress|operations / test deployment, recovery and load thresholds|

## 21. Acceptance tests and AI evaluation suite

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S21-L346|Implement deterministic unit/integration/e2e fixtures explicitly labeled synthetic (never visible as real production data). Test at least:|In progress|tests/appwrite.test.mjs, tests/deployment.mjs, tests/gateway-qa.mjs — Synthetic and offline fixtures. Staging isolation pending.|
|S21-L347|Official framework version import, 55-member registry, category creation/translation and historical mapping.|In progress|tests/phase2.test.mjs, tests/atlas.test.mjs — Registry and framework mapping. Full import history and translations remain open.|
|S21-L348|Autonomous objective → valid questions → DAG → task scheduling → authorized search → evidence extraction → independent check → missing-info follo…|In progress|tests/research.test.mjs, tests/discovery.test.mjs — Fixture workflows. Validate live sources separately.|
|S21-L349|Research starts from scheduled/discovery trigger while no user is logged in; admin can inspect and pause/cancel; prompt injection cannot alter to…|In progress|tests/director.test.mjs, tests/discovery.test.mjs — Simulated scheduling, controls and tool boundaries.|
|S21-L350|Entity matching, provisional → reviewed profile → legitimate ownership claim; ambiguous aliases go to queue; merge/reversal preserves evidence.|In progress|tests/intelligence.test.mjs, tests/portal.test.mjs — Graph and claim flows. Complete ownership reconciliation pending.|
|S21-L351|Evidence verification, source lineage/page references, translation fidelity, correction propagation, rights of reply, restricted content access.|In progress|tests/discovery.test.mjs, tests/portal.test.mjs — Source conflicts and corrections. Translation fidelity and full propagation pending.|
|S21-L352|Statistics correct units, periods, historical revisions, missing not zero, comparable/uncomparable indicators, per-capita calculations and no dou…|In progress|tests/atlas.test.mjs, tests/editorial.test.mjs — Coverage and missing values. Revisions and per-capita series remain open.|
|S21-L353|ADII deterministic scores, criteria/weights/coverage thresholds, missing/optional criterion cases, versions frozen; affiliated entity same rubric…|In progress|tests/impact.test.mjs, tests/hosted-impact.test.mjs — Methodology, thresholds, evidence and versions.|
|S21-L354|Category-specific nomination/vote eligibility; duplicate and simultaneous votes, opening/closing time, invalid role, idempotency, rate limiting, …|In progress|tests/awards.test.mjs, tests/hosted-awards.test.mjs — Eligibility, duplicate votes and fraud controls. Live contention tests pending.|
|S21-L355|Country/map/chat permissions, citation-backed response, insufficient-evidence handling, multilingual including RTL, TTS play/pause/resume/stop/sp…|In progress|tests/browser.mjs, tests/deployment.mjs, tests/public-intelligence.test.mjs — Multilingual answers, RTL, atlas and simulated speech. Device voices pending.|
|S21-L356|Survey generation and approved invite workflow, expiring token, anonymous public report privacy, moderation, file scan.|In progress|tests/hosted-impact.test.mjs, tests/notifications.test.mjs — Survey and notification fixtures. Live delivery and malware scanner pending.|
|S21-L357|Auto-generated report PDF/HTML and exports with source snapshot; QR certificate valid/revoked; independent appeal.|In progress|tests/publications.test.mjs, tests/hosted-awards.test.mjs — Export, review and appeals. QR verification pending.|
|S21-L358|External integration credential absence, signature checks and provenance; subscription entitlement, no billing influence on scores.|In progress (BIL-18, DEV-19, INT-19)|tests/developer.test.mjs, tests/billing.test.mjs — Signatures, entitlement and scope. Live partners pending.|
|S21-L359|RBAC/ABAC (horizontal/vertical unauthorized access), malicious files, SSRF, XSS, CSRF, SQL injection, token expiration, API limits, signed url ex…|In progress (SEC-20, DR-20)|tests/appwrite.test.mjs, tests/recovery.test.mjs, tests/deployment.mjs, tests/public-qa.mjs — Access, recovery, reflow and automated accessibility rules. Device, PWA and manual review pending.|
|S21-L360|AI eval dataset with manually annotated source/claim pairs in multiple languages. Measure question/plan validity, coverage, mapping accuracy, cit…|In progress|tests/editorial.test.mjs, tests/phase2.test.mjs, tests/public-intelligence.test.mjs, tests/extraction-eval.test.mjs — Deterministic multilingual and source checks only. Independent annotated evaluation pending.|

## 22. Implementation milestones — deliver complete feature set

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S22-L364|M0: fresh repo, architecture/ERD/ADRs, environments, CI, role model, official framework imports, taxonomy/geography seeds and accessible design s…|In progress|release / require milestone demonstration and test evidence|
|S22-L365|M1: autonomous research vertical slice first — mission intake, AI question/plan DAG, role registry, durable task execution, authorized source con…|In progress|release / require milestone demonstration and test evidence|
|S22-L366|M2: scale intelligence sources; multilingual ingestion/document/OCR/transcription; source schedule and discovery triggers; entity registry, proje…|Planned|release / require milestone demonstration and test evidence|
|S22-L367|M3: public country/sector/institution/indicator explorer, geospatial maps, comparison, reports and full institutional dashboard, rights of reply …|Planned|release / require milestone demonstration and test evidence|
|S22-L368|M4: Ask Agenda AI, source-grounded chat, text-to-speech, optional speech-to-text, publication pipeline including PDF, presentation and accessible…|Planned|release / require milestone demonstration and test evidence|
|S22-L369|M5: versioned assessment rubric, nominees/eligibility, voting (all institutional categories via eligible recognitions), independent jury, fraud r…|Planned|release / require milestone demonstration and test evidence|
|S22-L370|M6: external project integrations, subscriptions/API/data exports, operational cost dashboards, localization expansion, security review, performa…|Planned|release / require milestone demonstration and test evidence|
|S22-L371|M7: controlled pilot with selected countries/authorized sources; publish coverage and limitations; expand across all 55 member states with no fal…|Planned|release / require milestone demonstration and test evidence|
|S22-L373|For each phase deliver functioning code, migrations, tests, docs, demonstration script, acceptance evidence and open blockers. Never stop at fron…|Planned|release / require milestone demonstration and test evidence|

## 23. Final directive

|ID|Requirement excerpt|Status|Component / acceptance gate|
|---|---|---|---|
|S23-L377|Build the foundation for a continental research institution that works continuously. Research and trustworthy evidence must precede awards. The s…|In progress|governance / confirm human publication gates|
