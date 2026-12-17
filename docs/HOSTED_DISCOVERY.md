# Hosted discovery and research reports · Phase 11

## Before connecting services

No network settings are needed for development. Use `pnpm test`, `pnpm build` and `pnpm test:deployment`. The deployment test uses a fictional JSON catalogue and an in-memory repository. The [worker runbook](HOSTED_RESEARCH.md) describes the runtime, keys, scheduling, monitoring and billing controls.

Apply and verify schema v10 in isolated staging before deploying the new gateway and worker together. It adds private leads and briefs tables. Existing missions without an edition retain their original checkpoints. Run a new mission to generate a report. The reports table remains reserved for file-backed publications.

## Catalogue adapter

An operator must supply an approved HTTPS catalogue or an adapter that implements this contract. No general web crawler is enabled. Authorize the publisher, check redistribution rights, restrict worker egress to approved hosts and exclude private networks at the deployment boundary. Leave ARD_DISCOVERY_ENABLED and ARD_CATALOGUE_ORIGIN blank until approved. Then supply the bare HTTPS origin without a trailing slash and set ARD_DISCOVERY_ENABLED to true on the worker only.

1. Choose a country, a supported WDI indicator and an observation year. Enable document discovery for that mission. Scheduled repetitions carry the same setting. Statistical live checks have their own switch.
2. The worker requests `/agenda/v1/{country}/{indicator}/{year}.json` from the configured origin. Return a JSON array with up to 100 objects containing an opaque id and sha256, the lowercase hexadecimal SHA-256 of the exact UTF-8 record bytes. The index limit is 32 KiB. Put current editions first.
3. Each new id resolves only to `/agenda/v1/records/{id}.json` on the same origin. Return application/json, at most 3,000 bytes, with the exact fields below. Identifiers use one to 48 ASCII letters, digits, hyphens or underscores. Keep registry and project identifiers stable across editions. Give syndicated material the same lineage. Each record URL should identify an immutable edition.
4. A run reads at most three unseen documents. Duplicate hashes are skipped even after rejection or revocation. Corrected records require a new digest. A failed index request follows worker retry rules. Individual invalid documents count against the retrieval limit and appear in the mission summary. Remove consistently broken entries from the catalogue to avoid blocking subsequent documents.

### Fictional record for testing

```json
{
  "country": "NGA",
  "metric": "EG.ELC.ACCS.ZS",
  "year": 2024,
  "publisher": "Example registry",
  "published": "2025-02-04",
  "lineage": "alpha",
  "registry": "NGA-102",
  "institution": "Sample Energy Cooperative",
  "category": "Cooperative",
  "projectId": "grid",
  "project": "Village grid pilot",
  "role": "Implements",
  "stage": "Planned",
  "locator": "Register entry A"
}
```

Supported roles are Implements, Funds and Oversees. Stages are Announced, Planned, Funded, Implementation, Completed and Suspended. The publication date must be valid and no later than retrieval. See [validation rules](../backend/discovery.mjs) and [the simulated catalogue](../tests/catalogue-fixture.mjs).

## Review and withdrawal

Open Administration → Research Director → Evidence. A reviewer other than the requesting user checks publisher authenticity, registry identity, the document locator, project role, stage, date and underlying provenance. The hash confirms that the document matches the index. Both can originate from the same publisher. Record the checks in the decision note. Reject unsupported claims. Identity collisions require resolution before approval.

Approval writes an institution, project, source, evidence record and relationship in one transaction, reusing matching identities. Institutions groups project accounts by registry, country, project, period and indicator. Different roles or stages flag conflicting accounts. Distinct publishers and lineages are a signal for review. They do not prove independent corroboration. Revoke a document under Institutions to withdraw its support while retaining historical records. Consumers must join relationships to active evidence and allowed sources.

## Reports

Reports contains internal drafts for the latest 50 accessible missions. A mission uses up to 50 verified documents for its country, year and indicator. Larger scopes require curation. Each edition displays up to six projects and three accounts per project. Review the full evidence before resolving conflicts. The dashboard limits evidence and institution views to 50 recent records each and closed decisions to 20. The library withholds scoped reports if the combined evidence lookup exceeds 500 rows.

The existing single-call reservation covers drafting. AI receives structured statistical inputs, counts of projects and conflicts, and generated questions. It receives no raw document text, institution names or private objective. The model returns refs, priority, followup and a report object containing title and overview. Output is constrained to English editorial guidance. The worker binds the draft to locally calculated findings and verified project citations. Missing or invalid model output yields a clearly labelled rules-based edition. Human review remains necessary for interpretation.

New verified evidence, withdrawal, integrity failure or a changed cited registry reading can invalidate an edition. Use **Run again with current evidence** to queue a fresh, unmetered run without external retrieval. Select a new mission for another paid draft. Record internal review in Missions with a separate account. No public release, institutional scoring or automatic impact attribution occurs.

Before production, test a real approved catalogue in staging, Appwrite transaction conflicts and role changes, provider response formats and billing, evidence withdrawal, backups and rollback. To stop retrieval, disable discovery on all workers and restart them. Preserve stored evidence and report history.
