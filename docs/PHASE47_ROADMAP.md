# Agenda 2063 Monitor • Gap review and delivery plan from Phase 47

19 December 2026 • Reviewed through Git revision 91b99fa • Recommendations for decision

## Decision

Start with one independently reviewable development finding. The first release should let a reader follow a documented promise to the evidence for delivery, see what remains unknown and find the next review date. A withheld decision is a valid research outcome. Publication volume is a poor acceptance test.

The [master specification](specifications/Agenda_2063_Monitor_Master_Codex_Implementation_Specification.md) remains the baseline. The [strategic addendum](specifications/Agenda_2063_Monitor_Recommended_Strategic_Direction_Codex_Prompt.md) expands it. Keep the [existing IDs](REQUIREMENTS_TRACEABILITY.md) and link new acceptance evidence to both sets of requirements. This is a capability review, not certification of every clause.

## What the live system demonstrates

Read-only Appwrite observations around 14:14 UTC. Tables were read sequentially. These figures are a point-in-time sample.

| Measure | Observed | Interpretation |
|---|---|---|
| Collection | 56 RSS and 2 Atom sources healthy across 55 member scopes, 2,336 stories, 285 pending sources | Country feed availability does not establish local publisher diversity, independent confirmation or verified national coverage. |
| Statistics | WDI bulk release 18 Dec 2026, 419 jobs, 414 current, 5 empty, 0 retries | Recovery is working. 408 of 827 codes had no job yet. A bundled observation can still be available. Recheck after a full pass. |
| Analysis | 2,342 job records across 2,336 story IDs. 2,240 queued, 2 blocked, 37 drafts, 63 rejected | A story can have multiple versions. Of queued jobs, 1,037 showed budget exhaustion and 1,203 awaited a worker. A draft is unverified. |
| Spending | 100 of 100 daily calls, $0.270053 metered, $1 daily and $15 monthly limits | Calls constrained analysis that day. At 100 attempts a day the static queue needs at least 23 daily allowances, before new arrivals or competing calls. This is not a completion forecast. |
| Evidence | 6 indexed findings. Latest sweep covered 6 cases, 10 withheld claims, 0 supported, 0 conflicts. No saved news identity reviews or evidence checks. | The automated sweep ran. It cannot substitute for independent sources or a reviewer. The batch counts claims separately from cases. |
| Release | 0 public selection rows | No live headline or indicator bulletin approval in this pipeline. This says nothing about other publication channels. |

**Interpretation.** The [AI validator](../backend/news-analysis.mjs) checks structure, translated numbers, source quotes and goal references. Several distinct failures share a generic rejection reason. The 63 rejected results do not identify a root cause. [Project indexing](../backend/news-projects.mjs) skips the Other category and checks digests. The difference between 37 drafts and six findings requires a record-level explanation. [Corroboration](CORROBORATION.md) normally requires two independent supporting groups. [Public releases](PUBLIC_INTELLIGENCE.md) require separate editorial action. Increasing calls alone cannot supply any of these approvals.

## Ten strategic products

“Partial” means a working component exists but the complete requested journey remains open. “Missing” below refers to a dedicated workflow. Existing modules should be extended in place.

