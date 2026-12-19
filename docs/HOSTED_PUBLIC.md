# Hosted public intelligence · Phase 14

The web service serves /institutions, /projects, /intelligence and /ask. No new credentials are required. Keep runtime settings empty until staging is authorized. The production directory displays an outage message when disconnected. Only the isolated development sandbox includes examples. An Appwrite catalogue starts empty.

## Publish a project

1. Use the [discovery workflow](HOSTED_DISCOVERY.md) to collect evidence and have a reviewer verify it. Verification alone keeps the record internal.
2. In Research Director → Institutions, a reviewer other than the mission owner and verifier checks the original document, source URL, publication rights, attribution, project identifiers, dates and privacy. Confirm **Publish evidence to directory** only for material safe to share publicly. A fingerprint checks integrity, never truth.
3. Check the profile signed out. The gateway joins releases to current verified evidence and allowed sources. It shows project details, citations, dates and hashes. Descriptions submitted by representatives have a separate review. Private submissions, internal notes and reviewer identities stay out of this feed.
4. Use **Withdraw from public directory** to reverse a release. Revoking evidence also withdraws it. Reload to verify removal. Previously saved copies cannot be recalled. Conflicting roles or stages in the latest year are flagged. Review capacity before reaching 500 public evidence releases.

## Explore and ask

The national atlas and [Ask](INDICATOR_RESEARCH.md) use the full indicator registry. The access comparison archive uses the bundled World Bank WDI snapshot for 2015–2024. Compare electricity access, internet use and basic drinking water across Africa, regions and 55 member countries. Check the reporting denominator. Medians describe reporting countries. Missing data remain missing. National trends cannot establish institutional impact.

Ask supports English, French, Portuguese, Swahili and Arabic. Try “Electricity in Nigeria and Ghana 2019 to 2024”, “Goal 10”, “Aspiration 2” or an exact published project name. Short translated framework labels aid navigation. Consult the linked AU source for authoritative wording. Speech depends on available local voices. The surrounding site is in English.

The browser keeps the last six turns in memory. Changing the answer language rerenders the result locally. Reset clears the visible session. Questions use a constrained interpreter and can be misunderstood. Check the matched geography, indicator and dates. This is not a general web search.

A verified member can opt into one model request when the [worker](HOSTED_RESEARCH.md) is active and paid processing enabled. The gateway saves the validated scope with the account. The provider sees aggregate statistics and selects up to three existing highlights. Raw questions, internal records and account details are excluded. The worker uses shared spending reservations. Uncertain usage requires reconciliation. Invalid selections, timeouts or unavailable budgets leave the calculated answer available. Reset does not cancel a queued charge or erase server audit records.

## Release checks

- Run `pnpm test`, `pnpm build`, `pnpm test:deployment` and `pnpm test:browser`. These exercise offline and simulated services.
- Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) for backups and migration. Apply and verify schema v11 in isolated staging before upgrading the gateway and worker together. The new private tables are releases and questions.
- Before launch verify real Appwrite permissions, reviewer separation, public withdrawal, mobile Arabic rendering, source links, worker heartbeat, spending limits and retention settings in staging. Keep paid processing off until explicitly approved.
- For rollback pause processing, disable paid calls, restrict public traffic and restore the previous gateway and worker together. Preserve release, question and billing records for review. Earlier versions can display demonstration profiles.
