import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { news, env as feeds, result } from "./news-analysis-fixture.mjs";
import { newsTick } from "../backend/news.mjs";
import { analysisSettings, analysisTick } from "../backend/news-analysis.mjs";
import { fullSettings } from "../backend/original.mjs";
import { limits, controls, reserve, completion } from "../backend/spending.mjs";
import { checkCredits, guarded } from "../backend/reliability.mjs";
import { receiptTick } from "../backend/receipts.mjs";
const env = {
  ARD_AI_ENABLED: "true",
  ARD_AI_PROVIDER: "openai",
  ARD_OPENAI_KEY: "private-test",
  ARD_DAILY_MICRO_USD: "1000000",
  ARD_MONTHLY_MICRO_USD: "15000000",
  ARD_USER_DAILY_MICRO_USD: "1000000",
  ARD_MISSION_MICRO_USD: "10000",
  ARD_DAILY_CALLS: "100",
};
const cfg = limits(env),
  analysis = analysisSettings(feeds, cfg, news);
const probe = async (url, opts) => {
  assert.equal(opts.headers.Authorization, "Bearer private-test");
  assert.equal(opts.redirect, "error");
  assert.equal(opts.method, "GET");
  assert.ok(url.startsWith("https://api.openai.com/v1/models/"));
  return Response.json({ id: url.split("/").pop() });
};
const enable = (f) => f.act({ action: "ai", value: true });
async function setup() {
  const f = fixture();
  await f.act({
    action: "newsRegister",
    kind: "Feed",
    name: "Test feed",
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
  await enable(f);
  await newsTick(f.db, news, f.clock(), analysis);
  const [job] = await f.db.list("newsAnalyses");

  await checkCredits(f.db, cfg, probe, f.clock());
  await enable(f);
  return {
    ...f,
    id: job.$id,
    runNews: (send) =>
      analysisTick(
        f.db,
        guarded({ ...analysis }, f.db, f.clock),
        send,
        f.clock,
      ),
  };
}
test("OpenAI pinned routes, separate credentials and default caps", () => {
  assert.equal(cfg.policy.ceiling, 538);
  assert.equal(analysis.policy.ceiling, 1844);
  assert.equal(
    fullSettings(
      { ARD_FULL_RESEARCH: "preview", ARD_ARTICLE_HOSTS: "press.example" },
      analysis,
    ).policy.ceiling,
    4536,
  );
  for (const patch of [
    { ARD_AI_PROVIDER: "auto" },
    { ARD_AI_ENDPOINT: "https://api.openai.com.example/v1" },
    { ARD_OPENAI_KEY: "" },
    { ARD_DAILY_MICRO_USD: "1000001" },
    { ARD_MONTHLY_MICRO_USD: "15000001" },
    { ARD_AI_MODEL: "other" },
    { ARD_OUTPUT_USD_PER_MILLION: "0.2" },
    { ARD_OPENAI_REPORT_MODEL: "gpt-6.2-sol" },
    { ARD_OPENROUTER_RECEIPT_KEY: env.ARD_OPENAI_KEY },
  ])
    assert.throws(() => limits({ ...env, ...patch }));
});
test("access cannot inherit authorization, stale access blocks calls, no secrets in worker health", async () => {
  const f = fixture();
  await enable(f);
  const worker = f.run({ settings: cfg, send: probe });
  await worker.tick();
  assert.equal((await controls(f.db)).paid, false);
  assert.equal((await f.db.get("aiHealth", "provider")).account, "-");
  assert.ok(!JSON.stringify(await f.view()).includes("private-test"));
  await enable(f);
  f.advance(120000);
  assert.equal(
    await reserve(f.db, { $id: "old", actor: "author" }, f.clock(), cfg.policy),
    "Provider unavailable",
  );
  await checkCredits(
    f.db,
    cfg,
    async () => new Response(null, { status: 403 }),
    f.clock(),
  );
  assert.equal((await controls(f.db)).paid, false);
});
test("Luna multilingual news is strictly structured, metered and held for review", async () => {
  const f = await setup();
  await f.runNews(async (url, o) => {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal(o.redirect, "error");
    const b = JSON.parse(o.body);
    assert.equal(b.model, "gpt-6-luna");
    assert.equal(b.store, false);
    assert.equal(b.reasoning_effort, "none");
    assert.equal(b.max_completion_tokens, 1664);
    assert.equal(b.response_format.json_schema.strict, true);
    for (const field of ["provider", "reasoning", "temperature", "max_tokens"])
      assert.ok(!(field in b));
    return Response.json({
      usage: { prompt_tokens: 900, completion_tokens: 320, cost: 0 },
      choices: [
        { finish_reason: "stop", message: { content: JSON.stringify(result) } },
      ],
    });
  });
  assert.equal((await f.db.get("newsAnalyses", f.id)).state, "Draft");
  assert.equal((await f.db.get("charges", f.id)).cost, 250);
});
test("quota failures stop spending, retain holds and never replay through fallback", async () => {
  const f = await setup();
  let calls = 0;
  const send = async () => {
    calls++;
    return Response.json(
      { error: { code: "insufficient_quota", message: "sensitive" } },
      { status: 429 },
    );
  };
  await f.runNews(send);
  f.advance(90000);
  await f.runNews(send);
  assert.equal(calls, 1);
  assert.equal((await controls(f.db)).paid, false);
  assert.equal((await f.db.get("charges", f.id)).state, "Reserved");
  assert.equal((await f.db.get("newsAnalyses", f.id)).state, "Interrupted");
  const [i] = await f.db.list("aiIncidents");
  assert.equal(i.category, "Insufficient quota");
  assert.ok(!JSON.stringify(i).includes("sensitive"));
  assert.equal(await f.db.count("aiRecovery"), 0);
});
test("report upgrades use explicit pricing, and truncated drafts cannot pass", async () => {
  for (const [report, price] of [
    ["gpt-6.2-sol", 28672],
    ["gpt-6.3-astra", 114688],
  ]) {
    const s = limits({
      ...env,
      ARD_OPENAI_REPORT_MODEL: report,
      ARD_MISSION_MICRO_USD: "120000",
    });
    assert.equal(s.policy.model, "gpt-6-luna");
    assert.equal(s.reportPolicy.ceiling, price);
    const r = await completion(
      [],
      { ...s, policy: s.reportPolicy },
      async (_, o) => {
        assert.equal(JSON.parse(o.body).model, report);
        return Response.json({
          usage: { prompt_tokens: 4096, completion_tokens: 2048 },
          choices: [{ finish_reason: "length", message: { content: "{}" } }],
        });
      },
    );
    assert.equal(r.meter.cost, price);
    assert.equal(r.content, undefined);
  }
});
test("legacy receipt lookup never forwards OpenAI credentials", async () => {
  const f = fixture();
  await f.db.add("providerReceipts", "old", {
    actor: "admin",
    checked: new Date(f.clock()).toISOString(),
    reason: "Waiting",
    amount: 0,
    state: "Pending",
    reference: "gen-123456",
    charge: "old",
  });
  await f.db.add("charges", "old", {
    state: "Reserved",
    provider: "qwen",
    actor: "news-desk",
    day: "2026-12-20",
    ceiling: 1000,
    cost: 0,
    inputTokens: 0,
    outputTokens: 0,
  });
  let calls = 0,
    auth,
    target;
  const send = async (url, o) => {
    calls++;
    auth = o.headers.Authorization;
    target = url;
    return new Response(null, { status: 404 });
  };
  await receiptTick(f.db, cfg, send, f.clock());
  assert.equal(calls, 0);
  await receiptTick(
    f.db,
    limits({ ...env, ARD_OPENROUTER_RECEIPT_KEY: "sk-or-test" }),
    send,
    f.clock(),
  );
  assert.equal(calls, 1);
  assert.equal(auth, "Bearer sk-or-test");
  assert.ok(target.startsWith("https://openrouter.ai/api/v1/generation?"));
  assert.equal((await f.db.get("charges", "old")).state, "Reserved");
});
