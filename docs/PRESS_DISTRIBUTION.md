# Press room and distribution · Phase 36

## Public press room

Open `/press` or choose the Press room link in the footer. The five editions use English, French, Portuguese, Swahili and Arabic. Report and award pages link to the corresponding release. Each release includes a source link, plain-text download and social copy. The share button appears where the browser supports native sharing.

The gateway generates releases from independently published statistical editions and current certified awards. Report text uses the released values, coverage and comparison years. The same figures appear across languages. Names, award categories and area labels retain their source spelling. The original report files remain in their published language. No AI provider, new translation subscription or model budget is required.

- `/press/{lang}/{id}` is the shareable article. The ID is an edition ID or an award citation.
- `/api/press/{lang}` and `/api/press/{lang}/{id}` provide public JSON.
- `/api/press/{lang}.xml` provides RSS with the full localized release.

Drafts, unapproved findings, personal submissions and private briefings are excluded. Replacing or withdrawing a report removes its release. Revoking an award or invalidating its supporting evidence removes its announcement. Open pages refresh every minute when visible. External copies already accepted by a destination must be corrected or removed through that destination.

## Coolify rollout

Back up the database and retain a matching release. Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) to run `pnpm schema:plan`, `pnpm schema:apply` and `pnpm schema:check` in the migration environment. Schema v20 adds the private `pressDeliveries` table. Deploy matching gateway, worker and backup builds. The gateway handles outbound distribution because it can validate the awards signing key.

All six settings below are optional and belong only in the web service. Keep them blank for the public press room and RSS alone. Never expose them through Vite. Confirm the correct HTTPS `SITE_ORIGIN` and use only trusted destination hosts. Configure each selected channel as a URL and secret pair.

| Variable | Value when enabled |
| --- | --- |
| `PRESS_AUTO_PUBLISH` | Set to `true` only after approving public posting to the configured accounts. |
| `PRESS_LANGUAGES` | Comma-separated subset of `en,fr,pt,sw,ar`. Each language generates a separate post per channel. Start with one. |
| `PRESS_MASTODON_URL` | HTTPS origin of the authorized Mastodon instance, without an API path. |
| `PRESS_MASTODON_SECRET` | Dedicated user token, at least 32 characters, with [status publishing access](https://docs.joinmastodon.org/methods/statuses/#create). Posts use public visibility. |
| `PRESS_MEDIA_URL` | HTTPS POST endpoint of the approved newsroom or distribution relay. Paths are allowed. Query strings, credentials, redirects and custom ports are excluded. |
| `PRESS_MEDIA_SECRET` | Unique random signing secret, at least 32 characters, shared only with that relay. |

Direct social publishing targets Mastodon. Use the media relay to distribute to additional platforms, partner newsrooms or mailing lists with their own credentials, permissions and consent controls. The application does not maintain a journalist address list.

## Receiver contract

The media endpoint receives JSON containing event `press.published`, a stable delivery ID and a localized release with ID, date, language, kind, title, body, source, share URL and suggested social post. Treat text as untrusted. Never render it as raw HTML.

1. Read the original request bytes and the Unix seconds in `X-Agenda-Timestamp`. Reject stale timestamps, for example outside five minutes.
2. Compute HMAC-SHA256 over the timestamp, a literal period and the exact body bytes, using the shared secret as UTF-8. Compare `sha256=` followed by the lowercase hex digest to `X-Agenda-Signature` using constant-time comparison.
3. Deduplicate by the signed delivery ID, also sent as `Idempotency-Key`. Return a 2xx status only after durable acceptance. Never log tokens or signing material.

## Operations

Only new publication events enqueue external deliveries. Enabling the settings does not broadcast the archive. The gateway checks the queue every 15 seconds. The Research Director pause control suspends dispatch. Before each request the gateway checks the published source, configured language and destination. Unsent jobs expire after 24 hours. Disabling publishing stops the dispatcher. Check pending jobs before re-enabling it.

Administrators can review the latest 50 deliveries in Publications and cancel queued or retrying jobs. Accepted confirms an HTTP acknowledgment. Verify actual placement with the recipient. A 429 response allows two retries with the same ID. Unexpected interruptions, timeouts and server errors are marked unconfirmed to avoid duplicate posts. Check the destination before any manual resend.

Rehearse against a staging instance and a receiver that does not forward externally. Verify multilingual formatting, URL resolution, signature validation, queue cancellation, withdrawal, throttling and duplicate handling. Local QA simulates the destinations.
