# AGENDA 2063 MONITOR
## Recommended Strategic Direction and Implementation Mandate for Codex
**Civic technology • Development intelligence • Citizen participation • Evidence-led accountability**

Promoter: Pan-African (AU) Agenda 2063 Diplomatic Mission (PAAU-2063-DM), an independent, non-state actor initiative and special project of the International Association of Computer Analysts and Researchers (IACAR).

Date: 19 December 2026

### 1. Mandate to Codex

Act as the lead product architect, civic-technology engineer, development research systems designer, AI automation engineer, data scientist, security engineer and implementation lead.

This instruction is a strategic and functional addendum to the existing **Agenda 2063 Monitor Master Codex Implementation Specification — Greenfield Application**, dated 16 December 2026. Read that specification, the repository, AGENTS.md, architecture, implementation status and current data model before changing anything. If the specification is not present, request it or document the unavailable requirements; do not infer that uninspected functionality exists.

The objective is to establish the Agenda 2063 Monitor as Africa's trusted independent development observatory, not simply a dashboard, directory, voting application, award platform or news aggregator.

Learn from the civic technology and accountability approach pioneered by BudgIT: make complex information accessible, trace commitments to delivery, empower citizens to participate, publish credible comparative evidence and engage institutions constructively. Adapt these principles to the broader continental development mandate. Do not clone BudgIT's interface, identity, proprietary assets or content, and do not imply a partnership or endorsement.

Preserve all existing requirements, functionality, branding, data, access controls and integrations. Enhance or extend existing modules instead of creating unnecessary duplicates. Follow the approved stack and architecture: Coolify hosting, Appwrite authentication/storage and other agreed backend services, PostgreSQL/PostGIS as specified for authoritative core data, and the existing AI research orchestration. Do not change the stack without documented technical justification and approval. Use the supplied Agenda 2063 Monitor logo and visual identity when available. No production deployment, migration, paid services or external outreach without authorization.

### 2. Institutional positioning

**Vision:** To become Africa's most trusted independent, citizen-centred development intelligence and accountability platform supporting the realization of Agenda 2063.

**Mission:** To harness AI, research, technology, citizen participation and institutional partnerships to monitor, measure, promote and recognize contributions towards Agenda 2063.

**Philosophy:** Africa's development must not only be promised; it must be monitored, measured, independently verified and experienced by its people.

**Slogan:** Monitoring Africa. Measuring Progress. Recognizing Impact.

**Operating principle:** Discover → simplify → track → verify → measure → engage → publish → follow up.

Use the official AU Agenda 2063 seven aspirations, twenty goals and Second Ten-Year Implementation Plan (2024–2033), its seven Moonshots, targets and indicator definitions as the framework. Version and cite the original definitions. Keep national plans and SDG mappings distinct from official AU indicators.

Position the Monitor as an independent, complementary partner to the African Union's official monitoring arrangements, never as the AU's official assessment, certification or enforcement body. Display the independence statement prominently on methodology pages, reports and awards.

Core values: political neutrality, evidence integrity, openness, citizen empowerment, constructive engagement, inclusion, accountability, data protection, institutional independence and recognition of genuine achievements.

### 3. Strategic coverage

Design for all 55 AU member states, five AU geographic regions, regional economic communities and national/subnational jurisdictions. Expand coverage only as credible sources and operational capacity become available. Distinguish intended coverage from actual monitored and verified coverage.

Monitor national governments, ministries, agencies, commissions, parastatals, local authorities, private companies, SMEs, financial institutions, universities, NGOs, foundations, development agencies, diaspora initiatives and other institutional categories already defined in the master specification.

Monitor all seven thematic ambitions: economic prosperity; continental integration; responsive institutions; peace and security; culture and identity; citizen empowerment; global influence. Retain the full configurable sector/category taxonomy, including agriculture, food security, industrialization, trade, housing, health, education, energy, climate, infrastructure, employment, youth, women, digital innovation and inclusion.

### 4. Ten interconnected strategic modules

Implement each as a public-facing product area and appropriate authenticated/admin workflow within the same application. The following paths are suggested, not mandates to duplicate existing routes; map to existing routes where possible.

