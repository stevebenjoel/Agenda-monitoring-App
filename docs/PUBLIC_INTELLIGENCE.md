# Phase 31 · Public continental intelligence

## Visiting the portal

Open `/intelligence` without signing in. The portal displays released headline links, a map of all 55 African Union member states, institutional rankings and research bulletins above the historical statistics. Choose a reporting period and Agenda 2063 goal, then use the country list, keyboard or map to focus the news, headline figures, rankings and bulletins. The continental map keeps the same period when changing country. A country without a score remains gray. The headline list follows the selected country independently of reporting period and goal.

Select **Open country profile** for a dedicated page such as `/countries/GHA`. Each profile shows region, OAU or AU accession date, coverage, goal scores, external reporting and indexed implementers with public evidence. The existing atlas provides historical context below. Historical values and private research drafts never fill gaps in the released data. The existing research library remains at `/library`.

The web view refreshes 60 seconds after the last read while visible, and on returning to the foreground. The refresh switch and manual button are independent. The displayed time is the successful gateway read time. Headlines and bulletins are ordered by their release time. The default research period follows the latest released bulletin in scope. Annual, quarterly and monthly evidence is kept separate. A failed refresh hides the release view until recovery. Offline preview retains historical statistics.

## Publishing news

1. Enable [news collection](NEWS_COLLECTION.md) and approve feed collection rights. Only a reviewer can release material.
2. Open **Research Director → News & sources → News inbox**. Inspect the original publisher, scope and article link. Under **Public portal**, confirm redistribution rights for the headline and link and choose **Publish headline**. Review the complete destination URL for private parameters. Collection rights alone never publish a story.
3. The public JSON endpoint `/api/dispatches` and RSS 2.0 channel `/api/headlines.xml` expose headline metadata and the external link. The RSS publication date is the release date. No article summaries, translations, analysis, source credentials or review notes are syndicated. Feed country codes indicate editorial scope. Headlines are external reporting and do not score.
4. Changes to the story fingerprint, source rights or publisher identity invalidate the release. Suspending a source hides its material on refresh. Reinstating unchanged data can restore it. Use explicit withdrawal to revoke the decision.

## Automated research bulletins

1. Complete [indicator verification](DEVELOPMENT_PROGRESS.md). In **Project histories → Investigate evidence**, a reviewer other than the benchmark approver must check the measurement, period, attribution, target, baseline and public reference URL. Confirm public disclosure rights and choose **Approve research bulletin**.
2. The existing hosted worker processes a queued decision per tick. It checks the current benchmark, evidence and institution and generates a short factual bulletin using a deterministic template. It does not publish AI drafts or forecasts. No new paid calls or storage buckets are involved. Pausing the director pauses generation.
3. Each public read rechecks the release against current evidence and the generated edition. A revised benchmark, missing source, changed attribution or altered bulletin can remove it from the portal and rankings. A changed decision needs fresh approval. Readers who already saved a feed or publication may retain their copies.
4. Reviewers can withdraw an approval in its original view or in **News & sources → Manage public releases**, even if the supporting record has become hidden. The management list includes queued and previously approved items. A saved approval is distinct from current public visibility. Release actions are versioned and audited. Withdrawing a queued item prevents its publication.

## Ranking methodology

The public view uses the [Phase 29 project weighting](CONTINENTAL_INTELLIGENCE.md) on the released subset. Each project contributes the mean of its eligible indicator scores. Each institution receives the mean across its attributed projects for the selected period and goal. Registry identities stay distinct. One project can qualify an institution. Unattributed evidence contributes to portfolio coverage without naming an institution. Ranks descend with shared ties and show counts. Comparisons describe attainment against project-specific targets. They cannot establish causal impact or national development levels. Staff and public totals may differ.

## Coolify activation

Keep a tested backup and matching release. Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) to run `pnpm schema:plan`, `pnpm schema:apply` and `pnpm schema:check` in the migration environment. Schema v17 adds the private `publicSelections` table. Keep direct database access private. Deploy matching web, worker and backup builds. No new environment variables are needed. RSS uses the configured application origin. Start with one worker and validate public links, role separation, withdrawal and backup recovery on staging.

The portal currently supports up to 300 headline approvals and 300 public or queued bulletin approvals. Withdraw old approvals to free capacity. Anonymous requests share in-flight reads and receive no-store responses. Load-test realistic traffic and Appwrite volumes before rollout. Run `pnpm qa` for offline fixtures covering the release workflow, HTTP endpoints, screen sizes and accessibility.