| ID and scope | Existing evidence | Remaining gap and acceptance test | Phase |
|---|---|---|---|
| SD-01 Country Watch • partial | [Atlas](../src/Atlas.tsx), [indicator registry](INDICATORS.md), [framework](../research/framework.mjs) | Attach dated national plans, official targets, regional memberships and safe subnational locations. Distinguish editorial proxies from official definitions. Show a comparable target gap and a case with no defensible comparison. | 48, 49, 53 |
| SD-02 Project Tracker • partial | [Project histories](NEWS_PROJECTS.md), [progress](DEVELOPMENT_PROGRESS.md) | Link a stable project to commitments, locations, milestones, contributors and service outcomes. Merge duplicate reports without double-counting partners. Preserve disputed transitions and reasons. | 49–51 |
| SD-03 Corporate Impact Monitor • partial | [Institution participation](INSTITUTIONAL_PARTICIPATION.md), [impact](INDICATOR_IMPACT.md) | Distinguish CSR announcements from independently documented effects. Test joint financing, aliases, conflicts, replies and public correction history. | 49, 52, 54 |
| SD-04 Budget Watch • missing fiscal workflow | [Schema](../backend/schema.mjs), [progress](../backend/progress.mjs) contain adjacent project evidence. AI and subscription budgets serve different purposes. | Trace a vote or appropriation through releases, contracts, spending and delivery. Keep currency, fiscal periods and missing amounts explicit. A payment alone cannot move a site to operational. | 49–51 |
| SD-05 Citizens’ Observatory • partial | [Participation](../backend/participation.mjs), [adjudication](EVIDENCE_ADJUDICATION.md), [surveys](../backend/survey-worker.mjs) | Add screened and trained monitors, regional assignments, inspection queues, low-bandwidth reporting, consent, redaction and safe status tracking. Test anonymous public attribution and denied cross-region access. | 52 |
| SD-06 Institutional Scorecards • partial | [Six criteria](../research/assessment.mjs), [hosted assessment](../backend/impact.mjs), [comparisons](CONTINENTAL_INTELLIGENCE.md) | Keep project attainment distinct from ADII. Freeze sector rules, comparison cohorts, citations and eligibility. Replay scores, suppress incomplete and incomparable ranks, show limitations and appeals. | 54 |
| SD-07 AI Research Centre • partial | [Hosted Director](../backend/director.mjs), [local planner](../research/plan.mjs), [worker](PHASE46.md) | Connect the hosted stages to bounded question plans, document citations, follow-up tasks, independent source checks and revalidation. Resume a failed mission without duplicate charges or release. | 47, 48, 51 |
| SD-08 Opportunity Finder • partial | [Indicator atlas](../src/IndicatorAtlas.tsx), [outlook](../backend/outlook.mjs) | Explain local unmet need, target, coverage, uncertainty and possible interventions. Exclude stale or non-comparable observations. Missing data must never imply poor performance. | 53 |
| SD-09 State of Africa’s Development • partial | [Publications](HOSTED_PUBLICATIONS.md), [bulletins](../backend/dispatches.mjs), [alerts](HOSTED_NOTIFICATIONS.md) | Prove an editorial calendar from daily briefs through annual report, translations, accessible audio, downloads, search, revision history and withdrawals. Verify that source changes reach every affected edition. | 51, 55, 57 |
| SD-10 Continental Performance Awards • partial | [Hosted awards](HOSTED_AWARDS.md), [discovery](../backend/award-discovery.mjs), [recognition](AWARD_RECOGNITION.md) | Verify approved rubric and category eligibility, exclusions, voter uniqueness, fraud review, recusals, independent audit, appeals and revocation through a full rehearsal. Confirm award votes cannot change ADII or national data. | 54, 57 |

## Recommended sequence and exit conditions

The phase numbers are proposed. The operating windows follow addendum §12 and depend on staffing, evidence access and approvals. Start privacy, security, accessibility and governance reviews in Phase 47 and repeat them at each release.

### First 90 days • prove a small public accountability pilot

**47 — News quality and review operations.** Reconcile each story version to its job, charge, draft, finding and disposition. Record safe reason codes for malformed output, missing fields, number mismatch, invalid quote, unsupported mapping, changed content, ineligible source and uncertainty about provider usage. Separate relevant news from non-project items. Report queue age, language, country, original publisher, cost per usable finding and reviewer workload. Avoid cycling every queued row hourly when a shared limit is exhausted. Resume at the relevant UTC budget boundary and preserve earlier manual overrides.

- Start with the six indexed findings and independently label a permitted evaluation set spanning English, French, Arabic, Portuguese and Swahili. Include quantities, copied stories, conflicting dates and unsupported claims. Measure extraction precision and recall, quotation accuracy, translation fidelity and cost by language. Report denominators and small samples. Agree thresholds before changing models.
- Test a restart, a changed digest, exhausted daily and monthly limits, an interrupted reservation, and a duplicate. Require one accounted outcome per attempt, no duplicate charge, and no unsupported release. Keep the current budget until the measured return merits a change. Do not automatically resubmit historical rejected results.
- Reconcile the full 827-code sweep by provider, release, origin, last success and next action. Display actual coverage separately from scheduled coverage. Keep no-observation codes visible.

