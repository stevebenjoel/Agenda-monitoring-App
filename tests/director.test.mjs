import test from "node:test";
import assert from "node:assert/strict";
import { fixture, ticks } from "./hosted-fixture.mjs";
import { limits, windows, iso } from "../backend/spending.mjs";
import { hosted } from "../backend/worker.mjs";
const env = {
  ARD_AI_ENABLED: "true",
  ARD_AI_ENDPOINT: "https://inference.example/chat",
  ARD_AI_KEY: "fixture",
  ARD_AI_MODEL: "test-model",
  ARD_INPUT_USD_PER_MILLION: "1",
  ARD_OUTPUT_USD_PER_MILLION: "2",
  ARD_DAILY_MICRO_USD: "15000",
  ARD_MONTHLY_MICRO_USD: "18000",
  ARD_USER_DAILY_MICRO_USD: "8000",
  ARD_DAILY_CALLS: "3",
  ARD_MISSION_MICRO_USD: "5000",
};
const settings = limits(env);
test("fractional prices round up and UTC budget windows reset independently", async () => {
  const f = fixture();
  await f.act(allow);
  const cfg = limits({
    ...env,
    ARD_INPUT_USD_PER_MILLION: "0.1",
    ARD_MONTHLY_MICRO_USD: "1100",
    ARD_DAILY_CALLS: "1",
  });
  assert.equal(cfg.policy.ceiling, 922);
  const worker = f.run({
    settings: cfg,
    send: async () => answer(suggestion, 151),
  });
  async function ask(id) {
    await f.request(id, { ai: true });
    await ticks(worker);
    return (await f.view()).jobs[0].cp.ai;
  }
  assert.equal(await ask("one"), "Applied");
  assert.equal((await f.view()).budgets[0].spent, 116);
  assert.equal(await ask("twice"), "Budget exhausted");
  f.advance(86400000);
  assert.equal(await ask("two"), "Applied");
  f.advance(86400000);
  assert.equal(await ask("three"), "Budget exhausted");
  f.advance(14 * 86400000);
  assert.equal(await ask("newmonth"), "Applied");
});
const allow = { action: "ai", value: true };
const suggestion = {
  priority: 1,
  refs: ["snapshot"],
  followup: "Which local records could independently confirm coverage?",
};
const answer = (r = suggestion, tokens = 150) =>
  Response.json({
    usage: { prompt_tokens: tokens, completion_tokens: 50 },
    choices: [{ message: { content: JSON.stringify(r) } }],
  });
