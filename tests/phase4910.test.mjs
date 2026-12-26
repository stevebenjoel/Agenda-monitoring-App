import { test } from "node:test";
import assert from "node:assert/strict";
import { sample } from "./publisher-fixture.mjs";
import { start } from "./supervision-fixture.mjs";
import { supervision } from "../backend/supervision.mjs";
import { openLeads } from "../backend/rights-review.mjs";
import { resolveArticle, scope } from "../backend/preflight-news.mjs";
import { decide, purposes } from "../backend/article-rights.mjs";
import { parseFeed } from "../backend/feeds.mjs";
import { analysisId, fullId, storyDigest } from "../backend/news-projects.mjs";
import { key, controls } from "../backend/spending.mjs";
import { newsView } from "../backend/news.mjs";
import { publisherGuidance } from "../backend/publisher-guidance.mjs";
import { exclusions } from "../backend/preview-filter.mjs";
const host = "press.example",
  url = "https://press.example/power",
  cc = "https://creativecommons.org/licenses/by/3.0/";
const credit =
  '<meta name="author" content="Reporter"><meta property="og:title" content="Energy project">';
const check = (body, uses = purposes) =>
  decide(
    credit + body,
    { basis: "CC BY 3.0", purposes: uses.join(",") },
    { authority: url },
  );
const declaration = (value) =>
  '<script type="application/ld+json">' +
  JSON.stringify({
    "@type": "https://schema.org/NewsArticle",
    license: value,
  }) +
  "</script>";
const article =
  '<article itemscope itemtype="https://schema.org/NewsArticle"><a itemprop="license" href="' +
  cc +
  '">Licence</a></article>';