| ID | Product area | Required outcome |
|---|---|---|
| SD-01 | Country Watch (/countries) | Country profiles, plans, targets, progress, source freshness, subnational projects, comparable indicators and transparent target gaps. |
| SD-02 | Project Tracker (/projects) | Trace development commitments from announcement through delivery and verified beneficiary outcomes. |
| SD-03 | Corporate Impact Monitor (/institutions) | Evidence-backed business development contributions, differentiated from publicity, pledges and unverified CSR claims. |
| SD-04 | Budget Watch (/budget-watch) | Link policies, approved budget, releases, actual spending, procurement and delivery to relevant Agenda 2063 priorities. |
| SD-05 | Citizens' Observatory (/citizens) | Safe citizen reporting, structured surveys, community priorities, field verification and public feedback. |
| SD-06 | Institutional Scorecards (/scorecards) | Reproducible impact assessments with methodology, evidence coverage, peer comparisons where valid and correction rights. |
| SD-07 | AI Research Centre (/research) | Autonomous, persistent discovery, investigation, evidence gathering and periodic revalidation; public search of approved findings. |
| SD-08 | Development Opportunity Finder (/opportunities) | Identify underserved communities, target gaps and evidence-supported opportunities for interventions or partnerships. |
| SD-09 | State of Africa's Development (/reports) | Searchable, multilingual, downloadable, source-grounded publications, trend visualizations and annual flagship report. |
| SD-10 | Continental Performance Awards (/awards) | Evidence-led nominations, public participation, independent jury, transparent methodology, audit and publication. |

Each module must share the canonical institution, project, indicator, geographic and evidence registries. One project may have several contributors, but should never be counted multiple times in aggregate results. Implement cross-links, filtering, accessibility, APIs and source-level traceability.

### 5. Commitments-to-outcomes accountability engine

Create or extend a structured register linking:
- Policy or commitment, responsible institutions, original announcement/document, target, baseline and due date.
- Funding stage: proposed, approved, allocated, released/disbursed, actual expenditure, with source, fiscal year, original currency and any documented conversion.
- Procurement/contract information when lawfully public, implementer, project location and milestones.
- Implementation stage: announced, planned, funded, underway, completed, operational, outcome verified, delayed, cancelled, disputed or unknown. Record each status transition, evidence and date.
- Physical deliverables and service availability; beneficiary reach, actual outcomes, limitations and evidence.
- Relevant official framework links and separate observatory metrics.

Budget allocations must not be treated as money spent. Payments must not prove completion. Completion must not prove service functionality or impact. Distinguish missing data from zero, verified findings from allegations, and official claims from independent corroboration. No legal or corruption determination based solely on a variance. Display source dates and comparable fiscal periods.

Example workflow: A ministry announces 100 healthcare centres. The system identifies the targets, budget and project locations, searches for actual financial releases and procurement, checks verified completion, functionality, staffing, beneficiary access, and maps findings to relevant development targets. Missing evidence triggers further research and field-verification tasks. Publish only reviewed findings, with uncertainty, institutional replies and next review dates.

### 6. AI-powered continuous intelligence

Extend the existing Autonomous Research Director (ARD) rather than building a second competing engine.

For each scheduled or newly discovered development claim:
1. Identify the research objective, jurisdiction, institution, category, framework mapping and period.
2. Generate relevant, neutral questions and a dynamic research plan with dependencies, evidence requirements, expected outputs and budget/time limits.
3. Retrieve authorized official sources, credible statistics, procurement/budget documents, independent studies and institutional responses across relevant languages.
4. Extract structured claims and observations with page/table references, timestamps, source versions and reproducible citations.
5. Check source independence, discrepancies, duplicates, baselines, targets and conflicting evidence. Treat social media and news leads as pointers, not automatically verified facts.
6. Automatically generate follow-up questions, evidence requests and field tasks when the evidence is insufficient. Route external messages for review before sending.
7. Produce proposed assessments, documented limitations, confidence/coverage and outstanding questions.
8. Route consequential claims, sensitive cases, allegations, awards and disputed data to an authorized human reviewer before publication.
9. Schedule revalidation, notify relevant reviewers of source changes and re-open affected findings when corrections arrive.

Build durable scheduled workflows, idempotent tasks, bounded retries, cost controls, pause/resume, audit trails, source health and coverage dashboards. AI must not fabricate records, invent citations, publish unsupported claims or bypass approval. Prompt injection and untrusted-source content must not override research policies.

Prioritize neglected geographies and sectors, not merely institutions with the highest media visibility. Expose missing-data coverage and stale records publicly where appropriate. Retain multilingual Ask Agenda 2063 AI and Read Aloud/TTS from the master specification.

### 7. Citizen-centred monitoring and constructive institutional engagement

Establish a **Citizens' Monitoring Network** with continental, regional, national and community levels. Implement configurable roles: secretariat administrator, regional coordinator, national coordinator, field monitor, researcher, verifier, editorial reviewer, institutional representative, citizen and observer. Apply least privilege, geographic assignments and separation of duties.

