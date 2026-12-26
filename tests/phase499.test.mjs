import { shortlist } from "../backend/research-review.mjs";
import { readiness } from "../backend/preflight-news.mjs";
import { entities, screen, signalKeys } from "../backend/local-research.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "./publisher-fixture.mjs";
import { heartbeat, start } from "./supervision-fixture.mjs";
import { scope } from "../backend/preflight-news.mjs";
import { researchTick } from "../backend/full-research.mjs";
import { fullSettings, validateOriginal } from "../backend/original.mjs";
import { limits, key, controls } from "../backend/spending.mjs";
import { checkCredits } from "../backend/reliability.mjs";
import { supervision } from "../backend/supervision.mjs";
import { plan } from "../backend/pilot-review.mjs";
import { consensus, packet, tune } from "../backend/research-packets.mjs";

test("institution and project candidates are bounded source spans", () => {
  const s = {
    title: "Ministry of Energy opens Coastal Solar Project",
    summary: "The African Development Bank provided funding.",
  };
  const hits = screen(s);
  assert.ok(hits.institutions.includes("Ministry of Energy"));
  assert.deepEqual(hits.projects, ["Coastal Solar Project"]);
  assert.deepEqual(entities({ title: "No names here" }), {
    institutions: [],
    projects: [],
  });
});
test("same-publisher paraphrases retain scope, polarity and quantities", () => {
  const s = {
    title: "Ghana opens new solar plant",
    published: "2026-01-01",
    country: "GHA",
    source: "local",
    summary:
      "The government confirmed power connections to 500 homes in Tema this week.",
  };
  const id = signalKeys(s, "en")[1];
  assert.ok(id);
  assert.equal(
    signalKeys({ ...s, title: "Ghana inaugurates new solar plant" }, "en")[1],
    id,
  );
  for (const patch of [
    { title: "Ghana never opens new solar plant" },
    { source: "another" },
    { country: "TGO" },
    { summary: s.summary.replace("500", "550") },
  ])
    assert.notEqual(signalKeys({ ...s, ...patch }, "en")[1], id);
});
test("cross-model fields require documented independent agreement and no conflict", () => {
  const reports = ["a", "b"].map((id) => ({
    id,
    country: "GHA",
    project: "Coastal Solar",
    stage: "Completed",
    facts: { implementer: ["Solar Ltd"] },
    rating: {
      documented: ["stage", "implementer"],
      checks: ["time", "place"],
      period: "2025",
    },
  }));
  const e = {
    reports,
    policy: { thresholds: [25, 50, 80] },
    claims: ["stage", "implementer"].map((field) => ({
      field,
      period: "2025",
      score: 90,
      components: { context: 100 },
      representatives: ["a", "b"],
    })),
  };
  assert.equal(consensus(e, "a"), "2025 · Completed · Solar Ltd");
  for (const patch of [
    { conflicting: true },
    { withheld: "Review" },
    { score: 79 },
    { representatives: ["a"] },
    { components: { context: 99 } },
  ]) {
    const v = structuredClone(e);
    Object.assign(v.claims[1], patch);
    assert.equal(consensus(v, "a"), undefined);
  }
});
test("packet compaction retains measurements and caveats, updates require exact unchanged prefixes", () => {
  const text = [
    "Lead ".repeat(80),
    "Context",
    ...Array(400).fill("Generic background material."),
    "However work stopped.",
    "30 MW installed",
    "End",
  ].join("\n");
  const result = packet(text, null, 0);
  assert.equal(result.mode, "Selected passages");
  assert.match(result.content, /However work stopped.\n30 MW/);
  assert.ok(result.content.length < text.length);
  const base = {
    length: text.length,
    fingerprint: key(text),
    completed: new Date(0).toISOString(),
  };
  const added =
    "New equipment supplied 12 villages.\n" +
    "Additional measured output. ".repeat(16);
  assert.equal(packet(text + "\n" + added, base, 1).content, added);
  assert.notEqual(
    packet(text.replace("30", "32") + "\n" + added, base, 1).content,
    added,
  );
  assert.notEqual(
    packet(text + "\n" + added, base, 15 * 86400000).content,
    added,
  );
});
const passages = [
  "During 2025 Coastal Energy completed Coastal Solar Phase 1 in Tema according to local construction records.",
  "Public electricity infrastructure was inspected before commissioning and residents asked for transparent billing.",
];
const response = {
  headline: passages[0],
  passages,
  periodQuotes: [passages[0]],
  language: "en",
  english: passages.join(" "),
  translation: "",
  category: "Progress",
  facts: {
    project: ["Coastal Solar Phase 1"],
    implementer: ["Coastal Energy"],
    location: ["Tema"],
  },
  stage: "Completed",
  stageQuote: "completed",
  goals: [{ id: 10, quote: "Coastal Solar Phase 1" }],
  limitations: "No access data.",
};
test("quotes in omitted paragraphs cannot be introduced into partial drafts", () => {
  assert.throws(
    () =>
      validateOriginal(
        { published: "2025-01-01" },
        passages.join("\n"),
        response,
        "en",
        { content: passages[0], mode: "Update only" },
      ),
    /Unbound/,
  );
});
test("lower output bounds cannot enlarge configured caps", () => {
  const p = { inputLimit: 30000, input: 0.1, output: 0.5, outputLimit: 3072 };
  assert.equal(tune(p, "en", true).ceiling, 3896);
  assert.equal(tune(p, "fr", true).outputLimit, 2304);
  assert.equal(tune({ ...p, outputLimit: 100 }, "en").outputLimit, 100);
});
async function prepared() {
  const f = await sample(
    (u) =>
      '<link rel="license" href="https://creativecommons.org/licenses/by/4.0/"><article><p>' +
      passages.join("</p><p>") +
      "</p><p>" +
      u +
      " additional context.".repeat(14) +
      "</p></article>",
  );
  const ai = limits({
    ARD_AI_ENABLED: "true",
    ARD_AI_PROVIDER: "openai",
    ARD_OPENAI_KEY: "private-test",
    ARD_DAILY_MICRO_USD: "200000",
    ARD_MONTHLY_MICRO_USD: "3000000",
    ARD_USER_DAILY_MICRO_USD: "100000",
    ARD_MISSION_MICRO_USD: "10000",
    ARD_DAILY_CALLS: "20",
  });
  const cfg = fullSettings(
    { ARD_FULL_RESEARCH: "preview", ARD_ARTICLE_HOSTS: "press.example" },
    { ...ai, target: "en", hosts: f.cfg.hosts },
  );
  cfg.read = f.cfg.read;
  await f.db.patch("spendPolicy", "director", {
    economy: true,
    news: false,
    reports: false,
    questions: false,
    surveys: false,
    feedback: false,
  });
  await start(f, cfg, 5);
  for (let i = 0; i < 8; i++) await f.tick(cfg);
  assert.equal(await f.db.count("articleChecks", { reason: "Eligible" }), 5);
  cfg.mode = "pilot";
  await heartbeat(f, cfg);
  await checkCredits(
    f.db,
    ai,
    async (url) => Response.json({ id: url.split("/").pop() }),
    f.clock(),
  );
  const request = {
    action: "newsBenchmark",
    scope: scope(cfg),
    token: "-",
    consent: true,
    fingerprint: shortlist(
      (
        await readiness(
          f.db,
          scope(cfg),
          f.clock(),
          await f.db.list("publisherRights"),
          true,
        )
      ).ready,
    ).fingerprint,
    confirmFive: true,
  };
  return { ...f, cfg, request };
}
test("simulation respects economy calls, permissions and fresh worker access without reservations", async () => {
  const f = await prepared();
  const review = (priv) =>
    plan(
      f.db,
      { scope: scope(f.cfg), policy: f.cfg.policy },
      { paid: false },
      true,
      "pilot",
      [],
      0,
      f.clock(),
      priv,
    );
  assert.deepEqual(
    (await review(true)).simulations.map((s) => s.fits),
    [true, true, false, false],
  );
  assert.equal((await review(false)).simulations, undefined);
  await assert.rejects(f.act(f.request, f.staff));
  await assert.rejects(f.act({ ...f.request, confirmFive: false }));
  await f.db.patch("spendPolicy", "director", { news: true });
  await assert.rejects(f.act(f.request));
  assert.equal(await f.db.count("charges"), 0);
});
test("mock-only Luna benchmark pins five originals, stays off until separate fixture switch, and stops", async () => {
  const f = await prepared();
  await assert.rejects(
    f.act({ ...f.request, fingerprint: "stale" }),
    /confirm the current five/,
  );
  await f.act(f.request);
  await assert.rejects(f.act(f.request));
  assert.equal((await controls(f.db)).paid, false);
  await f.tick(f.cfg);
  assert.equal(await f.db.count("charges"), 0);
  await f.act({ action: "ai", value: true });
  let calls = 0;
  const send = async (_, o) => {
    calls++;
    assert.equal(JSON.parse(o.body).max_completion_tokens, 1792);
    return Response.json({
      usage: { prompt_tokens: 800, completion_tokens: 420 },
      choices: [
        {
          finish_reason: "stop",
          message: { content: JSON.stringify(response) },
        },
      ],
    });
  };
  for (let i = 0; i < 12; i++) await researchTick(f.db, f.cfg, send, f.clock);
  const v = await supervision(f.db, { scope: scope(f.cfg) }, f.clock());
  assert.equal(calls, 5);
  assert.equal(v.Pilot.state, "Limit reached");
  assert.equal(await f.db.count("fullResearch"), 5);
  assert.equal(await f.db.count("researchSegments"), 5);
  assert.deepEqual(v.benchmark, {
    metered: 5,
    held: 0,
    unknown: 0,
    input: 4000,
    output: 2100,
    cost: 1450,
    drafts: 5,
  });
  await f.act({ action: "ai", value: false });
});