test("disabled worker has no network, incomplete AI settings and excess per-run ceiling fail closed", () => {
  assert.equal(
    hosted({}, () => assert.fail()),
    null,
  );
  assert.equal(limits({}), null);
  assert.throws(() => limits({ ...env, ARD_MISSION_MICRO_USD: "1" }));
  assert.throws(() =>
    limits({ ...env, ARD_AI_ENDPOINT: "http://unsafe.example" }),
  );
  assert.throws(() => limits({ ...env, ARD_DAILY_CALLS: "" }));
});
test("staged investigation persists across worker replacement and needs independent review", async () => {
  const f = fixture();
  await f.request();
  await ticks(f.run(), 2);
  await ticks(f.run(), 3);
  const d = await f.view(),
    j = d.jobs[0];
  assert.equal(j.state, "Review required");
  assert.equal(j.cp.refs[0].value, 62.5);
  assert.equal(j.cp.refs[0].change, 7.1);
  assert.equal(j.cp.summary.verdict, "Single series");
  const review = { action: "review", id: j.id, note: "Verified cited series" };
  await assert.rejects(f.act(review, { ...f.staff, permissions: ["review"] }));
  await f.act(review);
  assert.equal((await f.view()).jobs[0].state, "Reviewed");
  f.advance(91000);
  assert.ok((await f.view()).agents.every((a) => a.status === "Stale"));
});
test("missing observations are never filled in, repeats coalesce and schedules can stop", async () => {
  const f = fixture();
  await f.request("seed", { days: 1, period: 2090 });
  const w = f.run();
  await ticks(w);
  assert.equal(
    (await f.view()).jobs[0].cp.summary.verdict,
    "Insufficient evidence",
  );
  f.advance(4 * 86400000);
  await Promise.all([w.tick(), f.run().tick()]);
  assert.equal(await f.db.count("jobs"), 2);
  const d = await f.view();
  assert.equal(d.schedules[0].nextRun, iso(f.clock() + 86400000));
  await f.act({ action: "schedule", id: "seed", value: false });
  f.advance(86400000);
  await w.tick();
  assert.equal(await f.db.count("jobs"), 2);
});
test("source revision conflict, registry approval and live source restrictions", async () => {
  const f = fixture();
  await f.db.add("sources", "source", {
    state: "Allowed",
    publisher: "Example publisher",
    digest: "a".repeat(64),
    url: "https://example.test/dataset",
  });
  await f.db.add("observations", "obs", {
    source: "source",
    period: 2024,
    metric: "EG.ELC.ACCS.ZS",
    country: "NGA",
    reading: 86,
    revision: 1,
  });
  await f.request("one", { external: true });
  await ticks(f.run({ send: () => assert.fail() }));
  assert.equal(
    (await f.view()).jobs[0].cp.summary.verdict,
    "Conflicting editions",
  );
  await f.request("two");
  await ticks(f.run(), 3);
  await f.db.patch("sources", "source", { state: "Revoked" });
  await ticks(f.run(), 2);
  assert.equal((await f.view()).jobs[0].cp.refs.length, 1);
});
test("scope checks, pause, retry backoff, failure, resume, revocation and deadline", async () => {
  const f = fixture();
  await f.request("job", { external: true });
  const worker = f.run({
    providers: ["World Bank"],
    send: async () => {
      throw Error("offline");
    },
  });
  await assert.rejects(f.act({ action: "pauseAll", value: true }, f.staff));
  await f.act({ action: "pauseAll", value: true });
  await worker.tick();
  assert.equal((await f.view()).jobs[0].stage, "Plan");
  await f.act({ action: "pauseAll", value: false });
  await ticks(worker, 4);
  assert.equal((await f.view()).jobs[0].state, "Retry");
  await worker.tick();
  assert.equal((await f.view()).jobs[0].retries, 1);
  for (let i = 0; i < 2; i++) {
    f.advance(30000);
    await worker.tick();
  }
  assert.equal((await f.view()).jobs[0].state, "Failed");
  await f.act({ action: "resume", id: "job" });
  await ticks(f.run(), 3);
  assert.equal((await f.view()).jobs[0].state, "Review required");
  await f.request("late");
  f.advance(3600001);
  await worker.tick();
  assert.equal((await f.view()).jobs[0].state, "Expired");
  await f.request("revoked");
  await f.db.patch("profiles", "author", { disabled: true });
  await worker.tick();
  assert.equal((await f.view()).jobs[0].state, "Blocked");
});
test("two workers cannot dispatch twice, inputs exclude private objectives, wrong citations still incur metered usage", async () => {
  const f = fixture();
  await f.act(allow);
  let calls = 0,
    request;
  const send = async (url, x) => {
    calls++;
    request = x.body;
    return answer({ ...suggestion, refs: ["invented"] });
  };
  await f.request("job", {
    ai: true,
    objective: "Electricity access for private group",
  });
  const a = f.run({ settings, send });
  await ticks(a, 4);
  await Promise.all([a.tick(), f.run({ settings, send }).tick()]);
  const d = await f.view();
  assert.equal(calls, 1);
  assert.doesNotMatch(request, /private group|author/);
  assert.equal(d.jobs[0].cp.ai, "Rejected output");
  assert.equal(d.budgets[0].spent, 250);
  assert.equal(d.budgets[0].reserved, 0);
  assert.equal(d.budgets[3].spent, 1);
});
test("failed dispatch retains reservation, denies excess spend and blocks self reconciliation", async () => {
  const f = fixture();
  await f.act(allow);
  let calls = 0;
  const worker = f.run({
    settings,
    send: async () => {
      calls++;
      throw Error("ambiguous delivery");
    },
  });
  await f.request("first", { ai: true });
  await ticks(worker);
  const budget = await windows(f.db, f.clock(), "author");
  assert.equal(budget[0].reserved, 4608);
  await f.request("second", { ai: true });
  await ticks(worker);
  assert.equal(calls, 1);
  assert.equal((await f.view()).jobs[0].cp.ai, "Budget exhausted");
  const x = { action: "reconcile", id: "first", amount: 600, consent: true };
  await assert.rejects(f.act(x, f.staff));
  await f.act(x);
  await assert.rejects(f.act(x));
  const d = await f.view();
  assert.equal(d.budgets[0].spent, 600);
  assert.equal(d.budgets[0].reserved, 0);
});
test("expired lease fences late completion, never replays an unconfirmed call", async () => {
  const f = fixture();
  await f.act(allow);
  await f.request("job", { ai: true });
  let release, started;
  const start = new Promise((resolve) => (started = resolve));
  const a = f.run({
    settings,
    send: async () => {
      started();
      return new Promise((resolve) => (release = resolve));
    },
  });
  await ticks(a, 4);
  const pending = a.tick();
  await start;
  f.advance(91000);
  await f.run({ settings, send: () => assert.fail() }).tick();
  release(answer());
  await pending;
  const d = await f.view();
  assert.match(d.jobs[0].cp.ai, /never retry/);
  assert.equal(d.history[0].state, "Metered");
  assert.equal(d.jobs[0].cp.suggestion, undefined);
});
test("token overrun trips the paid switch, valid suggestions preserve citations", async () => {
  const f = fixture();
  await f.act(allow);
  await f.request("one", { ai: true });
  await ticks(f.run({ settings, send: async () => answer() }));
  assert.deepEqual((await f.view()).jobs[0].cp.suggestion.refs, ["snapshot"]);
  await f.request("two", { ai: true });
  await ticks(f.run({ settings, send: async () => answer(suggestion, 4100) }));
  assert.equal((await f.view()).paid, false);
});
