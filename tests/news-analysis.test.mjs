import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { newsTick, newsView } from "../backend/news.mjs";
import {
  backlogTick,
  readingLanguage,
  analysisSettings,
  analysisTick,
  extract,
} from "../backend/news-analysis.mjs";
import {
  news,
  settings,
  env,
  analysis,
  answer,
  result,
} from "./news-analysis-fixture.mjs";
import { controls } from "../backend/spending.mjs";
async function setup() {
  const f = fixture();
  await f.act({
    action: "newsRegister",
    kind: "Feed",
    name: "Example press",
    country: "SEN",
    url: "https://press.example/feed",
  });
  const [s] = await f.db.list("newsSources");
  await f.act({
    action: "newsApprove",
    id: s.$id,
    state: s.state,
    language: "French",
    rights: "Approved excerpt",
    consent: true,
  });
  const inbox = async () =>
    (
      await newsView(
        f.db,
        f.staff,
        new URLSearchParams("view=stories"),
        f.clock(),
      )
    ).rows[0];
  const suspend = () =>
    f.act({ action: "newsSuspend", state: "Active", id: s.$id });
  const enable = () => f.act({ action: "ai", value: true });
  return { ...f, inbox, suspend, enable };
}
test("historical analysis is explicit, metered, translated by country and never replays completed stories", async () => {
  const f = await setup();
  await newsTick(f.db, news, f.clock());
  const cfg = analysisSettings(
    { ...env, ARD_NEWS_BACKLOG: "true", ARD_NEWS_TRANSLATION: "auto" },
    settings,
    news,
  );
  assert.deepEqual(
    ["SEN", "EGY", "TZA", "AGO", "GHA"].map((c) => readingLanguage(c, "auto")),
    ["fr", "ar", "sw", "pt", "en"],
  );
  await backlogTick(f.db, cfg, f.clock());
  assert.equal(await f.db.count("newsAnalyses"), 0);
  await f.enable();
  f.advance(61000);
  await Promise.all([
    backlogTick(f.db, cfg, f.clock()),
    backlogTick(f.db, { ...cfg, backlog: { next: 0 } }, f.clock()),
  ]);
  assert.equal(await f.db.count("newsAnalyses"), 1);
  await analysisTick(
    f.db,
    cfg,
    async () =>
      answer({
        ...result,
        translation:
          "Projet solaire au Sénégal. Énergie locale a installé 12 panneaux à Dakar pour 30 familles.",
      }),
    f.clock,
  );
  const record = await f.inbox();
  assert.equal(record.analysis.draft.target, "fr");
  f.advance(7 * 3600000);
  await backlogTick(f.db, cfg, f.clock());
  assert.equal(await f.db.count("newsAnalyses"), 1);
});
test("language settings preserve original numeric claims across all five translation targets", async () => {
  const f = await setup();
  await newsTick(f.db, news, f.clock());
  const story = await f.inbox();
  const variants = {
    en: result.english,
    fr: story.title + ". " + story.summary,
    ar: result.translation.replace("12", "١٢").replace("30", "٣٠"),
    pt: "Projeto solar no Senegal. Énergie locale instalou 12 painéis em Dakar para 30 famílias.",
    sw: "Mradi wa nishati ya jua nchini Senegal. Énergie locale imeweka paneli 12 mjini Dakar kwa ajili ya familia 30.",
  };
  for (const [target, translation] of Object.entries(variants)) {
    const cfg = analysisSettings(
      { ...env, ARD_NEWS_TRANSLATION: target },
      settings,
      news,
    );
    const draft = extract(story, { ...result, translation }, cfg.target);
    assert.equal(draft.translation, translation);
    assert.equal(draft.goals[0].title, "Climate resilience and sustainability");
  }
});
test("news AI requires explicitly approved hosts and a sufficient independent reservation", () => {
  assert.equal(analysisSettings({}, settings, news), null);
  for (const override of [
    { ARD_NEWS_AI_HOSTS: "" },
    { ARD_NEWS_AI_HOSTS: "outside.example" },
    { ARD_NEWS_TRANSLATION: "invalid" },
  ])
    assert.throws(() =>
      analysisSettings({ ...env, ...override }, settings, news),
    );
  assert.throws(() => analysisSettings(env, null, news));
  assert.throws(() =>
    analysisSettings(
      env,
      { policy: { ...settings.policy, perRun: 12287 } },
      news,
    ),
  );
  assert.equal(analysis.policy.ceiling, 12288);
});
test("director translates a French feed, extracts literal claims and maps Agenda goals without verifying evidence", async () => {
  const f = await setup();
  let requests = [];
  const worker = f.run({
    news,
    analysis,
    send: async (url, opts) => {
      requests.push(JSON.parse(opts.body));
      return answer();
    },
  });
  await worker.tick();
  assert.equal((await f.inbox()).analysis.state, "Queued");
  assert.equal(requests.length, 0);
  await f.enable();
  await worker.tick();
  await worker.tick();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].max_tokens, 1664);
  assert.deepEqual(Object.keys(JSON.parse(requests[0].messages[1].content)), [
    "headline",
    "excerpt",
  ]);
  const { draft, state } = (await f.inbox()).analysis;
  assert.equal(state, "Draft");
  assert.equal(draft.target, "ar");
  assert.equal(draft.translation, result.translation);
  assert.equal(draft.facts.output[0], "12 panneaux");
  assert.equal(draft.goals[0].aspiration, 1);
  assert.equal(draft.goals[0].id, 7);
  assert.ok(draft.goals[0].matches.includes("solar"));
  assert.equal((await f.db.list("charges"))[0].cost, 1540);
  assert.equal(await f.db.count("evidence"), 0);
  assert.equal(await f.db.count("scorecards"), 0);
  await f.suspend();
  assert.equal((await f.inbox()).analysis, null);
});
test("manual backfill is admin only, digest-bound, idempotent and guarded by the pause and cost limits", async () => {
  const f = await setup();
  await newsTick(f.db, news, f.clock());
  const s = await f.inbox(),
    x = { action: "newsAnalyse", id: s.id, digest: s.digest, consent: true };
  await assert.rejects(f.act(x, f.staff));
  await assert.rejects(f.act({ ...x, digest: "wrong" }));
  await f.act(x);
  await assert.rejects(f.act(x));
  await f.enable();
  await f.act({ action: "pauseAll", value: true });
  await analysisTick(f.db, analysis, assert.fail, f.clock);
  assert.equal(await f.db.count("charges"), 0);
  await f.act({ action: "pauseAll", value: false });
  await analysisTick(
    f.db,
    { ...analysis, policy: { ...analysis.policy, daily: 100 } },
    assert.fail,
    f.clock,
  );
  assert.equal((await f.inbox()).analysis.reason, "Budget exhausted");
  assert.equal(await f.db.count("charges"), 0);
});
test("model cannot invent quantities, unsupported quotes, fields or framework IDs", async () => {
  const f = await setup();
  await newsTick(f.db, news, f.clock());
  const s = await f.inbox();
  for (const change of [
    { english: "12 solar panels for 31 families" },
    { translation: "30" },
    { facts: { beneficiaries: ["40 familles"] } },
    { facts: { output: ["2 panneaux"] } },
    { stageQuote: "completed" },
    { goals: [{ id: 21, quote: "Dakar" }] },
    { goals: [{ id: 1, quote: "invented" }] },
    { score: 99 },
    { category: "Other" },
    { facts: { president: ["Dakar"] } },
  ])
    assert.throws(() => extract(s, { ...result, ...change }, "ar"));
  const mapped = extract(
    s,
    {
      ...result,
      english: "Renewable solar project, 12 panels for 30 families.",
      goals: [],
    },
    "en",
  );
  assert.equal(mapped.goals[0].id, 7);
  const ambiguous = extract(
    s,
    {
      ...result,
      category: "Other",
      stage: "Unknown",
      stageQuote: "",
      facts: {},
      goals: [],
    },
    "en",
  );
  assert.deepEqual(ambiguous.goals, []);
});
test("concurrent workers never re-dispatch on unknown usage, and administrator can reconcile", async () => {
  const f = await setup();
  await f.enable();
  await newsTick(f.db, news, f.clock(), analysis);
  let count = 0;
  const run = () =>
    analysisTick(
      f.db,
      analysis,
      async () => {
        count++;
        throw Error("provider failure");
      },
      f.clock,
    );
  await Promise.all([run(), run()]);
  await run();
  assert.equal(count, 1);
  const [c] = await f.db.list("charges");
  assert.equal(c.state, "Reserved");
  await f.act({
    action: "reconcile",
    id: c.$id,
    reference: "receipt-123",
    amount: 850,
    consent: true,
  });
  assert.equal((await f.db.get("charges", c.$id)).state, "Reconciled");
});
test("malformed content is metered, overrun stops AI and withdrawals discard in-flight drafts", async () => {
  for (const mode of ["invalid", "overrun", "withdraw"]) {
    const f = await setup();
    await f.enable();
    await newsTick(f.db, news, f.clock(), analysis);
    await analysisTick(
      f.db,
      analysis,
      async () => {
        if (mode === "withdraw") await f.suspend();
        return answer(
          mode === "invalid" ? {} : result,
          mode === "overrun" ? 2049 : 120,
        );
      },
      f.clock,
    );
    const [job] = await f.db.list("newsAnalyses");
    assert.equal(job.body, "-");
    assert.equal(job.state, mode === "withdraw" ? "Blocked" : "Rejected");
    assert.equal((await controls(f.db)).paid, mode !== "overrun");
    assert.equal(
      (await f.db.list("charges"))[0].state,
      mode === "overrun" ? "Overrun" : "Metered",
    );
  }
});
test("corrections hide previous analysis and queue only the new revision", async () => {
  const f = await setup();
  await f.enable();
  await newsTick(f.db, news, f.clock(), analysis);
  await analysisTick(f.db, analysis, async () => answer(), f.clock);
  const before = await f.inbox();
  f.advance(3600000);
  await newsTick(
    f.db,
    {
      ...news,
      read: async () => ({
        body: (await news.read()).body.replace("12", "14"),
      }),
    },
    f.clock(),
    analysis,
  );
  const after = await f.inbox();
  assert.notEqual(before.analysis.id, after.analysis.id);
  assert.equal(after.analysis.state, "Queued");
  assert.equal(after.analysis.draft, null);
  assert.equal(await f.db.count("newsStories"), 1);
});