import { evidenceLab } from "./project-fixture.mjs";
import { analysis } from "./news-analysis-fixture.mjs";
import { enqueueAnalysis, localTick } from "../backend/news-analysis.mjs";
import { storyDigest, analysisId } from "../backend/news-projects.mjs";
import { quality } from "../backend/research-quality.mjs";
test("offline sweep reuses only corroborated fields across models and hides revoked support", async () => {
  const f = await evidenceLab();
  await f.act({ action: "ai", value: false });
  const { reports } = await f.read();
  for (const r of reports)
    await f.rate(r, { documented: ["implementer", "stage"] });
  const s = await f.db.get("newsStories", reports[0].id);
  const { $id, $updatedAt, ...copy } = s;
  copy.url += "-copy";
  copy.digest = storyDigest(copy);
  const id = key(copy.url);
  await f.db.add("newsStories", id, copy);
  const newer = { ...copy, $id: id };
  await enqueueAnalysis(f.db, newer, f.clock());
  const cfg = {
    ...analysis,
    hosts: new Set(["one.example", "two.example"]),
    target: "en",
    policy: { ...analysis.policy, model: "gpt-6-luna" },
  };
  await localTick(f.db, cfg, {}, f.clock());
  const row = await f.db.get("newsAnalyses", analysisId(newer));
  assert.equal(row.state, "Reused");
  assert.equal(await f.db.count("charges"), 2);
  const reference = async () =>
    (await quality(f.db, f.staff, "Reused", null, f.clock())).items[0]
      .reference;
  assert.equal(
    (await reference()).english,
    "2026 · Implementation · Énergie Ltd",
  );
  const other = await f.db.get("newsStories", reports[1].id);
  await f.db.patch("newsSources", other.source, { state: "Suspended" });
  assert.equal(await reference(), undefined);
});