test("article declarations accept exact CC deeds, structured objects and scoped microdata", () => {
  for (const b of [
    declaration({ "@id": cc + "deed.fr" }),
    declaration([{ url: cc }]),
    article,
  ]) {
    assert.equal(check(b).credit.license, cc);
    assert.equal(check(b, purposes.slice(0, 3)).reason, "Purpose restricted");
  }
  assert.equal(
    check('<footer><a rel="license" href="' + cc + '">CC</a></footer>').reason,
    "Site licence only",
  );
  assert.equal(
    check(declaration(cc.replace("3.0", "4.0"))).reason,
    "Licence mismatch",
  );
});
test("site badges, mixed licences, restricted works, bad hosts and missing credit fail closed", () => {
  for (const b of [
    article + article,
    article.replace("<a", "<footer><a"),
    article.replace("<a ", "<footer><a "),
    article + " Third-party content",
    declaration({ "@id": cc, url: url }),
    declaration(cc + "deed.en?x"),
    declaration(cc.replace(".org", ".org.example")),
    declaration([cc, cc + "other"]),
    declaration(cc.replace("by", "by-nc")),
    declaration(cc) + " All rights reserved",
  ]) {
    assert.notEqual(check(b).reason, "Eligible", b);
  }
  assert.equal(
    decide(
      article,
      { basis: "CC BY 3.0", purposes: purposes.join(",") },
      { authority: url },
    ).reason,
    "Attribution incomplete",
  );
});
const title = "Growing up displaced in Cameroon after ten years of conflict";
const direct = { country: "GLOBAL", title, url, published: "2026-11-21" };
const indirect = {
  country: "CMR",
  title: title + " – Global Voices",
  url: "https://news.google.com/articles/example",
  publisherUrl: "https://press.example/",
  published: "2026-11-21",
};
const cfg = {
  hosts: new Set(["news.google.com", host]),
  articleHosts: new Set([host]),
  related: [direct],
  read: () => assert.fail("unexpected network"),
};
test("a dated global original resolves a country feed alias without changing geography", async () => {
  assert.equal(await resolveArticle(indirect, cfg, host), url);
  assert.equal(indirect.country, "CMR");
  for (const patch of [
    { published: "2026-11-15" },
    { country: "NGA" },
    { title: title + " corrected" },
  ]) {
    assert.equal(
      await resolveArticle(
        indirect,
        {
          ...cfg,
          related: [{ ...direct, ...patch }],
          read: async () => ({ body: "" }),
        },
        host,
      ),
      null,
    );
  }
  assert.equal(
    await resolveArticle(
      indirect,
      { ...cfg, related: [direct, { ...direct, url: url + "2" }] },
      host,
    ),
    null,
  );
  for (const query of [
    "?url=" + url + "&url=" + url + "2",
    "?q=https://other.example/post",
    "?url=http://press.example/item",
  ]) {
    assert.equal(
      await resolveArticle(
        { ...indirect, url: indirect.url + query },
        cfg,
        host,
      ),
      null,
    );
  }
});
async function hold(f, s, full = false) {
  const id = full ? fullId(s) : analysisId(s);
  await f.db.add("charges", id, {
    actor: "news-desk",
    day: "2026-12-01",
    provider: "old",
    state: "Reserved",
    ceiling: 100,
    cost: 0,
    inputTokens: 0,
    outputTokens: 0,
  });
  return id;
}
async function run(f, n = 14) {
  await start(f, f.cfg, 5);
  for (let i = 0; i < n; i++) await f.tick();
  return supervision(f.db, { scope: scope(f.cfg) }, f.clock());
}
test("historic excerpt and full holds leave five slots for other originals, without replay or clearing", async () => {
  const f = await sample(),
    [a, b] = await f.db.list("newsStories");
  const ids = [await hold(f, a), await hold(f, b, true)];
  const result = await run(f);
  assert.equal(result.Preview.used, 5);
  assert.equal(result.skipped["Charge held"], 2);
  assert.equal(result.Preview.state, "Complete");
  assert.equal(f.reads(), 5);
  assert.equal(await f.db.count("charges"), 2);
  for (const id of ids)
    assert.equal((await f.db.get("charges", id)).state, "Reserved");
  assert.equal((await controls(f.db)).paid, false);
});
test("all held candidates exhaust safely with no slots, cache, or requests", async () => {
  const f = await sample();
  for (const s of await f.db.list("newsStories")) await hold(f, s);
  const v = await run(f);
  assert.equal(v.Preview.state, "Exhausted");
  assert.equal(v.Preview.used, 0);
  assert.equal(v.skipped["Charge held"], 9);
  assert.equal(f.reads(), 0);
  assert.equal(await f.db.count("researchCache"), 0);
});
async function aliasLab() {
  const f = await sample();
  const [s, ...others] = await f.db.list("newsStories");
  for (const o of others) await f.db.remove("newsStories", o.$id);
  const data = {
    ...direct,
    source: s.source,
    summary: "-",
    publisherUrl: "https://press.example/",
    seen: s.seen,
  };
  data.digest = storyDigest(data);
  await f.db.patch("newsStories", s.$id, data);
  const copy = { ...data, ...indirect };
  copy.digest = storyDigest(copy);
  await f.db.add("newsStories", key("copy"), copy);
  f.cfg.hosts = new Set([host, "news.google.com"]);
  return { ...f, original: { ...data, $id: s.$id } };
}
test("duplicate direct and country aliases share one attempt across worker restarts", async () => {
  const f = await aliasLab();
  await start(f, f.cfg, 5);
  await f.tick();
  const restart = { ...f.cfg, page: undefined, session: undefined };
  for (let i = 0; i < 5; i++) await f.tick(restart);
  const v = await supervision(f.db, { scope: scope(f.cfg) }, f.clock());
  assert.equal(v.Preview.used, 1);
  assert.equal(v.skipped.Duplicate, 1);
  assert.equal(f.reads(), 1);
  assert.equal(await f.db.count("previewSamples"), 1);
});
test("country alias cannot bypass a direct article's hold", async () => {
  const f = await aliasLab();
  await hold(f, f.original);
  const v = await run(f);
  assert.equal(v.skipped["Charge held"], 2);
  assert.equal(v.Preview.used, 0);
  assert.equal(f.reads(), 0);
});
test("channel signals supplement item discovery without granting access", () => {
  const feed =
    '<feed><link rel="license" href="' +
    cc +
    'deed.en"/><entry><title>News</title><link href="' +
    url +
    '"/></entry></feed>';
  assert.equal(
    parseFeed(feed, url, "Feed").hints.get(url).license,
    "CC BY 3.0",
  );
  const item = feed.replace(
    "</entry>",
    '<link rel="license" href="' + cc.replace("by", "by-nc") + '"/></entry>',
  );
  assert.equal(
    parseFeed(item, url, "Feed").hints.get(url).license,
    "Restricted",
  );
});
test("page-only signals expose excluded publishers, with actions and no credits or cache", async () => {
  const f = await sample(
    () => '<footer><a rel="license" href="' + cc + '">CC</a></footer>',
  );
  for (const row of await f.db.list("feedLicences"))
    await f.db.remove("feedLicences", row.$id);
  await run(f);
  const view = await newsView(
    f.db,
    f.staff,
    new URLSearchParams("view=full"),
    f.clock(),
  );
  assert.equal(view.pilot.open[0].issues, 5);
  assert.deepEqual(view.pilot.open[0].origins, ["Page"]);
  assert.equal(view.pilot.open[0].count, 0);
  assert.match(view.pilot.guidance["Site licence only"], /article-specific/);
  assert.equal(await f.db.count("researchCache"), 0);
  assert.equal(await f.db.count("articleCredits"), 0);
  const [source] = await f.db.list("newsSources");
  await f.db.patch("newsSources", source.$id, { state: "Suspended" });
  assert.deepEqual(await openLeads(f.db, [], f.clock()), []);
});
test("every preallocation exclusion has actionable guidance", () => {
  const advice = publisherGuidance(
    { skipped: Object.fromEntries(exclusions.map((k) => [k, 1])) },
    {},
    [],
  );
  for (const k of exclusions)
    assert.doesNotMatch(advice[k], /Review the source and current/);
});

test("late channel declarations cannot conceal a conflicting licence", () => {
  const feed =
    '<feed><entry><title>Update</title><link href="' +
    url +
    '"/></entry><link rel="license" href="' +
    cc +
    '"/></feed>';
  assert.equal(
    parseFeed(feed, url, "Feed").hints.get(url).license,
    "CC BY 3.0",
  );
  const bad = feed.replace(
    "</feed>",
    '<link rel="license" href="' + cc.replace("by", "by-nc") + '"/></feed>',
  );
  assert.equal(parseFeed(bad, url, "Feed").hints, undefined);
});
test("a held publisher original on the next scan page blocks its aggregator alias", async () => {
  const f = await aliasLab();
  await hold(f, f.original);
  // Simulate unrelated leads between the two records in newest-first order.
  const list = f.db.list.bind(f.db),
    [alias, original] = await list("newsStories");
  f.db.list = async (table, filter, limit, order, after) => {
    if (table === "newsStories" && limit === 500)
      return after
        ? [original]
        : [
            alias,
            ...Array.from({ length: 499 }, (_, i) => ({
              ...alias,
              $id: key("other", i),
              url: "https://other.example/" + i,
              publisherUrl: "https://other.example/",
            })),
          ];
    return list(table, filter, limit, order, after);
  };
  const v = await run(f);
  assert.equal(v.skipped["Charge held"], 2);
  assert.equal(v.Preview.used, 0);
  assert.equal(f.reads(), 0);
});
