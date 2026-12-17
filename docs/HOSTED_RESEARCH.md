# Hosted Research Director · Phases 10–12

The worker also processes [questionnaire drafts](HOSTED_IMPACT.md) through the shared expenditure controls.

See [hosted discovery](HOSTED_DISCOVERY.md) for catalogue settings, institutional verification and report generation.

The [news collector](NEWS_COLLECTION.md) has an independent switch and host list. It produces private leads and does not verify projects.

The web gateway queues investigations in Appwrite. A separate Node process schedules recurring work and advances one durable step per tick. No credentials are configured. The SQLite development workspace remains separate.

## Offline verification

Run `pnpm schema:plan`, `node backend/worker.mjs --once`, `pnpm test`, `pnpm build` and `pnpm test:deployment`. With blank settings the worker exits without a connection. The browser test uses simulated accounts and worker storage and saves a screenshot under .local. The tests exercise fake time, concurrent workers, billing failures and restarts. They cannot establish the transaction semantics of a live Appwrite release.

## Staging after domain setup

1. Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) for backups, identity, web deployment and schema v16. Check the schema before starting either process. Keep the schema key out of runtime services. See [project histories](NEWS_PROJECTS.md) to index existing news drafts.
2. Create a private Coolify service from the same image. Override its command with `node backend/worker.mjs`. Use port 8080 internally and no public route. Start with one replica. Give it BACKEND_MODE=appwrite, APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_DATABASE_ID, APPWRITE_BUCKET_ID and a separate APPWRITE_WORKER_KEY for row reads, writes and transactions. The bucket ID is validated by shared configuration. For [publications](HOSTED_PUBLICATIONS.md) the worker also needs bucket inspection and file creation and removal capabilities. Check the [worker key scopes and connectivity](APPWRITE_RUNTIME.md) before the first tick. Keep schema permissions separate. Optional [email dispatch](HOSTED_NOTIFICATIONS.md) also requires Auth user reads and Messaging submissions when enabled. Keep keys out of builds, logs and the browser.
3. Check GET /health for process liveness and GET /ready for a successful tick in the past 90 seconds. Alert on sustained readiness failures, stale heartbeats, unexpected pauses, queue growth, expired or failed runs and unresolved reservations. A paused worker can still be ready. The dashboard refreshes every 30 seconds while visible and shows recent jobs, schedules, worker identities, errors and usage. External alert delivery requires operator configuration.
4. In Administration → Research Director, use a verified researcher with MFA to queue a weekly electricity investigation for Nigeria for 2024. Inspect the plan, references, five-year comparison and coverage. Restart between steps and verify recovery. Confirm that another editor can record a review and that the author cannot. Stop the schedule. Test duplicate claims with two staging workers before scaling. Use identical policies across replicas.
5. For rollback, pause processing, disable paid AI, stop workers and verify outstanding receipts before reverting to compatible images. Retain the new tables, audit events and ledger.

## Research scope and recovery

A run starts immediately and can repeat every 1, 7 or 30 days for the same observation year. Missed intervals produce one catch-up run. Stopping a schedule leaves existing runs intact. Existing Phase 9 requests enter as one-off offline investigations. Disabled or demoted owners lose execution privileges on subsequent claims.

The worker maps an objective to Agenda goals, checks the bundled 2015–2024 World Bank series for electricity, internet use or basic drinking water, and compares applicable approved Appwrite observations. Regional summaries use unweighted medians and matched five-year changes. Missing values remain missing. Conflicts require review. All outputs remain internal.

Live checks require mission consent and ARD_ENABLE_WDI or ARD_ENABLE_WHO set to true on the worker. The existing pilot covers Nigeria, Ghana, Kenya, Egypt, Cameroon and South Africa for supported electricity, internet or health topics. Registry URLs are never fetched by the worker.

Each run has an hour and each claim has a 90-second lease. Failed steps back off and stop after three attempts. Inspect the source and worker health before resuming failed or expired work. Resuming grants a fresh hour and preserves checkpoints and earlier AI charges. Versioned events and unique job IDs guard competing writes. Pausing blocks new work. It cannot recall a request already sent.

## AI spending policy

[News analysis](NEWS_ANALYSIS.md) has a separate opt-in, host list, excerpt policy and larger reservation. The mission limits below describe standard research calls.

Paid assistance defaults off. Enable only with an approved provider, a provider-side spending limit, a tested token budget, an administrator's authorization in Operations and per-mission consent. A recurring mission carries that consent forward. Stop the schedule to prevent future runs.

| Worker settings | Contract |
| --- | --- |
| ARD_AI_ENABLED, ARD_AI_ENDPOINT, ARD_AI_MODEL, ARD_AI_KEY | Explicit true, full HTTPS chat completion URL without query or credentials, model ID and bearer secret |
| ARD_INPUT_USD_PER_MILLION, ARD_OUTPUT_USD_PER_MILLION | Positive USD per million tokens, up to six decimal places. Include all applicable token charges. |
| ARD_MISSION_MICRO_USD, ARD_DAILY_MICRO_USD, ARD_USER_DAILY_MICRO_USD, ARD_MONTHLY_MICRO_USD | Positive integer limits in millionths of a US dollar. One dollar equals 1,000,000 units. |
| ARD_DAILY_CALLS | Positive integer maximum authorized attempts per UTC day |

The worker sends curated observation IDs, codes, periods, values, generated questions and the evidence verdict. It excludes raw objectives, user details and uploaded material. The endpoint must support messages, max_tokens and non-streaming results with usage.prompt_tokens, usage.completion_tokens and choices[0].message.content. Drafts can include a constrained title and overview, a question priority, matching references and a follow-up question. The worker also sends aggregate project and conflict counts and indicator coverage. Statistical findings are calculated locally.

Before dispatch the worker reserves 4,096 input and 256 output tokens at configured rates, rounded up to whole microdollars. Verify that the provider's tokenizer and formatting fit this allowance. Estimates exclude unconfigured fees. Actual metered cost replaces the hold against the original UTC windows. An observed token overrun disables paid processing. Inspect rates and provider limits before reauthorizing.

Each mission permits one dispatch. A timeout, crash or missing usage leaves a hold and prevents automatic replay. Compare the mission ID, day, model and provider receipt. Only reconcile a confirmed amount in Operations after dispatch ends. Never release a hold because a response is missing. For disputed or above-ceiling receipts disable paid processing and investigate before correcting the ledger. The dashboard is an operational estimate, not an invoice.