test("changed permission binding cannot silently replace a pinned article", async () => {
  const f = await prepared();
  await f.act(f.request);
  const [slot] = await f.db.list("benchmarkSlots");
  const check = await f.db.get("articleChecks", slot.job);
  await f.db.patch("articleChecks", slot.job, { revision: check.revision + 1 });
  await f.act({ action: "ai", value: true });
  await f.tick(f.cfg);
  assert.equal(await f.db.count("charges"), 0);
  assert.equal(await f.db.count("fullResearch"), 0);
});
test("uncertain benchmark usage retains its hold without replay and revoke blocks further dispatch", async () => {
  const f = await prepared();
  await f.act(f.request);
  await f.act({ action: "ai", value: true });
  let calls = 0;
  const tick = () =>
    researchTick(
      f.db,
      f.cfg,
      async () => {
        calls++;
        throw Error("unknown usage");
      },
      f.clock,
    );
  await tick();
  await tick();
  const run = await f.db.get("researchRuns", "Pilot");
  assert.equal(run.used, 1);
  await f.act({
    action: "newsStopRun",
    kind: "Pilot",
    token: run.token,
    consent: true,
  });
  await tick();
  assert.equal(calls, 1);
  assert.equal(await f.db.count("charges", { state: "Reserved" }), 1);
  assert.equal(await f.db.count("fullResearch", { state: "Interrupted" }), 1);
});
