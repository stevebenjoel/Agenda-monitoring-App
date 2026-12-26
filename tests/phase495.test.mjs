import { start } from "./supervision-fixture.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { newsTick, newsView } from "../backend/news.mjs";
import { parseFeed } from "../backend/feeds.mjs";
import { purposes, decide } from "../backend/article-rights.mjs";
import {
  inspectStory,
  readiness,
  scope,
  resolveArticle,
  allowed,
} from "../backend/preflight-news.mjs";
import { analysis } from "./news-analysis-fixture.mjs";
import { fullId, analysisId } from "../backend/news-projects.mjs";
import { institution } from "../backend/institutions-index.mjs";
import { selectStories, researchTick } from "../backend/full-research.mjs";
import { plan, discover } from "../backend/pilot-review.mjs";
import { controls, windows } from "../backend/spending.mjs";
const host = "press.example",
  url = "https://press.example/report",
  cc = "https://creativecommons.org/licenses/by/3.0/";
const grant = {
  action: "newsPermission",
  coverage: "Article",
  attribution: "Credit author and publisher",
  exceptions: "Exclude third party material",
  host,
  state: "Approved",
  authority: "https://press.example/terms",
  basis: "CC BY 3.0",
  purposes,
  consent: true,
  expires: "2030-01-01",
  revision: 0,
};
const tags =
  '<link rel="license" href="' +
  cc +
  '"><meta property="og:title" content="Local energy"><meta name="author" content="Reporter"><meta name="copyright" content="Example desk">';
const body =
  tags +
  "<article><p>Independent report on household access in Ghana. " +
  "Local energy and development. ".repeat(14) +
  "</p><p>Further analysis.</p></article>";
const atom = (license = cc, canonical = url) =>
  '<feed><entry><title>Household energy survey in Ghana</title><link href="https://news.google.com/articles/abc"/><source><link href="https://press.example/"/></source><link rel="canonical" href="' +
  canonical +
  '"/><link rel="license" href="' +
  license +
  '"/></entry></feed>';
