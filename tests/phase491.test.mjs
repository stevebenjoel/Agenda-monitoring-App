import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { lab } from "./project-fixture.mjs";
import { newsView } from "../backend/news.mjs";
import {
  resolveArticle,
  inspectStory,
  scope,
  readiness,
  grantId,
} from "../backend/preflight-news.mjs";
import { receiptTick } from "../backend/receipts.mjs";
import { analysisId } from "../backend/news-projects.mjs";
import { newsSchema, parseNews } from "../backend/news-json.mjs";
import { completion, windows } from "../backend/spending.mjs";
import { analysis, settings } from "./news-analysis-fixture.mjs";
import { build } from "../backend/worker-build.mjs";
import { researchTick } from "../backend/full-research.mjs";
const host = "press.example",
  url = "https://press.example/solar";
const permit = {
  action: "newsPermission",
  coverage: "Agreement",
  attribution: "Credit author and publisher",
  exceptions: "Exclude third party material",
  basis: "Agreement",
  purposes: [
    "discovery",
    "metadata",
    "retrieval",
    "cache",
    "AI",
    "translation",
    "commercial",
    "republication",
  ],
  state: "Approved",
  consent: true,
  revision: 0,
  host,
  authority: "https://press.example/license",
  expires: "2030-01-01",
};
const preview = {
  ...analysis,
  mode: "preview",
  articleHosts: new Set([host]),
  hosts: new Set([host, "news.google.com"]),
};
test("public Google redirects and explicit metadata never authorize another host", async () => {
  const story = {
    url: "https://news.google.com/rss/articles/opaque",
    publisherUrl: "https://press.example/",
  };
  const title = "Independent assessment of power access in Tema";
  assert.equal(
    await resolveArticle(
      { ...story, country: "GHA", title: title + " - Publisher" },
      {
        ...preview,
        related: [{ country: "GHA", title, url }],
        read: () => assert.fail("unnecessary request"),
      },
      host,
    ),
    url,
  );
  const resolve = (response, s = story) =>
    resolveArticle(
      s,
      {
        ...preview,
        read: async (u, h, inspect) => {
          assert.equal(inspect, true);
          return response;
        },
      },
      host,
    );
  assert.equal(await resolve({ location: url }), url);
  assert.equal(
    await resolve({ body: '<meta property="og:url" content="' + url + '">' }),
    url,
  );
  assert.equal(
    await resolve({
      body:
        '<link rel="canonical" href="' +
        url +
        '"><meta property="og:url" content="' +
        url +
        '2">',
    }),
    null,
  );
  for (const location of [
    "http://press.example/story",
    "https://press.example.evil.test/story",
    "https://127.0.0.1/",
    "https://press.example/?token=x",
  ])
    assert.equal(await resolve({ location }), null);
  assert.equal(
    await resolve({ location: url }, { ...story, publisherUrl: "-" }),
    null,
  );
});
test("approval requires administrator, dated authority, matching revision and an approved exact domain", async () => {
  const f = fixture();
  for (const patch of [
    { host: "news.google.com" },
    { host: "*.example.org" },
    { consent: false },
    { expires: "2020-01-01" },
    { authority: "http://example.org" },
  ])
    await assert.rejects(f.act({ ...permit, ...patch }));
  await assert.rejects(f.act(permit, f.staff));
  await f.act(permit);
  await assert.rejects(f.act(permit));
  await f.act({ ...permit, state: "Revoked", revision: 1 });
  assert.equal(
    (await f.db.get("publisherRights", grantId(host))).state,
    "Revoked",
  );
});
test("dry-run excludes unresolved charges, missing rights and inaccessible originals without a model request", async () => {
  const f = await lab();
  await f.publish(host);
  const [s] = await f.db.list("newsStories");
  const cfg = { ...preview, read: async () => assert.fail("no access") };
  assert.match(await inspectStory(f.db, cfg, s, f.clock()), /Permission/);
  await f.act(permit);
  await f.db.patch("charges", analysisId(s), { state: "Reserved" });
  assert.equal(await inspectStory(f.db, cfg, s, f.clock()), "Charge held");
  await f.db.patch("charges", analysisId(s), { state: "Reconciled" });
  cfg.read = async () => ({ body: "<html>Subscribe to read</html>" });
  assert.equal(await inspectStory(f.db, cfg, s, f.clock()), "Retry");
  const view = await readiness(
    f.db,
    scope(cfg),
    f.clock(),
    await f.db.list("publisherRights"),
  );
  assert.equal(view.ready.length, 0);
  await researchTick(
    f.db,
    { ...cfg, mode: "pilot" },
    () => assert.fail(),
    f.clock,
  );
  assert.equal(await f.db.count("fullResearch"), 0);
});
test("strict news schema and local recovery preserve quoted strings, never complete truncated JSON", async () => {
  for (const full of [true, false]) {
    const schema = newsSchema(full);
    const result = await completion(
      [],
      {
        ...settings,
        url: "https://openrouter.ai/api/v1/chat/completions",
        json: true,
        schema,
      },
      async (_, opts) => {
        const request = JSON.parse(opts.body);
        assert.equal(request.response_format.type, "json_schema");
        assert.equal(request.response_format.json_schema.strict, true);
        assert.equal(request.provider.require_parameters, true);
        assert.equal(Object.hasOwn(schema.properties, "periodQuotes"), full);
        return Response.json({
          choices: [{ message: { content: '{"x":"4,}",}' } }],
          usage: { prompt_tokens: 10, completion_tokens: 10 },
        });
      },
    );
    assert.equal(parseNews(result.content).x, "4,}");
  }
  assert.deepEqual(parseNews('\x60\x60\x60json\n{"a":[1,],}\n\x60\x60\x60'), {
    a: [1],
  });
  for (const v of ['{"a":1', "{}{}", "null", "note {}", "[{}]"])
    assert.throws(() => parseNews(v));
});
test("worker identity and scoped readiness are visible to staff without leaking reserved charges", async () => {
  const f = fixture(),
    worker = f.run({ full: preview });
  await worker.heartbeat("Idle");
  const [record] = await f.db.list("workers");
  assert.ok(record.limits.length <= 1000);
  assert.equal(JSON.parse(record.limits).build, build);
  const read = (a) =>
    newsView(f.db, a, new URLSearchParams("view=full"), f.clock());
  const page = await read(f.staff);
  assert.equal(page.pilot.mode, "preview");
  assert.equal(page.pilot.matching, true);
  assert.deepEqual(page.pilot.charges, []);
  await assert.rejects(read({ permissions: [] }));
  f.advance(90001);
  assert.equal((await read(f.admin)).pilot.matching, false);
});
test("receipt lookup matches generation, timestamp and model, requires explicit settlement and forbids replay", async () => {
  const f = await lab();
  await f.publish(host);
  const [s] = await f.db.list("newsStories"),
    id = analysisId(s);
  const charge = await f.db.get("charges", id);
  await f.db.patch("charges", id, {
    state: "Reserved",
    $createdAt: new Date(f.clock()).toISOString(),
  });
  await f.db.patch("newsAnalyses", id, { state: "Interrupted" });
  for (const w of (await windows(f.db, f.clock(), charge.actor)).slice(0, 3))
    await f.db.patch("usage", w.id, { reserved: charge.ceiling });
  const action = {
    action: "newsReceipt",
    id,
    reference: "gen-12345",
    consent: true,
  };
  await assert.rejects(f.act(action, f.staff));
  await f.act(action);
  const run = async (model) =>
    receiptTick(
      f.db,
      { ...settings, url: "https://openrouter.ai/api/v1/chat/completions" },
      async (url, o) => {
        assert.equal(o.method, "GET");
        assert.equal(
          url,
          "https://openrouter.ai/api/v1/generation?id=gen-12345",
        );
        return Response.json({
          data: {
            id: action.reference,
            created_at: new Date(f.clock()).toISOString(),
            total_cost: 0.00005,
            model,
          },
        });
      },
      f.clock(),
    );
  await run("unrelated");
  assert.equal((await f.db.get("providerReceipts", id)).state, "Unmatched");
  await f.act(action);
  await run(charge.provider);
  assert.equal((await f.db.get("providerReceipts", id)).state, "Matched");
  assert.equal((await f.db.get("charges", id)).state, "Reserved");
  const confirm = { ...action, action: "reconcile", amount: 50 };
  await assert.rejects(f.act({ ...confirm, amount: 0 }));
  await f.act(confirm);
  await assert.rejects(f.act(confirm));
  assert.equal((await f.db.get("charges", id)).state, "Reconciled");
  assert.equal((await f.db.get("newsAnalyses", id)).state, "Interrupted");
  assert.equal((await windows(f.db, f.clock(), charge.actor))[0].reserved, 0);
});
