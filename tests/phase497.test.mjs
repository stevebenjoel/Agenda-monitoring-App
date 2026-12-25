import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { reserve, settle, controls, key } from "../backend/spending.mjs";
import { effective, enabled, policy, modules } from "../backend/economy.mjs";
import { newsView } from "../backend/news.mjs";
const caps = {
  daily: 1e6,
  monthly: 15e6,
  calls: 100,
  perUser: 1e6,
  perRun: 50000,
  ceiling: 9000,
  model: "qwen/test",
};
const view = (f, query = "", actor = f.admin) =>
  newsView(
    f.db,
    actor,
    new URLSearchParams("view=expenditure" + query),
    f.clock(),
  );
const grant = async (f, x) =>
  f.act({ consent: true, revision: (await policy(f.db)).revision, ...x });
const pay = (f, value) => f.act({ action: "ai", value });
const attempt = (f, id, module = "news", p = caps, translation = false) =>
  f.db.transaction((t) =>
    reserve(
      t,
      { $id: id, actor: "news-desk" },
      f.clock(),
      p,
      {},
      {
        module,
        translation,
        story: { country: "NGA", url: "https://example.org/story?secret=test" },
      },
    ),
  );
const result = (f, id, valid, truncated = false) =>
  f.db.transaction((t) =>
    settle(
      t,
      id,
      { cost: 123, input: 8, output: 4, truncated },
      "worker",
      false,
      valid,
    ),
  );
test("clean upgrade denies AI across all modules, fails closed on stale changes and separates master consent", async () => {
  const f = fixture();
  await f.db.remove("spendPolicy", "director");
  assert.equal((await controls(f.db)).paid, false);
  for (const module of modules)
    assert.equal(await enabled(f.db, module), false);
  assert.equal((await policy(f.db)).economy, true);
  const x = {
    action: "costSwitch",
    module: "research",
    value: true,
    revision: 0,
    consent: true,
  };
  await assert.rejects(f.act(x, f.staff));
  await assert.rejects(f.act({ ...x, consent: false }));
  await f.act(x);
  await assert.rejects(f.act(x));
  assert.equal(await attempt(f, "a", "research"), "AI disabled");
  await pay(f, true);
  await assert.rejects(grant(f, { ...x, module: "news", revision: 1 }));
  assert.equal(await attempt(f, "a", "news"), "Module disabled");
  assert.equal(
    await attempt(f, "a", "research", caps, true),
    "Module disabled",
  );
  assert.equal(await attempt(f, "a", "research"), "Reserved");
  assert.equal(await f.db.count("charges"), 1);
});
test("economy never raises limits or discards pre-existing holds", async () => {
  const f = fixture();
  const p = effective({ ...caps, calls: 5 }, { economy: true });
  assert.deepEqual(
    [p.daily, p.monthly, p.perRun, p.perUser, p.calls],
    [200000, 3000000, 10000, 100000, 5],
  );
  await pay(f, true);
  await attempt(f, "prior");
  await grant(f, { action: "costSwitch", module: "economy", value: true });
  assert.equal(
    await attempt(f, "big", "reports", { ...caps, ceiling: 10001 }),
    "Budget exhausted",
  );
  assert.equal((await view(f)).reserved, 9000);
  await assert.rejects(
    grant(f, { action: "costSwitch", module: "economy", value: false }),
  );
});
test("one bounded excerpt release survives concurrent dispatch with no replay or refill", async () => {
  const f = fixture();
  const release = (count) => grant(f, { action: "costRelease", count });
  await release(0);
  await assert.rejects(release(21));
  await release(1);
  await assert.rejects(release(1));
  await pay(f, true);
  assert.deepEqual(await Promise.all([attempt(f, "a"), attempt(f, "b")]), [
    "Reserved",
    "Module disabled",
  ]);
  assert.equal(await attempt(f, "a"), "Already dispatched · never retry");
  assert.equal(await attempt(f, "c", "questions"), "Reserved");
  await pay(f, false);
  await release(1);
  f.advance(86400000);
  await pay(f, true);
  assert.equal(await attempt(f, "d"), "Module disabled");
});
for (const [label, pattern] of [
  ["consecutive", "RRR"],
  ["truncation", "TT"],
  ["rolling", "RAAARAAARAAARAAARAAA"],
])
  test(
    "quality stop " + label + " is durable and module-specific",
    async () => {
      const f = fixture();
      await pay(f, true);
      for (const [i, c] of [...pattern].entries()) {
        assert.equal(await attempt(f, String(i), "reports"), "Reserved");
        await result(f, String(i), c === "A", c === "T");
      }
      assert.equal(await attempt(f, "new", "reports"), "Module disabled");
      assert.equal(await enabled(f.db, "news"), true);
      const reset = { action: "costReset", module: "reports" };
      await assert.rejects(grant(f, reset));
      await pay(f, false);
      await grant(f, reset);
      assert.equal(await enabled(f.db, "reports"), true);
      assert.equal((await controls(f.db)).paid, false);
      assert.equal(await f.db.count("charges"), pattern.length);
    },
  );