Provide monitor registration, screening, training, competency assessment, assignment queues, inspection checklists, evidence upload, status updates and management dashboards. Training topics: Agenda 2063 literacy, research methods, project tracking, verification, confidentiality, safety, ethics and community engagement.

Citizens should report progress, service availability, problems or community priorities through mobile-friendly forms, optional anonymous public attribution, consent, accessible languages, low-bandwidth support and secure evidence attachments. Allow photographs, documents and optional location metadata only where safe, lawful and necessary. Protect reporters and vulnerable beneficiaries: strip sensitive metadata from public media, redact identifiers, avoid public precise locations for sensitive reports, and prevent unauthorized access. Do not publish unverified accusations.

Create institutional engagement cases from verified findings or unresolved evidence gaps. Support reviewed questionnaires, requests for clarification, recorded institutional replies, corrections and appeals, follow-up tasks and documented outcomes. Allow verified representatives to submit supporting records without modifying independent assessments. Provide publication review and correction workflows, timeline, due dates and transparent public status where appropriate. Track resolutions, not merely complaints.

### 8. Independent performance assessment

Preserve the proposed Agenda 2063 Development Impact Index (ADII) methodology in the master specification:

| Criterion | Proposed weight |
|---|---:|
| Verified development outcomes | 30% |
| Documented Agenda 2063 alignment | 20% |
| Beneficiary reach and inclusion | 15% |
| Sustainability | 15% |
| Transparency and evidence quality | 10% |
| Innovation and scalability | 10% |

Use sector-specific measurable rubrics, minimum evidence thresholds, valid comparison cohorts and deterministic scoring from frozen evidence snapshots. Publish methodology version, input sources, criterion scores, date, coverage and limitations. Do not assign ranked scores when mandatory evidence is missing or compare incomparable institutions. Never use citizen popularity to alter the ADII or official country indicator values.

These are proposed independent index weights, not official AU weights; require governance approval before public deployment. The index must never claim AU accreditation or compliance certification.

For eligible non-political development projects and organizations, preserve the proposed award model: 60% evidence-based ADII, 25% independent jury and 15% normalized valid public voting. Keep nomination windows, rules, fraud detection, recusal, independent audit, appeals and QR-verifiable citations. Government/public institution categories must recognize documented non-electoral projects or service achievements, not candidates, parties or political popularity. Exclude institutions with insufficient evidence. No paid votes, paid rankings, preferential treatment or sponsorship influence.

### 9. Publication and visibility strategy

Build an editorial publishing engine, with scheduled generation of reviewable drafts and approved public release:
- Daily Africa Development Intelligence Brief.
- Weekly sector intelligence and project tracking reports.
- Monthly country reports, corporate impact and thematic intelligence.
- Quarterly regional performance reports.
- Mid-year review and year-end assessment.
- Annual State of Africa's Development — Agenda 2063 Annual Intelligence Report, institutional scorecards and awards evidence compendium.

Provide accessible HTML, source-linked charts and tables, downloadable PDF/CSV, translations, subscriptions, RSS or approved share channels, searchable archives and correction history. Never fabricate coverage statistics or use generic filler reports. Publish specific findings, achievements, gaps, limitations, recommended interventions and follow-up actions. Maintain a public methodology and evidence centre. Essential accountability information must remain freely accessible.

Build media/university/CSO partnership workflows, consent-based mailing lists and communication drafts, but do not automate external publication or contact beyond approved permissions. Institutional authority should emerge from consistent, credible evidence.

### 10. Integration and institutional safeguards

Enable approved, privacy-preserving and source-attributed data adapters for Community Peace Monitor (peace and conflict prevention); PAC-SM (continental trade/industrial development); Contexim (exports/value addition); YES I CAN (skills/youth); Hunger-Free Africa (food and agriculture); WeCan Housing Scheme (housing); and Agenda 2063 Model City (infrastructure and sustainable cities). These are prospective integrations, not assumed to be live. Confirm interfaces, ownership, lawful permissions and data-sharing agreements. Use aggregate indicators where appropriate; never expose safety-sensitive CPM data, confidential commercial records or private user information across projects. Affiliated projects must undergo the same independent assessment, with conflict disclosures and recusal.

Support configurable grants/programme management, impact reporting and approved research/service offerings only if consistent with existing scope. Keep sponsorship, funding and commercial services separate from assessment, editorial decisions and awards. Provide public governance, funding-transparency, methodology and correction-policy pages. Do not build pay-to-rank features.

### 11. Public experience