**48 — Official definitions, source rights and architecture decisions.** Version AU plan, Moonshot, target, benchmark, national plan and SDG relationships, units, polarity, provenance, disaggregation and comparison rules. The 819 WDI and eight UN series have editorial mappings. Verify official status individually. Distinguish the 55-state selector from WDI reporting geography. Choose a small, regionally diverse pilot only where independent reporting, financial records and reviewer capacity exist. Publish source permissions, health and coverage gaps at safe granularity.

Record an architecture decision before new fiscal or spatial storage. The hosted code uses React, Node and Appwrite. The master proposes PostgreSQL/PostGIS and the addendum expects an authoritative core. Decide ownership, identifiers, schema contracts, permissions, migration, reconciliation and rollback. Keep production unchanged pending approval. Refresh [architecture](ARCHITECTURE.md) and [delivery plan](IMPLEMENTATION_PLAN.md), which still describe early local work. Test version changes and reject incompatible years, currencies and units.

**49 — Commitment and project register.** Extend existing case IDs with original document, version, page/table, baseline, target, deadline, responsible parties, roles, sites, dated stage events and confidence. Preserve aliases, merges, splits and revisions. Two publishers and two financiers describing one site must yield one project and one beneficiary count. Display unknown, disputed, cancelled and delayed states separately.

**50 — Budget Watch and procurement.** Model proposal, approval, allocation, disbursement, actual expenditure, procurement, amendments and implementation as distinct dated facts. Cite each amount in its original currency and fiscal period. Record conversion basis separately. Reconcile partial and multi-year payments. Flag discrepancies for investigation without inferring misconduct. Prove that an approved budget with unknown releases yields no spending figure or delivery credit.

**51 — Autonomous follow-up and first public case.** Extend the existing worker with bounded dependent tasks, evidence requirements, language-aware official document retrieval, OCR where authorized, versioned citations and reviewer assignments. A missing fact creates a follow-up with owner and due date. A changed source reopens the case. Route any external request to a human. Publish approved, redacted findings through the existing bulletin path with institutional reply, limitations and next review. Test a withdrawal across the page, API, rankings and RSS.

Pilot scenario from addendum §5. In staging only, trace a promise of 100 clinics. Distinguish announced sites, funded sites, inspected buildings, staffed facilities and verified patient access. If staffing records are missing, show that gap and assign follow-up. A live pilot requires real permitted records and an independent decision. Withhold publication if no case qualifies.

### Months 4–6 • participation and assessment

**52 — Citizens’ Monitoring Network and institutional replies.** Introduce geographic assignments, training and competency checks, field checklists, protected attachments, redaction, safe locations, consent and low-bandwidth reporting. Track complaints and clarification requests through acknowledgement, reply, resolution, appeal and correction. Test reporter privacy, unauthorized access, recusal, attachment handling and complete revision history before field intake.

**53 — Country, sector and opportunity pages.** Join plans, verified projects, budget stages and comparable indicators across countries, regions, communities and institutions. Provide accessible map alternatives, shared search, plain-language evidence pages and intervention options. Balance neglected areas against high-volume media. A sparse country should show its evidence gaps and no speculative ranking.

**54 — Independent scorecards and corporate impact.** Get governance approval for sector rubrics and comparable cohorts. Preserve proposed ADII weights of 30/20/15/15/10/10 for outcomes, alignment, inclusion, sustainability, transparency and innovation/scalability. Test that the same frozen evidence produces the same calculation hash, a missing mandatory criterion blocks ranking, and sponsor, affiliate and popularity changes have no effect. Publish methodology, funding, conflicts, corrections and appeal rules.

### Months 7–9 • reporting and responsible expansion

**55 — Editorial calendar and public discovery.** Schedule daily, weekly, monthly, quarterly, mid-year and annual drafts. Show verified coverage, changes, open questions and next steps. Require an editorial decision, accessible HTML, PDF/CSV, source links, translations, grounded Ask answers and Read Aloud. Test a correction in exports, archive, subscriptions and RSS. Keep essential accountability information free.

