# Research architecture

## Hosted path through Phase 47

The production website and private worker use Appwrite records. The worker ingests approved feeds, meters draft attempts by story digest, indexes project leads and recomputes evidence from active source groups. Staff review and independent release gates are separate. The [research quality views](PHASE47.md) join existing records on demand. No new store or public data endpoint is required. The master specification’s relational and spatial architecture remains an open decision before fiscal data expansion.

## Local research architecture

```text
React operator console -> loopback Vite middleware -> SQLite missions
                                                       ↑
background timer -> planner -> approved catalog -> fact checker -> internal report
                      ↳ optional local question rewrite
```

The worker and the API share one local store. The worker also runs without a browser via `pnpm worker`. Each synchronous step commits under BEGIN IMMEDIATE. A model call reserves a slot in a separate transaction before leaving the process. A stale reservation falls back after 25 seconds. A completed mission creates one successor after 30 days via unique trigger. The timer must be running. The queue is serial, FIFO, and sized for small local exercises.

## Data and contracts
- missions(id UUID primary key, trigger unique nullable, body JSON). Each mission owns questions, plan snapshots, dependent tasks, events, source passages, findings and review note. Task dependencies reference earlier task IDs. The findings reference mission-local source IDs and row locators. Timestamps use epoch milliseconds. settings(key, value) records initial discovery.
- GET /api/state returns missions and catalog. POST /api/plan previews a plan. POST /api/create persists one. Both accept objective, year, region, depth and cap. POST /api/action accepts id, op (pause, resume, cancel or review) and a required reason for review. Writes require JSON and matching Origin. Invalid input returns 400, policy failure 403, oversize 413 and throttling 429.
- Local operator may inspect all fixtures, start and control missions and record internal notes. Worker may retrieve approved local rows. Optional model may rewrite five questions. No role can approve public claims, contact people, incur paid API fees or publish.
- Local files and memory are trusted. The [local portal](PUBLIC_PORTAL.md) requires a local administrator session for the simulation. Keep Vite on loopback and keep personal information out. The independent [hosted service](APPWRITE_COOLIFY.md) uses Appwrite when explicitly enabled. It excludes SQLite and the simulated research worker.

## Research method local-v1
The catalog is an English-language synthetic test corpus. Each entry describes one topic, region, year and metric. IDF-weighted cosine similarity selects one topic with a minimum score of 0.19. Region and year must match. Weak matches can still be wrong. Findings describe the retrieved metric only. No framework alignment, inferred causal impact or official standing follows from a match.

Plans use fixed roles and dependencies. The optional Ollama adapter rewrites questions and can prioritize follow-up research under the [phase 2 policy](RESEARCH_PHASE_2.md). The model cannot change execution. A 20-second timeout, 384 predicted-token setting, one reservation per stage per mission and ten reservations per UTC day bound local use. No commercial provider adapter is registered. No live model has been evaluated. If enabling later, use a locally installed, offline-only model and disable cloud routing. See [Ollama generation API](https://docs.ollama.com/api/generate).

The local connector allows only five source IDs, with a sixth denied fixture. Table rows retain edition, origin, SHA-256 and original text. Announcements are excluded from operational comparisons. Equal figures from two distinct operational origins with different row hashes are corroborated. Disagreements are disputed. Missing or inconsistent data triggers one audit branch. The audit fixture has no additional observations. Unsupported topics stay inconclusive. Human review records a note only. Real sources will require authorized connectors, independently validated origins, preserved snapshots, date/unit checks, correction propagation and adjudication.

## Operational limits
Each profile sets a retrieval ceiling of 20, 80 or 200. The current DAG needs at most five lookups before retries. The remaining profile depth is reserved for later planning. A mission expires after 24 hours of elapsed time, checked on dispatch. Local retries count against its cap. No automatic retries of model requests. Daily spending and paid-tool reconciliation remain blocked pending authorization. Stop all local workers before copying the ignored .local directory for a development backup. Restore only to a separate test checkout using the same schema. No production recovery guarantee.
