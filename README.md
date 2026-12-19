# Agenda 2063 Monitor

[Phase 47 research quality](docs/PHASE47.md) covers private diagnostics, budget deferrals, evidence follow-up and indicator audits. See the [strategic crosswalk](docs/STRATEGIC_TRACEABILITY.md) for remaining work.

The [implementation handoff](docs/specifications/README.md) contains the master specification and its strategic addendum. Read both alongside the [requirements traceability matrix](docs/REQUIREMENTS_TRACEABILITY.md).

[Phase 43 premium intelligence](docs/HOSTED_BILLING.md) adds regional comparisons for all 827 indicators, institutional licensing and usage monitoring. Apply [Appwrite schema v23](docs/APPWRITE_COOLIFY.md#schema-v23) before upgrading the gateway and worker.

[Phase 42 indicator alerts](docs/HOSTED_NOTIFICATIONS.md) adds personalized statistical watches, multilingual inbox and email reports, and complete multi-indicator press releases.

Phase 41 connects the full registry to [scheduled publications and exports](docs/HOSTED_PUBLICATIONS.md) and the [licensed data API](docs/HOSTED_DEVELOPER.md#phase-41-registry-access).

[Phase 40 institutional impact](docs/INDICATOR_IMPACT.md) links reviewed outcomes to all 827 indicators for project scoring, institutional rankings and award nominations.

[Phase 39 indicator research](docs/INDICATOR_RESEARCH.md) connects the Research Director, Ask, automated reports and exploratory annual projections to the full indicator registry.

[Phase 38 national indicator atlas](docs/INDICATORS.md#phase-38-maps-country-dashboards-and-rankings) connects the full registry to country trends, rankings and benchmark gaps.

[Phase 37 development indicators](docs/INDICATORS.md) covers the searchable registry, annual series, source mappings and worker updates.

[Phase 36 press room and distribution](docs/PRESS_DISTRIBUTION.md) covers multilingual releases, social publishing and the signed media feed.

[Phase 35 public recognition](docs/AWARD_RECOGNITION.md) covers scheduled announcements, public results, verifiable certificates, badges and the Hall of Fame.

[Phase 34 automated award nominations](docs/HOSTED_AWARDS.md) covers verified annual scores, independent screening, voting, judging and integrity checks.

[Phase 33 evidence review](docs/EVIDENCE_ADJUDICATION.md) covers AI assistance, feedback analysis and reviewed corrections to development scores.

[Phase 32 institutional participation](docs/INSTITUTIONAL_PARTICIPATION.md) covers representative verification, evidence, corrections and citizen observations.

[Phase 31 public intelligence portal](docs/PUBLIC_INTELLIGENCE.md) covers live news, country profiles, institutional rankings and automated bulletins.

[Phase 30 intelligence briefings](docs/INTELLIGENCE_BRIEFINGS.md) covers AI drafts, monitored scopes, predictive analysis and deployment.

[Phase 29 live continental intelligence](docs/CONTINENTAL_INTELLIGENCE.md) covers the interactive map, ranking method, institutional comparison and refresh behavior.

[Phase 28 development progress](docs/DEVELOPMENT_PROGRESS.md) covers verified indicators, documented targets and performance by project, institution, goal and aspiration.

[Phase 27 evidence review](docs/CORROBORATION.md) covers independent corroboration, source assessments, conflicting claims and confidence rules.

[Phase 26 project histories](docs/NEWS_PROJECTS.md) covers institutional identification, duplicate detection, reviewer decisions and indexing older drafts.

[Phase 25 multilingual news analysis](docs/NEWS_ANALYSIS.md) covers translation, structured extraction, automatic goal proposals and spending controls.

[Phase 24 news collection](docs/NEWS_COLLECTION.md) covers the staff registry, RSS and Atom intake, country templates, source discovery and Coolify activation.

Local Research Director exercise. Project evidence is synthetic. Framework summaries link to AU references. Use fictional objectives only. Paid inference, external sources, external communications and publication are unavailable.

See [Phase 22 Appwrite runtime and worker setup](docs/APPWRITE_RUNTIME.md) for Coolify settings, key scopes and staging checks.

## Quality assurance

Run `pnpm qa` with the test browser installed. The [Phase 21 guide](docs/QUALITY_ASSURANCE.md) explains the four browser suites, automated accessibility checks, mobile layouts, traceability checks and manual release tests.

## Local development

Start at the [public website](http://127.0.0.1:5173/). See [Phase 8 accounts and permissions](docs/PUBLIC_PORTAL.md) for first administrator setup, institution claims and dashboard access.

Phase 6 adds [Impact & participation](http://127.0.0.1:5173/#impact). See the [local assessment workflow](docs/IMPACT_AND_PARTICIPATION.md) for the proposed weights, evidence rules and simulated roles.

Open [Annual awards](http://127.0.0.1:5173/#awards) for the proposed 2027 cycle. The [Phase 7 guide](docs/ANNUAL_AWARDS.md) covers simulated nominations, ballots, judging and adjudication.

Use Node.js 24 and pnpm 11.25.0. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Both development and preview start a loopback API and timer. Run only one web process at a time. Run `pnpm worker` for background processing without the console. Stop with Ctrl+C. Store files are in the ignored .local directory. Public pages require no credentials. The research console and its simulated desks require a local administrator account.

Open the [phase 3 walkthrough](docs/RESEARCH_PHASE_3.md) for autonomous local discovery, institution review and the knowledge graph.

The [Africa atlas](http://127.0.0.1:5173/countries) uses an offline public statistical extract. See the [phase 4 guide](docs/GEOGRAPHIC_INTELLIGENCE.md) for data sources, method, comparisons and limitations.

Open [Intelligence reports](http://127.0.0.1:5173/#reports) or [Ask Agenda 2063 AI](http://127.0.0.1:5173/#ask). See the [phase 5 guide](docs/INTELLIGENCE_STUDIO.md) for language, speech, historical evidence and model limits.

## Walkthrough

Sign in as an administrator and open [Research Director](http://127.0.0.1:5173/admin/research).

1. Open Rural broadband rollout. Compare the bulletin and digest, then inspect the two operational rows. Check the source locators and hashes.
2. Inspect Solar energy access for conflicting values. Inspect Agricultural processing for a single origin and the follow-up audit. Regional trade corridors has announcements only.
3. Create a mission for rural broadband rollout in West Africa in 2026. Preview, launch, pause and resume. Enter an internal review note after completion. Repeat with a retrieval cap of 2 to see the budget stop.

See the [phase 2 guide](docs/RESEARCH_PHASE_2.md) for framework search, mapping decisions, provider verification and AI review. The default planner uses local text similarity, a goal classifier and fixed question patterns. An optional local model adapter is inactive. See [architecture and safeguards](docs/ARCHITECTURE.md), [delivery plan](docs/IMPLEMENTATION_PLAN.md) and [traceability](docs/REQUIREMENTS_TRACEABILITY.md).

## Validation

Run `pnpm test`, then `pnpm build` and `pnpm test:browser`. Browser tests use installed Edge or BROWSER_CHANNEL=chrome and an isolated in-memory store. Screenshots are written under .local. Use `pnpm preview` for the compiled interface.

The local suite checks six synthetic missions including three agreements, one disagreement, one single-origin outcome and one evidence gap. All findings in this corpus are checked against their source rows. These fixtures do not measure accuracy on real documents. Cloud CI, Docker, live inference and production access controls remain unverified.

## Coolify

The [Appwrite and Coolify runbook](docs/APPWRITE_COOLIFY.md) covers the web gateway. The [Phase 20 runbook](docs/PRODUCTION_RECOVERY.md) covers security controls, performance budgets, encrypted backups, isolated restore drills and release checks. Run `pnpm preflight` after the build for offline checks. The [Phase 19 guide](docs/HOSTED_DEVELOPER.md) covers developer access, key management, usage and signed partner feeds. The [Phase 18 guide](docs/HOSTED_BILLING.md) covers test subscriptions, premium comparisons and revenue monitoring. The [Phase 17 guide](docs/HOSTED_PUBLICATIONS.md) covers /library, independent publication review, automated PDF and PowerPoint generation and CSV and JSON exports. The [Phase 16 guide](docs/HOSTED_NOTIFICATIONS.md) covers private notifications, optional email and scheduled intelligence reports. The [Phase 15 guide](docs/HOSTED_ADMIN.md) covers hosted account management, access controls, monitoring and security review. The [Phase 14 guide](docs/HOSTED_PUBLIC.md) covers released profiles, /intelligence and multilingual /ask. The [Phase 13 guide](docs/HOSTED_AWARDS.md) covers annual rounds, nominations, public ballots, judging, appeals and audit. The [Phase 12 guide](docs/HOSTED_IMPACT.md) covers hosted assessments, evidence submissions and questionnaires. The [Phase 11 guide](docs/HOSTED_DISCOVERY.md) covers document discovery, institutional evidence and internal reports. The [worker runbook](docs/HOSTED_RESEARCH.md) covers scheduling, monitoring and AI spending controls. Run `node backend/worker.mjs --once` with empty settings for an offline startup check. The production Node service runs on port 8080. Leave runtime settings empty to serve the public site with account services offline. No Appwrite secrets belong in Vite variables, build arguments or source control.

Use `pnpm schema:plan` for the offline schema manifest. Run `pnpm build` followed by `pnpm start` to serve the production bundle, or `pnpm test:deployment` for an isolated HTTP and browser rehearsal. The private SQLite worker remains local.
