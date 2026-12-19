# Phase 24 · Global source registry and news collection

This guide describes collection alone. Apply the current v21 schema and see [Phase 25](NEWS_ANALYSIS.md) to enable optional translation and analysis separately.

See [Phase 45](PHASE45.md) for the private AU55 worker and its built-in feeds. The steps below cover manual configuration.

## Activate on Coolify

1. Back up the existing project and retain its matching application version for recovery. The archive reader checks the exact manifest. In a separate migration process with the schema key, run `pnpm schema:plan`, `pnpm schema:apply` and `pnpm schema:check`. Schema v12 adds two private tables to v11. Use the same release for web, worker and subsequent backups. Test a fresh backup after migration.
2. Configure the [gateway and private worker](APPWRITE_RUNTIME.md) separately. No new API key scopes are required. Start with one worker and no public route. Keep the worker's existing command `node backend/worker.mjs`. Register sources from **Administration → Research Director → News & sources**.
3. Set these two runtime variables on the worker only. Replace the example names with approved exact hostnames. No wildcard, scheme, port or path. Block private network destinations for feed requests at the network boundary as well. Keep Appwrite connectivity available.

```dotenv
ARD_NEWS_ENABLED=true
ARD_NEWS_HOSTS=feeds.example.org,news.example.org
```

4. Restart the worker. Check the Operations heartbeat for News. Test a single permitted feed first. Refresh the registry and inbox, compare published dates and links against the original, then try a test suspension. Set `ARD_NEWS_ENABLED=false` and restart to disable collection. The Research Director pause also stops new checks. An in-flight request may finish.
5. The web release and schema can be staged with collection disabled. No provider subscriptions, AI settings, public domain or Appwrite keys are supplied by this feature. The deployed gateway still needs its normal HTTPS site origin.

## Register and discover

- Administrators register an HTTPS website or RSS/Atom feed for Global or a member country. A single submission enters Pending. Record the language, publisher permissions and terms reference when approving. Check robots rules, permitted excerpts, retention, syndication and the publisher's polling limits. Never enter secrets, private URLs or subscriber tokens.
- For a provider supporting a consistent endpoint choose **All 55 AU members**. Use a URL such as `https://feeds.example.org/africa/{code}.xml` or `https://news.example.org/search?q={country}`. These are illustrative patterns. The member directory supplies uppercase three-letter codes, including ESH, or encoded English names. Confirm that the provider recognises them. Explicit batch approval schedules new entries only. Existing pending, suspended and rejected entries retain their status.
- Website checks look for advertised RSS/Atom alternate links in the page head. Feed checks propose publisher sites, RSS source URLs and Atom source links. Suggestions inherit the search scope for review. Inspect the URL, publisher identity and relevance before approval. A new hostname also needs worker approval. There is no automatic trust escalation.
- Staff with research, review, management or audit access can filter by country and inspect private records. Only administrators can approve, reject or suspend collection. Reapprove a suspended source to resume it. Rejection is final for the same scope and URL. Previously collected items remain visible with the current source status.
- The 24-hour count covers distinct country scopes with active, successfully checked feeds, including unchanged or empty feeds. It excludes failed checks, website scans and global sources. It measures technical reach, not reporting quality, article volume or confirmed developments. A warning marks partial counts above 2,000 active registrations.

## Operating limits

One due source per worker about every 30 seconds at most. Feeds become due hourly and websites daily. Capacity and other worker jobs affect actual intervals. A two-minute lease protects each check. Failed checks retry after 15 minutes, doubling up to one day. Only direct HTTPS responses are accepted. Use final URLs because redirects are rejected. The collector checks DNS answers, pins a public address, requests identity encoding and enforces a 12-second timeout and 1 MiB response limit.

The reader expects UTF-8 XML or HTML and checks the first 200,000 characters of HTML. It considers up to 40 distinct linked headlines and five candidate sources per response. High-volume feeds can have gaps. Conditional requests use ETag and Last-Modified where provided. A story keeps a title, up to 600 characters of plain text, links, dates and a SHA-256 digest of normalised fields. The first feed to report a URL within a country owns that record. Its corrections update the record. Tracking parameters and fragments are stripped. Different URLs for syndicated copies can remain separate. No full article crawl, automatic translation, scoring, public release or AI invocation occurs.

The Appwrite project starts with an empty registry. Live coverage depends on approved sources, connectivity and worker settings. Use `node --test tests/news.test.mjs` for synthetic 55-member coverage and `pnpm test:deployment` for the browser fixture.
