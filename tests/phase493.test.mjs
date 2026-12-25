import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { news, analysis, answer } from "./news-analysis-fixture.mjs";
import { analysisTick } from "../backend/news-analysis.mjs";
import { newsTick } from "../backend/news.mjs";
import { receiptTick } from "../backend/receipts.mjs";
import {
  controls,
  limits,
  completion,
  reserve,
  windows,
} from "../backend/spending.mjs";
import {
  deploymentTick,
  checkCredits,
  guarded,
  observe,
} from "../backend/reliability.mjs";
import { build } from "../backend/worker-build.mjs";
const env = {
  ARD_AI_ENABLED: "true",
  ARD_AI_ENDPOINT: "https://openrouter.ai/api/v1/chat/completions",
  ARD_AI_KEY: "fake-secret",
  ARD_AI_MODEL: "model",
  ARD_DAILY_MICRO_USD: "100000",
  ARD_MONTHLY_MICRO_USD: "200000",
  ARD_USER_DAILY_MICRO_USD: "100000",
  ARD_MISSION_MICRO_USD: "5000",
  ARD_DAILY_CALLS: "10",
  ARD_INPUT_USD_PER_MILLION: "1",
  ARD_OUTPUT_USD_PER_MILLION: "2",
};
const config = limits(env);
function credit(balance, remaining, limit = 50) {
  return async (url, opts) => {
    assert.equal(opts.method, "GET");
    assert.equal(opts.redirect, "error");
    assert.equal(opts.headers.Authorization, "Bearer fake-secret");
    assert.ok(
      [
        "https://openrouter.ai/api/v1/key",
        "https://openrouter.ai/api/v1/credits",
      ].includes(url),
    );
    return Response.json({
      data: url.endsWith("key")
        ? { limit, limit_remaining: remaining }
        : { total_credits: 5, total_usage: 5 - balance },
    });
  };
}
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
  const cfg = guarded({ ...analysis }, f.db, f.clock);
  return {
    ...f,
    id: job.$id,
    runNews: (send) => analysisTick(f.db, cfg, send, f.clock),
    job: () => f.db.get("newsAnalyses", job.$id),
    charge: () => f.db.get("charges", job.$id),
  };
}
test("account balance and key allowance are independent. Credit replenishment never restores authorization", async () => {
  for (const [balance, left, state] of [
    [-0.19, 39, "Insufficient account credit"],
    [4, 0, "Insufficient key allowance"],
  ]) {
    const f = fixture();
    await enable(f);
    const worker = f.run({ settings: config, send: credit(balance, left) });
    await worker.tick();
    assert.equal((await controls(f.db)).paid, false);
    assert.equal((await controls(f.db)).paused, false);
    assert.equal((await f.db.get("aiHealth", "provider")).state, state);
    assert.equal(await f.db.count("charges"), 0);
    f.advance(61000);
    await checkCredits(f.db, config, credit(2, null, null), f.clock());
    assert.equal((await controls(f.db)).paid, false);
    assert.equal((await f.db.get("aiHealth", "provider")).state, "Ready");
  }
});
test("unavailable, stale or insufficient credit blocks reservations. Checks never send a key to another service", async () => {
  const f = fixture();
  await enable(f);
  const spend = (id) =>
    f.db.transaction((t) =>
      reserve(t, { $id: id, actor: "news-desk" }, f.clock(), config.policy),
    );
  assert.equal(await spend("a"), "Provider unavailable");
  await checkCredits(
    f.db,
    { ...config, url: "https://openrouter.ai.example/api" },
    () => assert.fail(),
    f.clock(),
  );
  await checkCredits(
    f.db,
    config,
    async () => Response.json({ data: {} }),
    f.clock(),
  );
  assert.equal(await spend("a"), "Provider unavailable");
  await checkCredits(f.db, config, credit(0.006, 5), f.clock());
  assert.equal(await spend("a"), "Reserved");
  assert.equal(await spend("b"), "Provider unavailable");
  await checkCredits(f.db, config, credit(2, 5), f.clock());
  f.advance(120000);
  assert.equal(await spend("b"), "Provider unavailable");
  await checkCredits(
    f.db,
    config,
    async () => new Response("", { status: 403 }),
    f.clock(),
  );
  assert.equal((await controls(f.db)).paid, false);
});
test("timeout configuration is bounded by job leases and actual OpenRouter cost takes precedence", async () => {
  assert.equal(config.timeoutMs, 45000);
  for (const value of ["-1", "60001", "4999", "hi", "90000"])
    assert.throws(() => limits({ ...env, ARD_AI_TIMEOUT_MS: value }));
  const settings = limits({ ...env, ARD_AI_TIMEOUT_MS: "55000" });
  assert.equal(settings.timeoutMs, 55000);
  const res = await completion([], settings, async (url, o) => {
    assert.ok(o.signal);
    return Response.json({
      usage: { prompt_tokens: 4, completion_tokens: 2, cost: 0.0000511 },
    });
  });
  assert.equal(res.meter.cost, 52);
});
test("HTTP errors remain unconfirmed, sanitized, rate-limited and subject to the spending switch", async () => {
  for (const status of [401, 402, 403, 429, 500, 503]) {
    const f = await setup();
    const send = async () =>
      Response.json(
        { error: { message: "fake-secret" }, id: "gen-abc123" },
        { status, headers: { "Retry-After": "145" } },
      );
    await f.runNews(send);
    assert.equal((await f.job()).state, "Interrupted");
    assert.equal((await f.charge()).state, "Reserved");
    assert.equal(
      (await controls(f.db)).paid,
      ![401, 402, 403].includes(status),
    );
    const [record] = await f.db.list("aiIncidents");
    assert.equal(record.status, status);
    assert.equal(record.job, f.id);
    assert.equal((await f.db.get("providerReceipts", f.id)).state, "Pending");
    const health = await f.db.get("aiHealth", "provider");
    assert.ok(Date.parse(health.until) >= f.clock() + 145000);
    assert.doesNotMatch(JSON.stringify([record, health]), /fake-secret/);
    assert.equal((await f.view(f.staff)).incidents, undefined);
  }
});
test("three consecutive failures trip the circuit. A successful dispatch clears the streak", async () => {
  const f = fixture();
  await enable(f);
  const fail = () =>
    observe(
      f.db,
      analysis,
      { category: "Request timeout", elapsed: 20000, job: "news", status: 0 },
      f.clock(),
    );
  await fail();
  await fail();
  await observe(f.db, analysis, null, f.clock());
  await fail();
  assert.equal((await controls(f.db)).paid, true);
  await fail();
  await fail();
  assert.equal((await controls(f.db)).paid, false);
});
const dns = async () => {
  throw Object.assign(Error("hidden"), { cause: { code: "EAI_AGAIN" } });
};
const timeout = async () => {
  throw Object.assign(Error("hidden"), { name: "TimeoutError" });
};
test("known connection failures retry twice with increasing delays and fresh budget reservations", async () => {
  const f = await setup();
  for (const delay of [60000, 300000]) {
    await f.runNews(dns);
    assert.equal((await f.job()).state, "Queued");
    assert.equal(Date.parse((await f.job()).wake) - f.clock(), delay);
    assert.equal((await f.charge()).state, "RetryReady");
    assert.equal((await windows(f.db, f.clock(), "news-desk"))[0].reserved, 0);
    f.advance(delay - 1);
    await f.runNews(() => assert.fail("early dispatch"));
    f.advance(1);
  }
  await f.runNews(dns);
  assert.equal((await f.job()).state, "Blocked");
  assert.equal(await f.db.count("aiRecovery"), 2);
  assert.equal((await windows(f.db, f.clock(), "news-desk"))[3].spent, 3);
  assert.equal((await f.charge()).cost, 0);
});
test("uncertain usage never retries. Verified non-execution permits one new attempt with no duplicate settlement", async () => {
  const f = await setup();
  await f.runNews(timeout);
  const c = await f.charge();
  assert.match((await f.job()).reason, /timeout/);
  f.advance(360000);
  await f.runNews(() => assert.fail("ambiguous replay"));
  const command = {
    action: "reconcile",
    id: f.id,
    amount: 0,
    reference: "support-121",
    dispatched: c.$updatedAt,
    consent: true,
    recover: true,
    noGeneration: true,
  };
  for (const invalid of [
    { dispatched: "stale" },
    { noGeneration: false },
    { amount: 1 },
    { reference: "gen-123456" },
  ])
    await assert.rejects(f.act({ ...command, ...invalid }));
  await assert.rejects(f.act(command, f.staff));
  await f.act(command);
  await assert.rejects(f.act(command));
  assert.equal(await f.db.count("aiRecovery"), 1);
  f.advance(61000);
  let calls = 0;
  for (let i = 0; i < 2; i++)
    await f.runNews(async () => {
      calls++;
      return answer();
    });
  assert.equal(calls, 1);
  assert.equal((await f.job()).state, "Draft");
  assert.equal((await f.charge()).state, "Metered");
  const rows = await windows(f.db, f.clock(), "news-desk");
  assert.equal(rows[0].reserved, 0);
  assert.equal(rows[0].spent, (await f.charge()).cost);
  assert.equal(rows[3].spent, 2);
});
test("batch receipt lookup is atomic and exact receipts block recovery even for zero-cost generations", async () => {
  const f = await setup();
  await f.runNews(timeout);
  const command = {
    action: "newsBatchReceipts",
    pairs: f.id + ",gen-verified",
    consent: true,
  };
  await assert.rejects(f.act(command, f.staff));
  for (const extra of [
    command.pairs,
    "invalid,gen-1234",
    "a".repeat(36) + ",gen-another",
  ])
    await assert.rejects(
      f.act({ ...command, pairs: command.pairs + "\n" + extra }),
    );
  assert.equal(await f.db.count("providerReceipts"), 0);
  await f.act(command);
  const c = await f.charge();
  await receiptTick(
    f.db,
    config,
    async () =>
      Response.json({
        data: {
          id: "gen-verified",
          total_cost: 0,
          model: c.provider,
          created_at: c.$updatedAt,
        },
      }),
    f.clock(),
  );
  const x = {
    action: "reconcile",
    amount: 0,
    reference: "gen-verified",
    id: f.id,
    consent: true,
  };
  await assert.rejects(
    f.act({
      ...x,
      dispatched: c.$updatedAt,
      noGeneration: true,
      recover: true,
    }),
  );
  await f.act(x);
  assert.equal((await f.job()).state, "Interrupted");
  assert.equal((await f.charge()).state, "Reconciled");
});
test("web scan notifies active administrators once per deployment transition including stale and duplicate workers", async () => {
  const f = fixture();
  for (const [account, disabled] of [
    ["admin", false],
    ["disabled", true],
  ])
    await f.db.add("profiles", account, {
      role: "Administrator",
      disabled,
      removal: false,
    });
  const scan = () => deploymentTick(f.db, f.clock());
  await scan();
  await scan();
  assert.equal(await f.db.count("notifications"), 1);
  await f.run().heartbeat("Idle");
  await scan();
  assert.equal((await f.view()).deployment, "Matching");
  const [w] = await f.db.list("workers");
  await f.db.patch("workers", w.$id, { limits: "{}" });
  await scan();
  assert.equal((await f.view()).deployment, "Worker build unreported");
  await f.db.patch("workers", w.$id, {
    limits: JSON.stringify({ build: build + "x" }),
  });
  await scan();
  assert.match((await f.view()).deployment, /differ/);
  await f.run().heartbeat("Idle");
  await scan();
  assert.match((await f.view()).deployment, /Multiple/);
  f.advance(91000);
  await scan();
  assert.equal(await f.db.count("notifications", { account: "admin" }), 6);
  assert.equal(await f.db.count("notifications", { account: "author" }), 0);
});