Use the existing design identity, responsive mobile-first experience and accessible UI. The homepage should immediately explain the independent mission and enable users to explore countries, institutions, sectors, projects, verified findings, published reports, citizen participation and awards. Render only real counts and label coverage and freshness. Use accessible charts, maps with appropriate geographic disclaimers, comparison views and clear evidence status.

Every project/profile should answer: What was promised? What is documented? What was delivered? What is the evidence? Who benefits? What remains unknown? What happens next?

Public user journeys must allow people to:
- Search and explore development evidence by country, sector, institution or project.
- Understand plain-language summaries and inspect sources.
- Compare like-for-like metrics and historical progress.
- Submit a report, track its status and participate in approved surveys.
- Explore verified award nominees and vote under published rules.
- Read or listen to approved intelligence and request clarification.

Admin dashboards must support data coverage, assignment and verification queues, research workflows, editorial review, institutional engagement, corrections, assessment and award audits, access controls and operational health.

### 12. Phased operating direction

Use this indicative roadmap for implementation and operational rollout; actual dates depend on funding, staffing, data, security and readiness:
- Phase 1 (first 90 days): foundation, methodology, source registry, pilot countries, autonomous research, project and budget tracing, verified public findings. Start with a manageable pilot scope selected by evidence availability and regional diversity, not assumed nationwide/continental coverage.
- Phase 2 (months 4–6): field-monitor network, citizen observatory, institutional responses, public scorecards, training and partnerships.
- Phase 3 (months 7–9): broaden national/regional coverage and publish periodic comparative reports, corporate impact analyses and opportunity insights.
- Phase 4 (months 10–12): finalize evidence snapshots, independently audit awards, run voting and jury processes, publish flagship annual report and evidence compendium.

### 13. Execution and acceptance criteria

Before coding, create a gap analysis mapping SD-01 through SD-10 and all addendum requirements to existing implementation, new work, dependencies, risk and acceptance tests. Extend docs/IMPLEMENTATION_PLAN.md, docs/REQUIREMENTS_TRACEABILITY.md, docs/ARCHITECTURE.md and decision logs. Build working vertical slices; do not stop at a conceptual plan or generate only static UI.

Minimum end-to-end tests:
- An authorized AI workflow discovers an official commitment, records sources, creates a linked project, identifies missing evidence and schedules a follow-up.
- Budget approvals, releases, actual spending and delivered outcomes are separately represented and never silently conflated.
- A citizen can submit a report safely; moderators verify or reject it, and privacy controls prevent public leakage.
- A verified institution can respond; an independent reviewer can publish a correction without deleting history.
- An assessment can be reproduced from identical evidence and rubric; insufficient data prevents ranking.
- Reports contain citations, coverage, dates, and transparent limitations.
- Voting permissions, uniqueness, fraud review, jury scoring and audit work without influencing underlying ADII or country indicators.
- Affiliated institutions receive no preferential scores; restricted partner data is not exposed.
- Scheduled research survives process restarts and enforces budgets; unavailable integrations are clearly labeled.
- Existing functions, authorization, accessibility and CI quality gates continue to pass without weakening tests.

Run tests, type checks, lint, migrations and security checks appropriate to the repository; test staging with labeled fixtures, not fabricated production data. Verify mobile, multilingual and accessibility flows. Record actual pass/fail outcomes, unresolved dependencies and next steps. Never declare completion for unimplemented features.

### 14. Reference points

- BudgIT mission and values: https://budgit.org/our-mission-vision-and-core-values/
- Tracka project monitoring: https://budgit.org/our_programs/tracka/
- GovSpend fiscal transparency: https://budgit.org/our_programs/govspend/
- Open States: https://budgit.org/our_programs/open-nigerian-states/
- BudgIT annual reporting: https://budgit.org/about-us/annual-reports/
- AU Agenda 2063 aspirations: https://www.au.int/en/agenda2063/aspirations
- Second Ten-Year Implementation Plan: https://au.int/sites/default/files/newsevents/workingdocuments/43517-wd-Agenda_2063_STYIP_Feb_2024_Launch_Version.pdf

Verify current official definitions, source access permissions, technical documentation and data licensing during implementation.

### Final directive

BudgIT helps citizens follow public resources. Agenda 2063 Monitor must help Africans follow development itself — commitments, financing, implementation, measurable outcomes and citizen experiences.

Build an independent, AI-enabled, evidence-led, citizen-centred continental development intelligence and accountability institution. Our application must deliver useful public evidence throughout the year; awards are the culmination of credible research, not its primary purpose.

Proceed with the repository audit, gap analysis and incremental implementation of this direction, retaining the master specification and obtaining approval for consequential production, governance or external actions.
