import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import {
  collectionSettings,
  collectionStatus,
  feeds,
} from "../backend/collection.mjs";
import { members } from "../data/members.mjs";
import { wdiCodes } from "../data/observations.mjs";
import { pull } from "../backend/registry.mjs";
import { hosted } from "../backend/worker.mjs";
import { newsTick } from "../backend/news.mjs";
test("AU collection is explicit and respects host restrictions and operator decisions", async () => {
  assert.equal(hosted({}), null);
  assert.throws(() => hosted({}, undefined, true), /appwrite/);
  assert.equal(collectionSettings({ ARD_NEWS_ENABLED: "false" }).news, null);
  const f = fixture(),
    { news, registry } = collectionSettings({});
  assert.equal(registry.queue.length, 827);
  assert.equal(registry.hours, 168);
  assert.equal(feeds.length, 58);
  assert.equal(new Set(feeds.map((r) => r.url)).size, 58);
  assert.deepEqual(
    feeds.filter((f) => f.country !== "GLOBAL").map((f) => f.country),
    members.map((m) => m.code),
  );
  for (const f of feeds) assert(news.hosts.has(new URL(f.url).hostname));
  assert.match(
    decodeURIComponent(feeds.find((f) => f.country === "ESH").url),
    /Western Sahara/,
  );
  await f.act({ action: "pauseAll", value: true });
  assert.equal(await news.bootstrap(f.db, f.clock()), false);
  assert.equal(await f.db.count("newsSources"), 0);
  await f.act({ action: "pauseAll", value: false });
  await collectionSettings({
    ARD_NEWS_HOSTS: "africanarguments.org",
  }).news.bootstrap(f.db, f.clock());
  assert.equal(await f.db.count("newsSources"), 1);
  await Promise.all([
    news.bootstrap(f.db, f.clock()),
    news.bootstrap(f.db, f.clock()),
  ]);
  assert.equal(await f.db.count("newsSources"), 58);
  for (const [i, state] of ["Rejected", "Suspended", "Pending"].entries()) {
    await f.db.patch("newsSources", feeds[i].id, { state });
    await news.bootstrap(f.db, f.clock());
    assert.equal((await f.db.get("newsSources", feeds[i].id)).state, state);
  }
});
test("worker collects both formats, discovers candidates and measures actual reach separately from registrations", async () => {
  const f = fixture(),
    options = collectionSettings({});
  const urls = new Map(feeds.map((r) => [r.url, r]));
  options.news.read = async (url) => {
    const { format, country } = urls.get(url);
    return {
      body:
        format === "RSS"
          ? "<rss><channel><item><title>News</title><link>https://example.org/" +
            country +
            '</link><source url="https://example.org/">Publisher</source></item></channel></rss>'
          : '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Research</title><link href="' +
            url +
            'report"/></entry></feed>',
    };
  };
  options.send = async () => new Response("", { status: 503 });
  const w = f.run(options);
  await w.tick();
  assert.equal(await f.db.count("indicatorJobs"), 1);
  assert.equal(await f.db.count("newsStories"), 1);
  for (let i = 1; i < feeds.length; i++)
    await newsTick(f.db, options.news, f.clock());
  const s = await collectionStatus(f.db, f.clock());
  assert(s.live);
  assert.equal(s.feeds.covered, 55);
  assert.equal(s.feeds.rss, 56);
  assert.equal(s.feeds.atom, 2);
  assert.equal(s.feeds.stories, 58);
  assert(s.feeds.pending >= 55);
  assert.equal(s.indicators.retry, 1);
  assert.equal(await f.db.count("newsAnalyses"), 0);
  await f.db.patch("newsSources", feeds[0].id, { failures: 1 });
  assert.equal((await collectionStatus(f.db, f.clock())).feeds.covered, 54);
  f.advance(86400001);
  const stale = await collectionStatus(f.db, f.clock());
  assert.equal(stale.live, false);
  assert.equal(stale.feeds.covered, 0);
});
test("WDI transport fallback filters nonmembers and rejects incomplete, stale or wrong-source metadata", async () => {
  const metric = { code: "SP.POP.TOTL", provider: "WDI" };
  const rows = [...wdiCodes, "USA"].map((countryiso3code) => ({
    countryiso3code,
    indicator: { id: metric.code },
    value: 12,
    date: "2024",
  }));
  const run = (payload = rows, meta = {}) =>
    pull(
      metric,
      async (url) => {
        if (!url.includes("/country/all/"))
          return new Response("", { status: 502 });
        return Response.json([
          {
            page: 1,
            pages: 1,
            total: payload.length,
            sourceid: "2",
            lastupdated: "2026-12-20",
            ...meta,
          },
          payload,
        ]);
      },
      Date.UTC(2026, 11, 20),
      true,
    );
  assert.equal(Object.keys((await run()).values).length, 54);
  await assert.rejects(run(rows.slice(1)), /coverage/);
  await assert.rejects(run(rows, { lastupdated: "2020-01-01" }), /Stale/);
  await assert.rejects(run(rows, { sourceid: "3" }), /metadata/);
});
