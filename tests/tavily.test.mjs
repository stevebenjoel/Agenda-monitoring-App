import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { tavilySettings, tavilyTick } from "../backend/tavily.mjs";
import { permits } from "../backend/news-analysis.mjs";
import { key } from "../backend/spending.mjs";

test("Tavily is opt-in and rejects invalid keys", () => {
  assert.equal(tavilySettings({}), null);
  assert.throws(
    () => tavilySettings({ TAVILY_API_KEY: "invalid" }),
    /TAVILY_API_KEY/,
  );
});

test("Tavily saves private leads and queues analysis with bounded, persistent credits", async () => {
  const f = fixture(),
    cfg = tavilySettings({ TAVILY_API_KEY: "tvly-123456789012345" });
  const analysis = { tavily: true, hosts: new Set() };
  let calls = 0;
  const send = async (url, opts) => {
    calls++;
    assert.equal(url, "https://api.tavily.com/search");
    const request = JSON.parse(opts.body);
    assert.equal(request.search_depth, "basic");
    assert.equal(request.auto_parameters, false);
    assert.equal(request.include_raw_content, false);
    return new Response(
      JSON.stringify({
        results: [
          {
            title: "A school opens",
            url: "https://example.org/story?utm_source=tracking",
            content: "New school opened.",
            published_date: "2026-12-01",
          },
          { title: "Duplicate", url: "https://example.org/story" },
          { title: "Unsafe", url: "http://127.0.0.1/" },
        ],
      }),
      { status: 200 },
    );
  };
  await tavilyTick(f.db, cfg, analysis, send, f.clock());
  assert.equal(calls, 1);
  const [s] = await f.db.list("newsStories");
  assert.equal(s.url, "https://example.org/story");
  assert.equal(s.publisherUrl, "https://example.org/");
  const [source] = await f.db.list("newsSources");
  assert.equal(source.kind, "Search");
  assert(permits(analysis, source));
  assert.equal(permits({ tavily: false, hosts: new Set() }, source), false);
  assert.equal(await f.db.count("newsAnalyses"), 1);
  const usage = await f.db.list("usage");
  assert.deepEqual(usage.map((x) => x.spent).sort(), [1, 1, 1]);
  await tavilyTick(f.db, cfg, analysis, send, f.clock());
  assert.equal(calls, 1);
  for (let i = 1; i < 24; i++) {
    f.advance(3600000);
    await tavilyTick(f.db, cfg, analysis, send, f.clock());
  }
  assert.equal(calls, 24);
  assert(
    (await f.db.list("usage")).some(
      (x) => x.service === "tavily-daily" && x.spent === 24,
    ),
  );
  await f.act({ action: "pauseAll", value: true });
  f.advance(86400000);
  await tavilyTick(f.db, cfg, analysis, send, f.clock());
  assert.equal(calls, 24);
});

test("failed searches are counted without exposing credentials or blocking the worker", async () => {
  const f = fixture(),
    cfg = tavilySettings({ TAVILY_API_KEY: "tvly-123456789012345" });
  await tavilyTick(
    f.db,
    cfg,
    null,
    async () => new Response("", { status: 503 }),
    f.clock(),
  );
  assert.equal(await f.db.count("newsStories"), 0);
  assert((await f.db.list("usage")).every((x) => x.spent === 1));
});

test("repeat searches deduplicate, respect suspension, and enforce the monthly limit", async () => {
  const f = fixture(),
    cfg = tavilySettings({ TAVILY_API_KEY: "tvly-123456789012345" });
  const analysis = { tavily: true, hosts: new Set() };
  let calls = 0;
  const send = async () => {
    calls++;
    return new Response(
      JSON.stringify({
        results: [
          {
            title: "School opens",
            url: "https://example.org/story",
            content: "A school opened.",
          },
        ],
      }),
    );
  };
  await tavilyTick(f.db, cfg, analysis, send, f.clock());
  const [src] = await f.db.list("newsSources");
  f.advance(55 * 86400000);
  await tavilyTick(f.db, cfg, analysis, send, f.clock());
  assert.equal(await f.db.count("newsStories"), 1);
  assert.equal(await f.db.count("newsAnalyses"), 1);
  await f.db.patch("newsSources", src.$id, { state: "Suspended" });
  f.advance(55 * 86400000);
  await tavilyTick(
    f.db,
    cfg,
    analysis,
    async () =>
      new Response(
        JSON.stringify({
          results: [
            { title: "Another story", url: "https://example.org/other" },
          ],
        }),
      ),
    f.clock(),
  );
  assert.equal((await f.db.get("newsSources", src.$id)).state, "Suspended");
  assert.equal(await f.db.count("newsStories"), 1);
  const month = new Date(f.clock()).toISOString().slice(0, 7);
  await f.db.patch("usage", key("tavily", month, "tavily-monthly"), {
    spent: 744,
  });
  f.advance(3600000);
  await tavilyTick(f.db, cfg, analysis, send, f.clock());
  assert.equal(calls, 2);
});