**56 — Partnerships and expansion.** Retain existing [signed adapters](../backend/partners.mjs). Four addendum programmes have named hooks. Assess Hunger-Free Africa, WeCan Housing Scheme and Agenda 2063 Model City separately. Require agreements, aggregate-only fields, affiliation disclosures and independent review. Prove disabled integrations cannot imply live data. Expand jurisdictions only after source, safety and staffing checks. Separate partner, grant and commercial permissions from editorial roles.

### Months 10–12 • independent audit and annual release

**57 — Annual evidence freeze, awards and flagship report.** Rehearse the proposed 60% ADII, 25% independent jury and 15% normalized valid vote model only after approval. Test political exclusions, collusion, concurrent duplicate votes, audit export, appeal, certificate verification, QR and revocation. Publish the reviewed annual report and evidence compendium independently of award readiness. No invented winners or calendar commitments.

## Master requirements that cut across the ten products

| Master sections | Evidence and remaining decision | Accountable function and checkpoint |
|---|---|---|
| §§1–4, 15 • identity, taxonomy, geography and screens | [Public portal](PUBLIC_PORTAL.md) and [atlas](GEOGRAPHIC_INTELLIGENCE.md) exist. Inventory each public and authenticated journey by permission, actual route, mobile state, translation, empty state and accessibility. Verify editable category and sector coverage, geography versioning, disputed-boundary notices and independent status on reports and awards. | Product and methodology leads, 48–55 |
| §§5, 16 • architecture and API | [Service](../backend/service.mjs), [schema](../backend/schema.mjs) and [licensed API](HOSTED_DEVELOPER.md) exist. A licensed API alone does not fulfil the full versioned public, research, ballot and admin contract. Test schema compatibility, idempotency, pagination, permissions and generated-client coverage. Record which proposed technologies are adopted, deferred or replaced. | Engineering, 48 before new persistence |
| §§6–10 • ARD, ingestion, graph, identity and evidence | Distinguish local planning from hosted execution. Prove configurable role and tool permissions, multilingual retrieval, lineage, independent corroboration, entity resolution and corrected graph links with a replayable case. Treat search results and aggregator links as leads. | Research and verification, 47–51 |
| §§11–13 • assessment, participation and awards | [Public project ranks](PUBLIC_INTELLIGENCE.md) average eligible project results and may include a single project. They measure attainment against a project’s own target. The independent institutional index evaluates six criteria. Trace every nomination back to the correct approved measure before using it in an award. | Methodology board and independent auditor, 54 and 57 |
| §14 • Ask, reports and speech | [Ask and publications](HOSTED_PUBLIC.md) need language-by-language evaluation. Test permissions, refusal when evidence is insufficient, citations, speech controls and text fallback when a voice is unavailable. | Editorial and accessibility leads, 51 and 55 |
| §§17–18 • governance and sustainability | [Admin](HOSTED_ADMIN.md), [billing](HOSTED_BILLING.md) and signed integrations exist. Verify separation of duties, affiliations, funding disclosures, editorial independence and incident escalation. Require permission before contacting partners. | Governance lead, before pilot and at 56 |
| §§19–21 • security, privacy, recovery and evaluation | [Recovery](PRODUCTION_RECOVERY.md) and [QA](QUALITY_ASSURANCE.md) are starting points. Require a jurisdictional privacy review, retention/deletion tests, prompt-injection and malicious upload tests, independent restore drill, measured recovery targets and staging load evidence. Test 100 readers and 25 voters first, then scale only within authorized capacity. | Security and operations, every release and before voting |
| §§22–23 • milestones and continuing delivery | Retain M0–M7 and original IDs. Link each requirement to owner, implementation, test result, environment, review date and residual risk. Add SD references without resetting the baseline. Keep FAQ and documentation paired as each feature ships. | Release owner, starting in 47 |

## Verification and limits

Local checks on the reviewed revision passed. The unit suite passed 241 tests, the help check verified 34 paired topics and the traceability check found 91 features and 215 baseline requirements. The tracker still labels 131 in progress and 84 planned. This is a coverage inventory, not a completion percentage. Reconcile implementation evidence before assigning completion. The addendum requires its own linked entries.

No new paid calls, production edits, external contact, migration, live voting, penetration test, provider price verification, restore drill or load test formed part of this review. Live worker observations cannot establish the accuracy of an individual claim, legal permission to reuse a source, or the operational status of every integration. No governance decision or new architecture is implied.