test("private ledger attributes costs, estimates, tokens and separate Tavily attempts without leaking text", async () => {
  const f = fixture();
  await pay(f, true);
  await attempt(f, "a", "news", caps, true);
  await result(f, "a", true);
  await attempt(f, "b", "research");
  await f.db.add("usage", key("tavily", "2026-12", "tavily-monthly"), {
    period: "2026-12",
    service: "tavily-monthly",
    spent: 4,
    reserved: 0,
  });
  await assert.rejects(view(f, "", f.staff));
  await assert.rejects(view(f, "&month=2026-13"));
  const v = await view(f, "", { permissions: ["audit"] });
  assert.equal(v.spent, 123);
  assert.equal(v.searches, 4);
  assert.equal(v.reserved, 9000);
  assert.equal(v.forecast, 191);
  const a = v.entries.find((e) => e.id === "a");
  assert.deepEqual(
    [a.host, a.country, a.translation, a.module, a.input, a.output, a.basis],
    ["example.org", "NGA", true, "news", 8, 4, "Token estimate"],
  );
  assert.doesNotMatch(JSON.stringify(v), /secret=test/);
});
test("historical billing comparisons are additive, paginated, closed-month only and never settle a hold", async () => {
  const f = fixture();
  for (let i = 0; i < 101; i++)
    await f.db.add("charges", key("historic", i), {
      day: "2026-11-03",
      provider: "qwen/test",
      actor: "news-desk",
      state: "Reserved",
      cost: 0,
      ceiling: 7,
      inputTokens: 0,
      outputTokens: 0,
    });
  const bill = {
    action: "costBill",
    month: "2026-11",
    vendor: "OpenRouter",
    amount: 9831,
    reference: "NOV-123",
  };
  await assert.rejects(grant(f, { ...bill, month: "2026-12" }));
  await assert.rejects(grant(f, { ...bill, amount: -1 }));
  await grant(f, bill);
  await assert.rejects(grant(f, bill));
  const v = await view(f, "&month=2026-11");
  assert.equal(v.entries.length, 100);
  assert.equal(
    (await view(f, "&month=2026-11&after=" + v.next)).entries.length,
    1,
  );
  assert.equal(v.entries[0].basis, "Historical");
  assert.equal(v.bills[0].amount, 9831);
  assert.equal(await f.db.count("charges", { state: "Reserved" }), 101);
});

test("Tavily switch blocks the search before the attempt counter advances", async () => {
  const f = fixture();
  const { tavilyTick } = await import("../backend/tavily.mjs");
  await grant(f, { action: "costSwitch", module: "tavily", value: false });
  let calls = 0;
  await tavilyTick(
    f.db,
    { secret: "local" },
    null,
    async () => {
      calls++;
      return Response.json({ results: [] });
    },
    f.clock(),
  );
  assert.equal(calls, 0);
  assert.equal((await view(f)).searchesToday, 0);
  assert.equal((await controls(f.db)).paused, false);
});
test("verified lead attribution reflects revocation without changing the historical charge", async () => {
  const f = fixture();
  await pay(f, true);
  await attempt(f, "job", "research");
  await result(f, "job", true);
  await f.db.remove("spendTags", "job");
  await f.db.add("fullResearch", "job", {
    story: "story",
    digest: "digest",
    batch: "Pilot",
    state: "Draft",
    actor: "news-desk",
    attempts: 1,
    wake: "-",
    lease: "-",
    reason: "-",
    url: "https://example.org/a",
    sourceHash: "hash",
    acquired: "-",
    model: "model",
    body: "private body",
    lead: "lead",
  });
  await f.db.add("leads", "lead", {
    mission: "job",
    actor: "admin",
    scope: "-",
    state: "Verified",
    url: "https://example.org/a",
    digest: "hash",
    body: "private lead",
    reviewer: "other",
    note: "-",
    found: "-",
  });
  const first = await view(f);
  assert.equal(first.entries[0].verified, true);
  assert.equal(first.entries[0].host, "example.org");
  assert.doesNotMatch(JSON.stringify(first), /private/);
  await f.db.patch("leads", "lead", { state: "Revoked" });
  const last = await view(f);
  assert.equal(last.entries[0].verified, false);
  assert.equal(last.spent, first.spent);
});
