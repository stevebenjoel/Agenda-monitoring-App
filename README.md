# Agenda 2063 Monitor

Local Research Director exercise. Project evidence is synthetic. Framework summaries link to AU references. Use fictional objectives only. Paid inference, external sources, external communications and publication are unavailable.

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

The Dockerfile serves static files only on port 8080 with an HTTP check at /health. Without a production API the console displays a service unavailable message. Do not expose the local worker. Appwrite authentication, authorization and the hosted research service must be implemented before shared use.

Leave both build arguments blank until the domain is ready. The existing Appwrite client is reserved for a future integration. Register the frontend hostname in Appwrite when connecting the following public settings.

| Name | Value |
| --- | --- |
| VITE_APPWRITE_ENDPOINT | Public Appwrite API URL ending in `/v1` |
| VITE_APPWRITE_PROJECT_ID | Appwrite project ID |

Rebuild after changing either value. Vite embeds them in browser code. Keep API keys and server credentials out of the frontend. For local testing later, copy `.env.example` to `.env.local`, fill in the public values and restart Vite.
