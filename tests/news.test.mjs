import test from "node:test";
import assert from "node:assert/strict";
import { members } from "../data/members.mjs";
import { fixture } from "./hosted-fixture.mjs";
import {
  parseFeed,
  newsSettings,
  cleanUrl,
  publicIp,
} from "../backend/feeds.mjs";
import { newsTick, newsView } from "../backend/news.mjs";
const url = "https://press.example/feed";
const seed = {
  action: "newsRegister",
  country: "NGA",
  kind: "Feed",
  name: "Example press",
  url,
};
const rights = {
  language: "English",
  rights: "Publisher agreement",
  consent: true,
};
const config = (read) => ({ hosts: new Set(["press.example"]), read });
const rss =
  '<rss version="2.0"><channel><item><title>Grid &amp; water</title><description><![CDATA[<b>New</b> connections]]></description><link>https://paper.example/news?utm_source=press</link><pubDate>Tue, 15 Dec 2026 10:00:00 GMT</pubDate><source url="https://paper.example/rss">Publisher</source></item><item><title>Repeat</title><link>https://paper.example/news#title</link></item></channel></rss>';
const atom =
  '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Électricité</title><link rel="self" href="https://press.example/entry"/><link href="/story"/><summary>مرحبا</summary><updated>2026-12-15T10:00:00Z</updated></entry></feed>';
