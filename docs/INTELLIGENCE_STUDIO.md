# Phase 5 · Reports, questions and speech

Use Node 24 and pnpm 11.25.0. Start the local console with pnpm dev, or pnpm build followed by pnpm preview. The worker and SQLite API must be available. The Coolify image does not include them.

## Reports

Expand [Indicator research and predictive analysis](INDICATOR_RESEARCH.md) in the report or Ask workspace to study any registry series. The original access comparison workflow is described below.

Open [Intelligence reports](http://127.0.0.1:5173/#reports). Select the continent, an AU region or a member, choose one or all three indicators and a period from 2015 through 2024. Generate a draft, inspect the source links and download the observations as CSV. Print / PDF uses the browser print dialog. Choose a response language to render the same stored observations again. The archive lists the latest 200 versions. Review and withdrawal require notes. To correct a draft, withdraw it with a reason and generate a replacement. There is no public publication action.

A single continental draft is created for each UTC month when a worker runs. Multiple workers share a unique edition key. It uses the historical 2019–2024 window, even if generated later. It never claims an updated observation just because a new month began. Missing months are not backfilled. The full immutable dataset selection, observation values, version and archive hashes are stored with each report. The displayed narrative is regenerated from those values. Editorial status and notes are stored separately within the record.

## Ask Agenda 2063 AI

Use [Ask Agenda 2063 AI](http://127.0.0.1:5173/#ask). Select English, French, Portuguese, Swahili or Arabic. Try “Electricity in Nigeria in 2024” followed by “And Ghana?” or “What are the seven aspirations?” The language selector applies to new answers. The interface controls are English. The offline interpreter supports a limited statistical vocabulary, places, time windows, comparisons and short framework explanations. It is not an unrestricted knowledge service. A missing value differs from a zero and from an unsupported question. Check the displayed scope and sources.

The latest 150 question/answer pairs are stored across conversations in local SQLite. Search by prompt or answer, export a text transcript, rate replies or delete a conversation. This is a single-operator sandbox with no account separation. Do not enter confidential information. No synthetic project claims, private notes or mission prompts enter the statistical evidence set.

## Evidence and AI

The [atlas methodology](GEOGRAPHIC_INTELLIGENCE.md) defines the World Bank source series, coverage and paired comparisons. Only the historical snapshot and local framework summaries are used. Default summaries are calculated from this data. For country series spanning at least three years, the local one-nearest-neighbour algorithm compares complete annual vectors using root mean square differences in percentage points. Ties and incomplete series are skipped. Similar levels imply no causal link. The universal coverage scenario is illustrative.

Optional local model mode remains disabled until an authorized offline model is configured through the existing ARD_LOCAL_MODEL server setting. A user must also select AI summary. The model chooses up to three observation IDs for an extractive summary. Numeric facts and attribution always come from the server. The prompt contains structured statistical candidates only. The server rejects unexpected fields, duplicates and unknown IDs. Invalid output or timeout produces a labeled fallback. A transaction reserves each model attempt against the existing shared ten-call UTC daily limit. No paid provider or arbitrary network destination is exposed. Only the model contract has been tested with doubles.

## Read aloud

Activate Read aloud on a report or answer, or Read chat for a conversation. Playback includes section text, skips citation URLs and breaks long text into chunks. Use pause, resume, previous, next, stop, local voice and speed controls. Active text is highlighted. Speech preferences are stored in the browser. There is no autoplay. Only matching voices marked local by the browser are eligible. Missing voices leave readable text available. See the [browser voice property](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService). No microphone, server audio, MP3 export or remote voice fallback is active.

## Verification and remaining scope

The test suite covers five-language retrieval, Arabic comparison, follow-ups, missing values, immutable numerical snapshots, editorial decisions, scheduling, local budget contention, invented citations, speech controls and no-local-voice handling. Native Edge voice enumeration and a print-to-PDF smoke test run alongside simulated speech tests. Voice quality, real generative inference, production auth and hosting remain unverified. Additional publishing schedules, subscriptions, notification delivery, open-ended translation, slide export and public sharing are pending.
