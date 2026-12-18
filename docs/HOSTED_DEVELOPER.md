# Phase 19 · Developer portal and integrations

## Staging checklist

Keep runtime settings blank until the domain is ready. The [gateway runbook](APPWRITE_COOLIFY.md) describes backups and schema v11. The four new tables apiLicenses, apiCalls, partnerSettings and partnerImports are server-only. The web gateway needs Appwrite users.read to confirm the key owner's active, verified identity and original registration on each machine request. Do not share web secrets with workers, provisioning or Vite.

1. Verify the [test billing flow](HOSTED_BILLING.md) with a test subscriber. Review source rights, attribution requirements, retention periods and the proposed internal-v1 terms before offering data. The included terms are a configurable-in-code starting point for staging.
2. In /account/developer request a country directory or indicator licence. Each verified account has one licence tied to a specific paid membership. An administrator with MFA must review the account, scope and rights, then set a UTC daily limit of 1–10,000 in /admin/developer. Self-approval is blocked. Auditors have read-only access.
3. Create a key as the member, save it in private server secret storage and hide the one-time display. Only a hash and last six characters persist. Keys expire after 90 days. Rotation invalidates the previous key. A member can revoke a key and create another under the same approval. Administrators can withdraw the entire licence. A new subscription requires fresh approval.
4. Confirm that disabling the account, refunding the current payment or removing billing configuration blocks requests. Verify log redaction for Authorization, signatures, request bodies and key responses. Keep proxy caching disabled. Monitor HTTP errors at the gateway. The portal counts successful requests, showing the latest 30 and each UTC day's total. Establish retention and archival rules before scale-out. Preserve current-day rows for quota enforcement.
5. Check actual Appwrite permissions and transaction conflict handling under concurrent requests in isolated staging. Local tests simulate these services. No partner system, production subscription or domain is required for the test suite.

## Read API v1

Use HTTPS GET with an Authorization header containing Bearer followed by a space and the key. The member portal includes curl examples. Browser session cookies cannot authorize machine requests.

| Path | Scope and result |
| --- | --- |
| /api/v1/developer/data/countries | Either scope. Each row contains code, name and region from the 55-member atlas. |
| /api/v1/developer/data/indicators | Indicators scope. Returns the catalogue, a selected registry series or the original access digest. |

### Phase 41 registry access

Use the existing indicators licence. The catalogue and observation requests share the same quota, key checks and usage records. The developer portal builds a request for each available code. No additional environment variables are required.

| Query on `/api/v1/developer/data/indicators` | Response |
| --- | --- |
| `?catalog=1&limit=50` | Page through all 827 definitions including code, name, provider, goal, aspiration and contextual flag. Only pagination filters are allowed with the catalogue. |
| `?indicator=SP.POP.TOTL&country=NGA&year=2024` | Annual population observation for Nigeria. Omit country to page through all 55 AU members. |
| `?country=NGA&year=2024` | The original electricity, internet and drinking water percentages from the 2015–2024 archive. |

A selected series accepts years from 2000 through the current UTC year. The default is 2024. Use `value` and `unit` together. When the provider supplies no separate unit, consult the indicator label and source definition. Missing observations are null. Percentage series also expose `percent`. The response includes source URL, publisher, origin, update date where available and the SHA-256 revision of the observation set. The service reads the most recent successful worker dataset or the bundled snapshot. No internal evidence, partner imports or account details are included.

After a catalogue or series revision, an old cursor returns HTTP 422. Restart from the first page with the same filters. Use the record revision to compare the API response with an edition's frozen source hash. Previously approved publication downloads retain the edition's original observations.

The JSON envelope contains version, snapshot, terms, rows and next. Use limit from 1 to 50 (default 25). Pass next as after with unchanged filters until null. Keep the source links and follow upstream terms. Breaking changes require a new API version.

Each response includes X-Request-Id. Successful reads include X-RateLimit-Limit and X-RateLimit-Remaining for the daily quota. Matching If-None-Match returns 304 and still counts. Allow up to 60 attempts per key and 600 overall per gateway process per minute. Key changes do not reset daily use. Concurrent requests can contend for a quota slot. Retry HTTP 409 with jitter. HTTP 401 indicates missing, invalid or expired credentials, 403 access denial, 404 unknown dataset, 405 wrong method, 422 invalid filters, 429 minute or daily limit and 503 offline or unavailable service.

## Partner imports

These proposed adapters accept annual national totals only. Confirm the partner's mapping, sharing agreement, consent and legal review before enabling each feed. Configure a distinct random 32-byte secret as 64 lowercase hexadecimal characters in the web runtime, then enable the feed in /admin/developer. Remove approval before rotating the secret. Leaving any secret blank disables its feed.

| Feed ID | Web runtime variable | Metric |
| --- | --- | --- |
| peace | PARTNER_PEACE_SECRET | verifiedPeaceProjects |
| pacsm | PARTNER_PACSM_SECRET | smesSupported |
| contexim | PARTNER_CONTEXIM_SECRET | exportersSupported |
| youth | PARTNER_YOUTH_SECRET | youthTrained |
| education | PARTNER_EDUCATION_SECRET | learnersReached |
| conference | PARTNER_CONFERENCE_SECRET | eventsHeld |
| radio | PARTNER_RADIO_SECRET | approvedBroadcasts |

POST application/json to /api/v1/partners/{feedId}. Maximum size is 4096 bytes. A synthetic example for the peace adapter follows.

```json
{"eventId":"annual_001","metric":"verifiedPeaceProjects","country":"NGA","year":2025,"verified":true,"total":42}
```

Use an opaque eventId of 8–64 letters, digits, underscores or hyphens. Never include personal or incident information. The country must match an atlas code, year must be 2013 through the current UTC year and total must be an integer from 0 through 1 billion. No extra fields are accepted.

Send X-Agenda-Timestamp as Unix seconds within five minutes. X-Agenda-Signature is lowercase hexadecimal HMAC-SHA256 using the decoded secret bytes over the UTF-8 prefix `feedId.timestamp.` followed by the exact body bytes. Retries reuse identical body bytes and event ID with a fresh timestamp and signature. An identical replay returns duplicate true. Changed content under the same event ID returns 409. Limits are 30 attempts per minute per feed per process and 100 unique imports per UTC day per feed.

Signed aggregates retain origin, event ID, receipt time and a body digest. The verified flag is the partner's assertion. The private review list shows 30 recent imports. There is no automated publication, award nomination, scoring, or outbound delivery to third parties.

## Local verification

Run `pnpm test`, `pnpm build`, `pnpm test:deployment` and `pnpm test:browser`. See tests/developer.test.mjs for signing, conditional requests, lifecycle, revocation and quota fixtures.
