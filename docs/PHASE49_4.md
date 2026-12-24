# Phase 49.4 · Direct OpenAI research

The [Phase 49.3 controls](PHASE49_3.md) and [publisher rights requirements](PHASE49_2.md) continue to apply. Use schema v27. No migration, automatic pilot, blanket reconciliation or changes to existing rights are required. Before changing the processing provider check the applicable publisher licences, consent, data handling permissions and project retention settings. Suspend sources that cannot use the new provider.

## Switch the private AU55 worker

1. In Administration → Research Director → Operations select Stop paid AI. Pause processing, drain work, record outstanding charges and stop the previous worker. Preserve its configuration privately for rollback. Verify that no older container writes to the same database.
2. In the selected [OpenAI API project](https://platform.openai.com/api-keys) create a dedicated project key with permission to retrieve model metadata and create chat completions. Confirm model availability and [prepaid credit](https://platform.openai.com/settings/organization/billing/overview). Keep secrets out of the web service, build arguments, browser and Git.
3. On the worker set ARD_OPENAI_KEY as a runtime secret. Remove ARD_AI_KEY and replace any stale OpenRouter values. Use these worker settings with existing Appwrite, AU55, news, language, registry and publisher controls. Keep any stricter existing limits. The example uses 100 daily attempts, including retries. Leave automatic backlog processing off during initial verification.

~~~dotenv
ARD_AI_ENABLED=true
ARD_AI_PROVIDER=openai
ARD_AI_ENDPOINT=https://api.openai.com/v1/chat/completions
ARD_AI_MODEL=gpt-6-luna
ARD_OPENAI_REPORT_MODEL=gpt-6-luna
ARD_INPUT_USD_PER_MILLION=0.1
ARD_OUTPUT_USD_PER_MILLION=0.5
ARD_DAILY_MICRO_USD=1000000
ARD_MONTHLY_MICRO_USD=15000000
ARD_USER_DAILY_MICRO_USD=1000000
ARD_MISSION_MICRO_USD=10000
ARD_DAILY_CALLS=100
ARD_AI_TIMEOUT_MS=45000
ARD_NEWS_BACKLOG=false
~~~

4. Deploy web and worker targets from the same revision. Resume processing with paid work off. Check one fresh worker, Deployment · Matching, AI expenditure and Operations → AI reliability. Model checks run about once per minute and expire after two minutes. New direct routes stop inherited authorization at first successful access. Confirm the selected route and funds before an administrator selects Authorize capped AI calls. Existing eligible queued work may start immediately. Use an isolated staging project for a single controlled test first.
5. Compare a metered test dispatch with project usage. Verify a draft, source citations and human review. Check all daily and monthly holds before enabling backlog. Model changes affect the original research scope, so refresh readiness and preview before making any separate pilot decision.

## Costs and controls

The worker uses [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) with storage disabled, no redirects and bounded responses. It requests strict JSON schemas for news and validates evidence locally. Refusals and truncated outputs cannot become drafts. The [model access check](https://developers.openai.com/api/reference/resources/models/methods/retrieve) does not verify write permissions or account balance. An explicit insufficient_quota response stops paid calls immediately. Rate limits retain the cooldown. Check provider billing separately. Estimates count all input at the uncached rate and include reported reasoning tokens in output. Actual invoices may differ. The local budget does not cover outside API clients.

| Task | Model | Standard input / output USD per million | Maximum reservation in micro USD |
|---|---|---|---|
| Standard calls, reports by default | [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) | 0.10 / 0.50 | 538 |
| News excerpt / full article | GPT-6 Luna | 0.10 / 0.50 | 1,844 / 4,536 |
| Optional report and briefing synthesis | [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol) | 2 / 10 | 28,672 |
| Optional report and briefing synthesis | [GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra) | 8 / 40 | 114,688 |

ARD_OPENAI_REPORT_MODEL optionally selects gpt-6.2-sol or gpt-6.3-astra only for research synthesis and briefings. Both exceed the example mission limit and require separate budget approval. Startup rejects incompatible configurations. Evidence corroboration and scoring remain rule-based. Review standard rates before enabling paid calls. Direct mode rejects higher daily and monthly limits and incompatible Luna rates.

## Holds and operator fallback

Preserve all historical reservations, including the previously observed 340 interrupted jobs. The count can change. For legacy OpenRouter generation checks only, optionally supply a separate ARD_OPENROUTER_RECEIPT_KEY on the worker. Without it pending lookups wait. Direct OpenAI charges require verified individual evidence under Original research → News reservations. Never use a project usage total as an individual receipt. Confirm zero cost and non-execution independently before Queue recovery. Unknown outcomes remain reserved. The existing two-retry limit for proven connection failures remains in force.

For fallback stop paid work, pause and drain, stop the worker, remove OpenAI credentials and restore the original OpenRouter model, key, prices and https://openrouter.ai/api/v1/chat/completions endpoint with ARD_AI_PROVIDER=openrouter. Verify both balances and matching builds before resuming paid work. No ambiguous dispatch is replayed automatically on another provider.

## Verification

Run pnpm test:help and pnpm qa. The simulated checks in tests/phase494.test.mjs use no live key or provider funds. See [requirements traceability](REQUIREMENTS_TRACEABILITY.md) for coverage. Production model access, charges, worker version and pilot readiness require separate checks after deployment.
