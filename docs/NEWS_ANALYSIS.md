# Phase 25 · News analysis and translation

Open **Administration → Research Director → News & sources → News inbox**. Use Refresh list after a worker tick. Compare draft translations against the original headline and excerpt. Inspect the exact source phrases under each proposed finding and the record fingerprint. Collection scope can differ from the place mentioned in a story.

See [Phase 46](PHASE46.md) for automatic reading languages and the optional historical sweep.

## Deployment sequence

1. Preserve a backup and its matching release. Run the [schema migration](APPWRITE_COOLIFY.md) with a separate provisioning key and check schema v21 before switching the gateway and worker. The private `newsAnalyses` table feeds [project histories](NEWS_PROJECTS.md). Upgrading from v11 also adds the two [news collection](NEWS_COLLECTION.md) tables. Existing archive checks require matching manifests.
2. Configure RSS or Atom collection and the [shared AI endpoint, model, key, rates and limits](HOSTED_RESEARCH.md). Verify that the model supports JSON responses, multilingual content and prompt and completion token accounting. Set credentials on the worker only.
3. Confirm consent, privacy, licensing, retention and provider data handling for every approved feed. Only the headline and the stored excerpt are sent as user content. They may contain personal information. The worker does not retrieve the article body. Hosts below refer to the feed provider, including all of its syndicated content. Use dedicated hosts when permissions vary. Do not authorise a mixed provider unless all its feeds are cleared.
4. Set the following worker variables, replacing the illustrative host. Keep the switch off until ready.

```dotenv
ARD_NEWS_AI_ENABLED=true
ARD_NEWS_AI_HOSTS=feeds.example.org
ARD_NEWS_TRANSLATION=en
```

The comma-separated exact hosts must also appear in `ARD_NEWS_HOSTS`. Both `ARD_AI_ENABLED` and `ARD_NEWS_ENABLED` must be true. A worker with news AI configured queues new and corrected entries from eligible sources. The Operations paid AI switch must be on for dispatch. It also controls other AI workflows. Existing items can be queued individually by an administrator with the News AI worker online. Review backlog before enabling paid calls.

English is always produced for the framework classifier. Set one additional translation target per worker deployment using `fr` (French), `pt` (Portuguese), `sw` (Swahili) or `ar` (Arabic). The default `en` produces English only. Keep replica settings consistent. A target change applies to future processing and does not retranslate previous drafts. Detection and translation quality depend on the model. Validate a controlled multilingual feed in staging with fluent reviewers.

## Expenditure and recovery

A news job reserves the ceiling of 8,192 times the input rate plus 2,048 times the output rate, in microdollars using the configured USD per million prices. The message payload is capped at 7,000 UTF-8 bytes. Set the mission, daily, monthly and per-user limits high enough to permit a single reservation if desired. News uses one shared per-user budget under `news-desk`. Use a provider-side hard limit as well. A shared budget deferral waits until the next relevant UTC reset. Open reservations can trigger a one-minute recheck. See [Phase 47 diagnostics](PHASE47.md). Unconfirmed usage keeps the hold for review in Operations. A token overrun stops paid dispatch. An invalid but metered reply still incurs its reported usage.

The worker attempts one analysis per tick. A lease and an immutable charge ID guard against automatic duplicate spends for each country-scoped story and fingerprint. The same article collected in different country scopes can incur separate charges. Interrupted and rejected jobs do not replay automatically. Suspend collection to hide a source's drafts. Disable the news AI flag and restart to stop this queue without stopping feed collection. Previously dispatched calls cannot be recalled.

## Review boundaries

The model proposes a category, stage, original-language project and institution names, locations, amounts, beneficiaries, outputs and dates. Signed numeric expressions and percentages are compared across the original and translations. This cannot determine whether the correct currency, unit, attribution or meaning was preserved. Missing details stay absent. The worker accepts only source excerpts for facts and stage support, checks goal IDs against the existing 20-goal framework and derives aspiration names locally. The English classifier can add a goal with two matching terms. A maximum of three proposals is shown. An unrelated item has no proposed goals. Human review is required before relying on any draft.

No score, verified evidence, institution, project or publication is created by this workflow. Corrections select a new fingerprint and remove the earlier draft from the current view. Test locally with `node --test tests/news-analysis.test.mjs` and `pnpm test:deployment`. All model responses in those tests are synthetic.
