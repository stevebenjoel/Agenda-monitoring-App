import test from "node:test";
import { server } from "../backend/server.mjs";
import { once } from "node:events";
import assert from "node:assert/strict";
import { dispatchFixture } from "./dispatch-fixture.mjs";
import { rss, dispatchTick } from "../backend/dispatches.mjs";
import { countKey, corroborationTick } from "../backend/corroboration.mjs";
import { newsView } from "../backend/news.mjs";
test("multilingual counts keep units and qualifiers separate, and screening does not publish", async () => {
  assert.equal(countKey("beneficiaries", "30 familles"), "30 families");
  assert.equal(countKey("beneficiaries", "30 أسر"), "30 families");
  assert.equal(countKey("output", "30 escolas"), "30 schools");
  assert.equal(
    countKey("beneficiaries", "about 30 familles"),
    "about 30 familles",
  );
  assert.equal(countKey("investment", "30 familles"), "30 familles");
  const f = await dispatchFixture(),
    sweep = { next: 0 };
  await corroborationTick(f.db, sweep, f.clock());
  assert.equal(sweep.summary.cases, 1);
  assert(sweep.summary.supported > 0);
  assert.equal((await f.desk()).items.length, 0);
});
test("release requires permission, current consent and independent benchmark review", async () => {
  const f = await dispatchFixture();
  assert.equal((await f.desk()).items.length, 0);
  assert.equal((await f.desk()).news.length, 0);
  await assert.rejects(f.act(f.release, f.staff));
  await assert.rejects(f.act(f.release));
  await assert.rejects(f.act({ ...f.release, benchmark: 2 }, f.publisher));
  await assert.rejects(f.act({ ...f.headline, consent: false }, f.publisher));
  await assert.rejects(f.act({ ...f.headline, digest: "stale" }, f.publisher));
  await f.act(f.release, f.publisher);
  assert.equal((await f.desk()).items.length, 0);
  await f.run().tick();
  const { items } = await f.desk();
  assert.equal(items[0].score, 50);
  assert.equal(items[0].institution.name, "Énergie Ltd");
  assert.equal(items[0].reference, f.verify.reference);
  assert.ok(!JSON.stringify(items).includes(f.caseId));
  assert.doesNotMatch(
    JSON.stringify(items),
    /admin|editor|Private|EN-01|digest|revision|note|registry|AI-generated/,
  );
  assert.equal((await f.read()).indicators[0].publication.state, "Public");
  await f.act({ ...f.verify, version: 1, target: 60 });
  assert.deepEqual((await f.desk()).items, []);
});
test("news releases exclude article text and stop on suspension or digest mismatch", async () => {
  const f = await dispatchFixture();
  await f.publish();
  const selections = (actor) =>
    newsView(f.db, actor, new URLSearchParams("view=selections"));
  await assert.rejects(selections(f.staff));
  assert.equal((await selections(f.publisher)).length, 2);
  const { news } = await f.desk();
  assert.equal(news.length, 1);
  assert.deepEqual(Object.keys(news[0]).sort(), [
    "country",
    "published",
    "publisher",
    "released",
    "title",
    "url",
  ]);
  const inbox = await newsView(
    f.db,
    f.admin,
    new URLSearchParams("view=stories"),
  );
  assert.equal(
    inbox.rows.find((r) => r.id === f.headline.id).publication.state,
    "Public",
  );
  const story = await f.db.get("newsStories", f.headline.id);
  await f.db.patch("newsSources", story.source, { state: "Suspended" });
  assert.equal((await f.desk()).news.length, 0);
  assert.equal((await f.desk()).items.length, 0);
  await f.db.patch("newsSources", story.source, { state: "Active" });
  await f.db.patch("newsStories", story.$id, { title: "Changed headline" });
  assert.equal((await f.desk()).news.length, 0);
});
test("withdrawal cancels queued bulletins and stale jobs cannot replace decisions", async () => {
  const f = await dispatchFixture();
  await f.act(f.release, f.publisher);
  await f.act({ ...f.release, version: 1, withdraw: true }, f.publisher);
  await dispatchTick(f.db, f.clock());
  assert.equal((await f.desk()).items.length, 0);
  await assert.rejects(f.act(f.release, f.publisher));
  await f.act({ ...f.release, version: 2 }, f.publisher);
  await f.act({ ...f.verify, version: 1, target: 45 });
  await dispatchTick(f.db, f.clock());
  assert.equal(
    (await f.db.get("publicSelections", f.release.id)).state,
    "Stale",
  );
  assert.equal((await f.desk()).items.length, 0);
});
test("anonymous JSON and RSS follow current releases and never set session cookies", async () => {
  const f = await dispatchFixture();
  await f.publish();
  const c = { origin: "http://127.0.0.1" };
  const http = server(c, { dispatches: f.desk });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  try {
    c.origin += ":" + http.address().port;
    const fetchFeed = () => fetch(c.origin + "/api/headlines.xml");
    const bulletins = await fetch(c.origin + "/api/intelligence.xml");
    assert.equal(bulletins.status, 200);
    const xml = await bulletins.text();
    assert.match(xml, /<item>/);
    assert.match(xml, /50 out of 100/);
    assert.doesNotMatch(xml, /Private|editor|digest|newsStories|EN-01/);
    const feed = await fetchFeed();
    assert.equal(feed.status, 200);
    assert.match(feed.headers.get("content-type"), /rss\+xml/);
    assert.match(await feed.text(), /<item>/);
    const response = await fetch(c.origin + "/api/dispatches");
    assert.equal(response.headers.get("set-cookie"), null);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const data = await response.json();
    assert.equal(data.items.length, 1);
    assert.equal(data.news.length, 1);
    await f.act({ ...f.headline, version: 1, withdraw: true }, f.publisher);
    assert.doesNotMatch(await (await fetchFeed()).text(), /<item>/);
  } finally {
    http.close();
  }
});
test("RSS encodes publisher markup and query separators", () => {
  const feed = rss(
    [
      {
        title: "<test> & news",
        url: "https://press.example/a?a=1&b=2",
        country: "GHA",
        released: "2026-11-01",
      },
    ],
    "https://site.example",
  );
  assert.match(feed, /&lt;test&gt; &amp; news/);
  assert.match(feed, /a=1&amp;b=2/);
  assert.doesNotMatch(feed, /<test>/);
});
