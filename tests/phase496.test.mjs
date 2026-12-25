import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { heartbeat, start, admitted } from "./supervision-fixture.mjs";
import { pacePublishers } from "../backend/pacing.mjs";
import { rightsSummary, openLeads } from "../backend/rights-review.mjs";
import { purposes } from "../backend/article-rights.mjs";
import { newsTick, newsView } from "../backend/news.mjs";
import { scope } from "../backend/preflight-news.mjs";
import { supervision, authorized } from "../backend/supervision.mjs";
import { controls } from "../backend/spending.mjs";
import { researchTick } from "../backend/full-research.mjs";
import { analysis } from "./news-analysis-fixture.mjs";

const host = "press.example",
  url = "https://" + host + "/feed";
const grant = {
  action: "newsPermission",
  host,
  authority: "https://press.example/policy",
  expires: "2030-01-01",
  state: "Approved",
  revision: 0,
  consent: true,
  basis: "CC BY 4.0",
  purposes,
};
const sample = async () => {
  const f = fixture();
  await f.act({
    action: "newsRegister",
    kind: "Feed",
    name: "Publisher",
    country: "GHA",
    url,
  });
  const [s] = await f.db.list("newsSources");
  await f.act({
    action: "newsApprove",
    id: s.$id,
    state: s.state,
    language: "English",
    rights: "Approved excerpt",
    consent: true,
  });
  const xml =
    "<rss><channel>" +
    Array.from(
      { length: 9 },
      (_, i) =>
        "<item><title>Development report " +
        i +
        "</title><link>https://press.example/item/" +
        i +
        '</link><cc:license rdf:resource="https://creativecommons.org/licenses/by/4.0/"/></item>',
    ).join("") +
    "</channel></rss>";
  const hosts = new Set([host]);
  await newsTick(f.db, { hosts, read: async () => ({ body: xml }) }, f.clock());
  let reads = 0;
  const cfg = {
    ...analysis,
    hosts,
    mode: "preview",
    articleHosts: hosts,
    read: async (u) => {
      reads++;
      return {
        body:
          '<link rel="license" href="https://creativecommons.org/licenses/by/4.0/"><article><p>' +
          u +
          " Completed public infrastructure upgrades. ".repeat(15) +
          "</p><p>Additional context.</p></article>",
      };
    },
  };
  await f.act(grant);
  const tick = (c = cfg) =>
    researchTick(f.db, c, () => assert.fail("paid dispatch"), f.clock);
  return { ...f, cfg, tick, reads: () => reads };
};
test("feed and article pacing survives restart, separates hosts and respects configured delays", async () => {
  const f = fixture();
  let requests = 0;
  const attach = () => {
    const news = { read: async () => ++requests },
      full = { ...news, articleHosts: new Set(["globalvoices.org"]) };
    pacePublishers(
      f.db,
      news,
      full,
      "press.example=20,globalvoices.org=1",
      f.clock,
    );
    return { news, full };
  };
  const { news, full } = attach();
  await news.read(url);
  await assert.rejects(attach().full.read(url), /delay/);
  await full.read("https://globalvoices.org/story");
  f.advance(9999);
  await assert.rejects(news.read("https://globalvoices.org/feed"), /delay/);
  f.advance(1);
  await news.read("https://globalvoices.org/feed");
  await assert.rejects(full.read(url), /delay/);
  f.advance(10000);
  const results = await Promise.allSettled([news.read(url), full.read(url)]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(requests, 4);
  for (const bad of [
    "press.example=0",
    "press.example=-5",
    "press.example=1,press.example=2",
    "https://press.example=3",
    "press.example=86401",
  ])
    assert.throws(() => pacePublishers(f.db, news, full, bad));
});
test("bounded preview requires an administrator, persists across restart and exposes no text", async () => {
  const f = await sample();
  await heartbeat(f, f.cfg);
  const request = {
    action: "newsStartPreview",
    consent: true,
    token: "-",
    scope: scope(f.cfg),
    maximum: 5,
  };
  await assert.rejects(f.act(request, f.staff));
  await assert.rejects(f.act({ ...request, maximum: 6 }));
  await assert.rejects(f.act({ ...request, scope: "old" }));
  await f.tick();
  assert.equal(f.reads(), 0);
  await f.act(request);
  await assert.rejects(f.act(request));
  for (let i = 0; i < 12; i++)
    await f.tick(
      i < 2 ? f.cfg : { ...f.cfg, page: undefined, session: undefined },
    );
  const v = await supervision(f.db, { scope: scope(f.cfg) }, f.clock());
  assert.equal(v.Preview.state, "Complete");
  assert.equal(v.samples.length, 5);
  assert.equal(f.reads(), 5);
  assert.ok(
    v.samples.every(
      (s) => s.size > 0 && s.country === "GHA" && s.outcome === "Eligible",
    ),
  );
  assert.doesNotMatch(JSON.stringify(v), /infrastructure/);
  assert.equal(await f.db.count("charges"), 0);
  assert.equal((await controls(f.db)).paid, false);
  await start(f, f.cfg, 10);
  for (let i = 0; i < 10; i++) await f.tick();
  assert.equal((await f.db.get("researchRuns", "Preview")).state, "Exhausted");
  assert.equal(f.reads(), 9);
});
test("stale worker, stop, expired run, paid switch and changed scope prevent preview", async () => {
  const f = await sample();
  await start(f, f.cfg, 25);
  f.advance(90001);
  await f.tick();
  await heartbeat(f, f.cfg);
  await f.tick({ ...f.cfg, target: "changed" });
  const { token } = await f.db.get("researchRuns", "Preview");
  await f.act({ action: "newsStopRun", kind: "Preview", token, consent: true });
  await f.tick();
  await start(f, f.cfg, 100);
  f.advance(86400000);
  await heartbeat(f, f.cfg);
  await f.tick();
  await start(f, f.cfg, 5);
  await f.act({ action: "ai", value: true });
  await f.tick();
  await assert.rejects(start(f, f.cfg, 5));
  assert.equal(f.reads(), 0);
});
test("open leads require active digest-bound signals and never grant rights", async () => {
  const f = await sample();
  const [lead] = await openLeads(f.db, [], f.clock());
  assert.equal(lead.count, 9);
  assert.equal(lead.links.length, 3);
  const [source] = await f.db.list("newsSources");
  await f.db.patch("newsSources", source.$id, { state: "Suspended" });
  assert.deepEqual(await openLeads(f.db, [], f.clock()), []);
  assert.equal(f.reads(), 0);
  const current = { ...grant, state: "Scoped", revision: 1 };
  const limited = { ...current, purposes: "discovery,metadata,retrieval" };
  assert.equal(
    rightsSummary(current, limited, f.clock()).access,
    "Temporary read only",
  );
  assert.deepEqual(
    rightsSummary(current, limited, f.clock()).missing,
    purposes.slice(3),
  );
  assert.equal(
    rightsSummary(current, { ...limited, revision: 2 }, f.clock()).access,
    "No current grant",
  );
  assert.equal(
    rightsSummary(current, limited, Date.parse(grant.expires)).access,
    "No current grant",
  );
});
test("pilot rejects insufficient coverage, scope changes, stale heartbeats, duplicate workers and revocation", async () => {
  const f = await sample(),
    cfg = { ...f.cfg, mode: "pilot" };
  await heartbeat(f, cfg);
  await assert.rejects(
    f.act({
      action: "newsAuthorizePilot",
      scope: scope(cfg),
      token: "-",
      consent: true,
    }),
    /eligible/,
  );
  await admitted(f, cfg);
  const view = (actor) =>
    newsView(f.db, actor, new URLSearchParams("view=full"), f.clock());
  assert.equal((await view(f.staff)).pilot.runs.Pilot.estimate, undefined);
  assert.equal((await view(f.admin)).pilot.runs.Pilot.estimate, 1);
  const allowed = () => authorized(f.db, cfg, f.clock());
  assert.ok(await allowed());
  assert.equal(
    await authorized(f.db, { ...cfg, target: "changed" }, f.clock()),
    false,
  );
  const { $id, $updatedAt, ...beat } = await f.db.get("workers", "test");
  await f.db.add("workers", "duplicate", beat);
  assert.equal(await allowed(), false);
  await f.db.remove("workers", "duplicate");
  f.advance(90001);
  assert.equal(await allowed(), false);
  await heartbeat(f, cfg);
  await f.act({
    action: "newsStopRun",
    kind: "Pilot",
    token: "test",
    consent: true,
  });
  assert.equal(await allowed(), false);
  assert.equal(await f.db.count("charges"), 0);
});