async function setup() {
  const f = fixture();
  await f.act({
    action: "newsRegister",
    kind: "Feed",
    name: "Test feed",
    country: "GHA",
    url: "https://news.google.com/feed",
  });
  const [source] = await f.db.list("newsSources");
  await f.act({
    action: "newsApprove",
    id: source.$id,
    state: source.state,
    language: "English",
    rights: "Approved excerpt",
    consent: true,
  });
  const hosts = new Set(["news.google.com"]);
  const load = async (xml) =>
    newsTick(f.db, { hosts, read: async () => ({ body: xml }) }, f.clock());
  await load(atom());
  const [story] = await f.db.list("newsStories");
  const cfg = {
    ...analysis,
    mode: "preview",
    hosts,
    articleHosts: new Set([host]),
    read: async (u) => {
      assert.equal(u, url);
      return { body };
    },
  };
  const inspect = () => inspectStory(f.db, cfg, story, f.clock());
  const pool = async () =>
    readiness(f.db, scope(cfg), f.clock(), await f.db.list("publisherRights"));
  const view = async (actor = f.admin) =>
    (await newsView(f.db, actor, new URLSearchParams("view=full"), f.clock()))
      .pilot;
  return { ...f, story, cfg, inspect, pool, view, load };
}
test("CC BY 3.0 needs a matching licence, supplied author and title and no exception", () => {
  const read = (s) =>
    decide(s, { basis: grant.basis, purposes: purposes.join(",") }, grant);
  assert.equal(read(tags).credit.notice, "Example desk");
  assert.equal(
    read(tags.replace("Reporter", "")).reason,
    "Attribution incomplete",
  );
  assert.equal(
    read(tags.replace("Local energy", "")).reason,
    "Attribution incomplete",
  );
  assert.equal(
    read(tags + " Originally published by another").reason,
    "Third-party exception",
  );
  assert.equal(
    read(tags.replace("/by/", "/by-nc/")).reason,
    "Restricted licence",
  );
  const json = {
    "@type": "Article",
    license: cc,
    headline: "Title",
    author: [{ name: "One" }, { name: "Two" }],
  };
  assert.equal(
    read(
      '<script type="application/ld+json">' +
        JSON.stringify(json) +
        "</script>",
    ).credit.author,
    "One, Two",
  );
});
test("RSS and Atom hints never grant retrieval and cannot redirect to another publisher", async () => {
  const rss =
    "<rss><channel><item><title>Report</title><link>" +
    url +
    '</link><cc:license rdf:resource="' +
    cc +
    '"/></item></channel></rss>';
  assert.equal(parseFeed(rss, url, "Feed").hints.get(url).license, "CC BY 3.0");
  assert.equal(
    [
      ...parseFeed(
        atom(cc, "https://other.example/a"),
        url,
        "Feed",
      ).hints.values(),
    ][0].direct,
    "-",
  );
  const f = await setup();
  const d = (await f.view()).discovery.items[0];
  assert.equal(d.canonical, 1);
  const [lead] = (await f.view()).open;
  assert.equal(lead.host, host);
  assert.equal(lead.count, 1);
  assert.deepEqual(lead.licenses, ["CC BY 3.0"]);
  assert.deepEqual(d.signals, ["Feed · CC BY 3.0"]);
  assert.equal(await f.inspect(), "Permission missing or expired");
  assert.equal(await f.db.count("researchCache"), 0);
  assert.equal(
    await resolveArticle(
      {
        ...f.story,
        url: f.story.url + "?url=" + encodeURIComponent(url + "/other"),
      },
      { ...f.cfg, canonical: url },
      host,
    ),
    null,
  );
  await assert.rejects(discover(f.db, "../bad", [], f.clock()));
  await assert.rejects(f.view({ permissions: [] }));
});
test("preview preserves credit and blocks changed attribution, changed licence, holds and revocation", async () => {
  const f = await setup(),
    id = fullId(f.story);
  await f.act(grant);
  await start(f, f.cfg, 5);
  await researchTick(f.db, f.cfg, () => assert.fail("No generation"), f.clock);
  assert.equal((await f.pool()).ready.length, 1);
  const credit = await f.db.get("articleCredits", id);
  assert.equal(credit.author, "Reporter");
  assert.equal(credit.url, url);
  assert.equal(await f.db.count("charges"), 0);
  assert.equal((await controls(f.db)).paid, false);
  await f.db.patch("articleCredits", id, { revision: 2 });
  assert.equal((await f.pool()).ready.length, 0);
  await f.db.patch("articleCredits", id, { revision: 1 });
  await f.db.patch("feedLicences", f.story.$id, { license: "Restricted" });
  assert.equal((await f.pool()).ready.length, 0);
  assert.equal(
    await allowed(f.db, { $id: id, url, digest: f.story.digest }, f.clock()),
    false,
  );
  await f.db.patch("feedLicences", f.story.$id, { license: "CC BY 3.0" });
  await f.db.add("charges", analysisId(f.story), {
    actor: "news-desk",
    provider: "legacy",
    state: "Reserved",
    ceiling: 100,
    cost: 0,
    inputTokens: 0,
    outputTokens: 0,
    day: "2026-12-20",
  });
  assert.equal((await f.pool()).counts["Charge held"], 1);
  assert.equal((await f.view()).discovery.items[0].held, 1);
  await f.act({ ...grant, state: "Revoked", revision: 1 });
  assert.equal(await f.inspect(), "Permission missing or expired");
});
test("permission history tracks superseded requests without granting rights or emailing", async () => {
  const f = await setup();
  await assert.rejects(f.act(grant, f.staff));
  for (const [revision, state] of [
    "Requested",
    "Restricted",
    "Approved",
    "Revoked",
  ].entries())
    await f.act({ ...grant, state, revision });
  const v = await f.view();
  assert.deepEqual(
    v.history.map((h) => h.state),
    ["Revoked", "Scoped", "Restricted", "Requested"],
  );
  assert.equal(v.grants[0].revision, 4);
  assert.equal(await f.db.count("notifications"), 0);
  await assert.rejects(f.act(grant));
});
test("official priority uses domain boundaries, reviewed national sources expire", () => {
  assert.equal(institution("www.afdb.org"), "AfDB");
  assert.equal(institution("notafdb.org"), null);
  assert.equal(institution("afdb.org.other.example"), null);
  assert.match(institution("nigerianstat.gov.ng"), /Statistics/);
  const national = [
    { agency: "National", state: "Reviewed", expires: "2030-01-01", url },
  ];
  assert.ok(institution(host, national, Date.UTC(2029, 1)));
  assert.equal(institution(host, national, Date.UTC(2030, 1)), null);
  assert.equal(
    selectStories(
      [{ url }, { url: "https://www.afdb.org/post" }],
      new Set([host, "www.afdb.org"]),
    )[0].url,
    "https://www.afdb.org/post",
  );
});
test("pilot reports geography and full request costs with existing holds, stale provider and exhausted calls", async () => {
  const f = fixture(),
    caps = {
      input: 0.1,
      output: 0.5,
      daily: 1000000,
      monthly: 15000000,
      perUser: 1000000,
      calls: 100,
      perRun: 10000,
      direct: true,
      report: "gpt-6-luna",
    };
  const budget = await windows(f.db, f.clock(), "news-desk");
  for (const [i, { id, period, service }] of budget.entries())
    await f.db.add("usage", id, {
      period,
      service,
      spent: i === 3 ? 172 : 0,
      reserved: i === 0 ? 600000 : 0,
    });
  const run = (admin) =>
    plan(
      f.db,
      { scope: "test", policy: caps },
      { paid: false, paused: false },
      true,
      "preview",
      [{ country: "GLOBAL" }, { country: "GHA" }],
      0,
      f.clock(),
      admin,
    );
  const a = await run(true);
  assert.equal(a.cost.projected, 453600);
  assert.equal(a.cost.daily, 400000);
  assert.equal(a.cost.calls, 0);
  assert.deepEqual(a.geography, { GLOBAL: 1, GHA: 1 });
  for (const pattern of [
    /Provider/,
    /preview/i,
    /98 more/,
    /Daily call/,
    /disabled/,
  ])
    assert.ok(a.blockers.some((b) => pattern.test(b)));
  assert.equal((await run(false)).cost, undefined);
  assert.equal(await f.db.count("charges"), 0);
});
