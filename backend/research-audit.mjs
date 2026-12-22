import { publicRecords } from "./public.mjs";
import { rows, fullId, storyDigest } from "./news-projects.mjs";
import { permits, analysisSettings } from "./news-analysis.mjs";
import { newsSettings } from "./feeds.mjs";
import { limits } from "./spending.mjs";
import { connect, repository } from "./sdk.mjs";
import { config } from "./config.mjs";
async function* pages(db, table) {
  let after;
  for (;;) {
    const page = await db.list(table, {}, 100, "$createdAt", after);
    yield page;
    if (page.length < 100) return;
    if (after === page.at(-1).$id) throw Error("Unchanged audit cursor");
    after = page.at(-1).$id;
  }
}
function totals() {
  return {
    selected: 0,
    acquired: 0,
    analysed: 0,
    validated: 0,
    awaitingReview: 0,
    verified: 0,
    published: 0,
    unavailable: 0,
    failed: 0,
    unknownCharges: 0,
    states: {},
    periods: {},
    countries: {},
  };
}
const count = (obj, k) => (obj[k] = (obj[k] || 0) + 1);
export async function researchAudit(db, cfg) {
  const report = {
    Pilot: totals(),
    Backlog: totals(),
    eligibleUnscheduled: 0,
    unresolvedAggregators: 0,
  };
  const published = new Set(
    (await publicRecords(db)).flatMap((p) => p.evidence.map((e) => e.digest)),
  );
  const selected = new Set();
  for await (const page of pages(db, "fullResearch")) {
    const charges = await rows(
      db,
      "charges",
      page.map((j) => j.$id),
    );
    const leads = await rows(
      db,
      "leads",
      page.map((j) => j.lead).filter((id) => id !== "-"),
    );
    const stories = await rows(
      db,
      "newsStories",
      page.map((j) => j.story),
    );
    for (const j of page) {
      const b = report[j.batch],
        charge = charges.get(j.$id),
        lead = leads.get(j.lead);
      selected.add(j.$id);
      b.selected++;
      count(b.states, j.state);
      count(b.countries, stories.get(j.story)?.country || "unknown");
      if (j.acquired !== "-") b.acquired++;
      if (charge?.outputTokens > 0) b.analysed++;
      if (charge?.state === "Reserved" && j.state !== "Running")
        b.unknownCharges++;
      if (j.state === "Unavailable") b.unavailable++;
      if (["Rejected", "Blocked"].includes(j.state)) b.failed++;
      if (j.state === "Draft") {
        b.validated++;
        count(b.periods, JSON.parse(j.body).periodEvidence.status);
        if (lead?.state === "Verified") b.verified++;
        if (published.has(lead?.digest)) b.published++;
        else if (!lead || ["Pending", "Verified"].includes(lead.state))
          b.awaitingReview++;
      }
    }
  }
  for await (const page of pages(db, "newsStories")) {
    const sources = await rows(
      db,
      "newsSources",
      page.map((s) => s.source),
    );
    for (const s of page)
      if (
        permits(cfg, sources.get(s.source)) &&
        storyDigest(s) === s.digest &&
        !selected.has(fullId(s))
      ) {
        report.eligibleUnscheduled++;
        if (new URL(s.url).hostname === "news.google.com")
          report.unresolvedAggregators++;
      }
  }
  return report;
}
if (import.meta.main) {
  try {
    const c = config(process.env, false, true),
      news = newsSettings(process.env);
    if (news && process.env.TAVILY_API_KEY) news.tavily = true;
    const cfg = analysisSettings(process.env, limits(process.env), news);
    if (!cfg) throw Error();
    console.log(
      JSON.stringify(
        await researchAudit(repository(connect(c).db, c.databaseId), cfg),
        null,
        2,
      ),
    );
  } catch {
    console.error(
      "Audit incomplete. Check migration, news settings and worker read permissions.",
    );
    process.exitCode = 1;
  }
}