test("staged worker deployment sends a single reminder and matching confirmation, with faults taking priority", async () => {
  const f = fixture();
  await f.db.add("profiles", "admin", {
    role: "Administrator",
    disabled: false,
    removal: false,
  });
  const worker = f.run();
  await worker.heartbeat("Idle");
  const [w] = await f.db.list("workers");
  const scan = () => deploymentTick(f.db, f.clock());
  await scan();
  await f.db.patch("workers", w.$id, {
    limits: JSON.stringify({ build: "49.6-b7206dbf6c46@7cf6e960810a" }),
  });
  await scan();
  await scan();
  const view = await f.view();
  assert.equal(view.deployment, "Worker deployment pending");
  assert.ok(view.deploymentReminder.includes(build));
  const notices = await f.db.list("notifications");
  assert.equal(notices.length, 1);
  assert.equal(notices[0].kind, "Deployment");
  assert.equal(notices[0].body, view.deploymentReminder);
  await worker.heartbeat("Idle", "-", true);
  await scan();
  assert.equal(
    (await f.db.list("notifications"))[0].title,
    "AU55 deployment complete",
  );
  await f.db.patch("workers", w.$id, {
    status: "Degraded",
    limits: JSON.stringify({ build: "49.6-b7206dbf6c46" }),
  });
  await scan();
  assert.equal((await f.view()).deployment, "Worker degraded");
  assert.equal((await f.db.list("notifications"))[0].kind, "Alert");
  assert.equal((await controls(f.db)).paid, false);
});