async function active(f, extra = {}) {
  await f.act({ ...seed, ...extra });
  const [r] = await f.db.list("newsSources");
  await f.act({
    action: "newsApprove",
    id: r.$id,
    state: "Pending",
    ...rights,
  });
  return r.$id;
}
test("RSS, Atom, CDATA, relative URLs and discovery retain plain text and strip tracking", () => {
  const a = parseFeed(rss, url, "Feed");
  assert.equal(a.items.length, 1);
  assert.equal(a.items[0].title, "Grid & water");
  assert.equal(a.items[0].summary, "New connections");
  assert.equal(a.items[0].url, "https://paper.example/news");
  assert.equal(a.candidates[0].kind, "Feed");
  const b = parseFeed(atom, url, "Feed");
  assert.equal(b.items[0].summary, "مرحبا");
  assert.equal(b.items[0].url, "https://press.example/story");
  assert.equal(b.items[0].published, a.items[0].published);
  const html =
    '<head><link type="application/atom+xml" rel="alternate" href="/updates"><link rel="stylesheet" href="/styles"></head>';
  assert.deepEqual(
    parseFeed(html, url, "Website").candidates.map((c) => c.url),
    ["https://press.example/updates"],
  );
});
test("unsafe endpoints, XML entities, invalid pages, excessive size and depth fail closed", () => {
  assert.equal(newsSettings({}), null);
  for (const hosts of [
    "",
    "*",
    "127.0.0.1",
    "press.example/path",
    "press.example:9000",
  ])
    assert.throws(() =>
      newsSettings({ ARD_NEWS_ENABLED: "true", ARD_NEWS_HOSTS: hosts }),
    );
  for (const u of [
    "http://press.example",
    "https://localhost",
    "https://user:pass@press.example",
    "https://127.1",
    "https://press.example/?token=secret",
    "file:///etc/passwd",
  ])
    assert.equal(cleanUrl(u), null);
  for (const address of [
    "127.0.0.1",
    "10.1.0.1",
    "169.254.169.254",
    "::1",
    "::ffff:192.168.1.1",
    "fd00::1",
  ])
    assert.equal(publicIp(address), false);
  assert.ok(publicIp("8.8.8.8"));
  for (const xml of [
    "<html/>",
    "<rss>",
    "<!DOCTYPE feed><feed/>",
    "<feed>" + "<x>".repeat(40),
    "x".repeat(1048577),
  ])
    assert.throws(() => parseFeed(xml, url, "Feed"));
});
test("global registry requires staff access, explicit administrative rights and active host approval", async () => {
  const f = fixture();
  await assert.rejects(f.act(seed, f.staff));
  await assert.rejects(
    newsView(f.db, { permissions: [] }, new URLSearchParams()),
  );
  await f.act({ ...seed, country: "GLOBAL" });
  const [row] = await f.db.list("newsSources");
  const approve = { action: "newsApprove", state: "Pending", id: row.$id };
  await assert.rejects(f.act(approve));
  await f.act({ ...approve, ...rights });
  await assert.rejects(f.act({ ...approve, ...rights }));
  await newsTick(
    f.db,
    { hosts: new Set(), read: () => assert.fail() },
    f.clock(),
  );
  const [r] = await f.db.list("newsSources");
  assert.equal(r.result, "Host not approved");
  assert.equal(r.failures, 1);
  assert.ok(Date.parse(r.wake) > f.clock());
});
test("all 55 AU member feeds are scheduled, checked and represented, including ESH", async () => {
  const f = fixture();
  const all = {
    ...seed,
    country: "AU55",
    url: url + "/{code}?q={country}",
    ...rights,
  };
  await assert.rejects(f.act({ ...all, consent: false }));
  await f.act(all);
  assert.equal(await f.db.count("newsSources"), 55);
  const seen = new Set();
  const cfg = config(async (u) => {
    seen.add(new URL(u).pathname.split("/").at(-1));
    return { body: atom };
  });
  for (let i = 0; i < 55; i++) await newsTick(f.db, cfg, f.clock());
  assert.deepEqual(seen, new Set(members.map((m) => m.code)));
  assert.ok(seen.has("ESH"));
  const report = await newsView(
    f.db,
    f.staff,
    new URLSearchParams("country=ESH&view=stories"),
    f.clock(),
  );
  assert.equal(report.covered.length, 55);
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].country, "ESH");
  assert.equal(await f.db.count("newsStories"), 55);
});
test("scheduled aggregation deduplicates, suggests pending sources and honours pause, validators and suspension", async () => {
  const f = fixture(),
    id = await active(f);
  let count = 0;
  const worker = f.run({
    news: config(async (u, h) => {
      count++;
      assert.equal(u, url);
      if (count === 2) {
        assert.equal(h["If-None-Match"], "abc");
        return { unchanged: true };
      }
      return { body: rss, etag: "abc" };
    }),
  });
  await f.act({ action: "pauseAll", value: true });
  await worker.tick();
  assert.equal(count, 0);
  await f.act({ action: "pauseAll", value: false });
  await worker.tick();
  await worker.tick();
  assert.equal(count, 1);
  assert.equal(await f.db.count("newsSources", { state: "Pending" }), 1);
  f.advance(3600000);
  await worker.tick();
  assert.equal((await f.db.get("newsSources", id)).result, "Unchanged");
  f.advance(3600000);
  await worker.tick();
  assert.equal(await f.db.count("newsStories"), 1);
  assert.equal(await f.db.count("leads"), 0);
  await f.act({ action: "newsSuspend", state: "Active", id });
  f.advance(86400000);
  await worker.tick();
  assert.equal(count, 3);
  const page = await newsView(
    f.db,
    f.staff,
    new URLSearchParams("view=stories"),
  );
  assert.equal(page.rows[0].state, "Suspended");
});
test("concurrent workers cannot double-dispatch or save results after suspension", async () => {
  const f = fixture(),
    id = await active(f);
  let count = 0;
  const cfg = config(async () => {
    count++;
    await f.act({ action: "newsSuspend", state: "Active", id });
    return { body: rss };
  });
  await Promise.all([
    newsTick(f.db, cfg, f.clock()),
    newsTick(f.db, cfg, f.clock()),
  ]);
  assert.equal(count, 1);
  assert.equal(await f.db.count("newsStories"), 0);
});
test("website discovery requires a second approval and isolates failed downloads", async () => {
  const f = fixture();
  await active(f, { kind: "Website", url: "https://press.example/" });
  const html = '<link rel="alternate" type="application/rss+xml" href="/feed">';
  await newsTick(
    f.db,
    config(async () => ({ body: html })),
    f.clock(),
  );
  const [candidate] = await f.db.list("newsSources", { state: "Pending" });
  assert.equal(candidate.url, url);
  assert.equal(candidate.kind, "Feed");
  let attempts = 0;
  const cfg = config(async () => {
    attempts++;
    if (attempts === 1) throw Error("untrusted provider response");
    return { body: rss };
  });
  await newsTick(f.db, cfg, f.clock());
  assert.equal(attempts, 0);
  await f.act({
    action: "newsApprove",
    state: "Pending",
    id: candidate.$id,
    ...rights,
  });
  await newsTick(f.db, cfg, f.clock());
  const failed = await f.db.get("newsSources", candidate.$id);
  assert.equal(failed.result, "Download failed");
  assert.equal(Date.parse(failed.wake) - f.clock(), 900000);
  f.advance(900000);
  await newsTick(f.db, cfg, f.clock());
  assert.equal((await f.db.get("newsSources", candidate.$id)).failures, 0);
  const [item] = await f.db.list("newsStories");
  assert.equal(item.publisherUrl, "https://paper.example/rss");
  assert.equal(item.source, candidate.$id);
  const expired = await newsView(
    f.db,
    f.staff,
    new URLSearchParams(),
    f.clock() + 86400000,
  );
  assert.deepEqual(expired.covered, []);
});
