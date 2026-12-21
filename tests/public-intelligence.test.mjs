import test from "node:test";
import assert from "node:assert/strict";
import { lab } from "./impact-fixture.mjs";
import { fixture } from "./hosted-fixture.mjs";
import { publicRecords } from "../backend/public.mjs";
import {
  enqueueQuestion,
  answer,
  questionTick,
} from "../backend/questions.mjs";
import { briefData, interpret, renderBrief } from "../research/briefing.mjs";
const publisher = { account: "publisher", permissions: ["review"] };
test("publishing requires a separate reviewer and explicit release, without private fields", async () => {
  const f = await lab();
  const cmd = { action: "publishSource", id: f.anchor, consent: true };
  assert.deepEqual(await publicRecords(f.db), []);
  await assert.rejects(f.command(cmd, f.admin));
  await assert.rejects(f.command(cmd, { ...f.staff, permissions: ["review"] }));
  await assert.rejects(f.command({ ...cmd, consent: false }, publisher));
  await f.command(cmd, publisher);
  const [r] = await publicRecords(f.db);
  assert.equal(r.name, "Sample Energy Cooperative");
  assert.equal(r.evidence[0].year, 2024);
  assert.doesNotMatch(
    JSON.stringify(r),
    /"actor"|"reviewer"|"note"|"mission"|"body"|Confirmed source/,
  );
  await f.command({ action: "withdrawSource", id: f.anchor }, publisher);
  assert.deepEqual(await publicRecords(f.db), []);
  await f.command(cmd, publisher);
  await f.command({
    action: "evidence",
    id: f.anchor,
    decision: "Revoked",
    note: "Source withdrawn",
  });
  assert.deepEqual(await publicRecords(f.db), []);
});
const settings = {
  policy: {
    input: 1,
    output: 1,
    ceiling: 4352,
    daily: 10000,
    monthly: 10000,
    perRun: 5000,
    perUser: 10000,
    calls: 2,
    model: "test",
  },
};
import { registry } from "../backend/registry.mjs";
test("Interpret Results only sends a validated mode and public revision through metered AI", async () => {
  const f = fixture();
  await enable(f);
  const { code, revision } = await registry(null, "EG.ELC.ACCS.ZS");
  const s = {
    code,
    revision,
    lang: "en",
    places: ["NGA"],
    base: 2019,
    year: 2024,
    interpretation: 2,
  };
  await assert.rejects(
    request(f, { spec: { ...s, interpretation: "private instructions" } }),
  );
  const { id } = await request(f, {
    spec: { ...s, privateText: "private attachment" },
  });
  let body;
  await questionTick(
    f.db,
    settings,
    async (_, opts) => {
      body = opts.body;
      return output([{ row: 0, kind: "level" }]);
    },
    f.clock,
  );
  assert.match(body, /policy baselines/);
  assert.doesNotMatch(
    body + JSON.stringify(await f.db.get("questions", id)),
    /private attachment/,
  );
  assert.deepEqual((await answer(f.db, actor, id)).claims, [
    "NGA-EG.ELC.ACCS.ZS:level",
  ]);
});
const actor = { account: "author", verified: true };
const spec = interpret("Electricity in Nigeria 2019–2024", "en");
const request = (f, patch = {}) =>
  f.db.transaction((t) =>
    enqueueQuestion(t, actor, { consent: true, spec, ...patch }, f.clock()),
  );
const enable = async (f) => {
  await f.act({ action: "ai", value: true });
  await f.run({ settings }).heartbeat("Idle");
};
const output = (highlights) =>
  Response.json({
    usage: { prompt_tokens: 100, completion_tokens: 40 },
    choices: [{ message: { content: JSON.stringify({ highlights }) } }],
  });
test("model opt-in, strict scope, request isolation, metering and localized highlights", async () => {
  const f = fixture();
  await assert.rejects(request(f));
  await enable(f);
  await assert.rejects(request(f, { consent: false }));
  await assert.rejects(request(f, { spec: { ...spec, year: 2050 } }));
  const { id } = await request(f, { question: "do not store me" });
  await assert.rejects(request(f));
  await assert.rejects(answer(f.db, { ...actor, account: "someone" }, id));
  let calls = 0,
    body;
  const send = async (_, opts) => {
    calls++;
    body = opts.body;
    return output([{ row: 0, kind: "change" }]);
  };
  await Promise.all([
    questionTick(f.db, settings, send, f.clock),
    questionTick(f.db, settings, send, f.clock),
  ]);
  assert.equal(calls, 1);
  assert.doesNotMatch(
    body + JSON.stringify(await f.db.get("questions", id)),
    /do not store me/,
  );
  const result = await answer(f.db, actor, id);
  assert.deepEqual(result.claims, ["NGA-0:change"]);
  const data = { ...briefData(spec), claims: result.claims };
  assert.match(renderBrief(data, "fr").intro, /Variation/);
  assert.match(renderBrief(data, "ar").intro, /نيجيريا/);
  assert.equal((await f.db.get("charges", id)).cost, 140);
});
test("registry highlights are metered, revision-bound and limited to grounded references", async () => {
  const f = fixture();
  await enable(f);
  const { registry } = await import("../backend/registry.mjs");
  const { revision } = await registry(f.db, "SP.POP.TOTL");
  const spec = {
    code: "SP.POP.TOTL",
    places: ["NGA"],
    base: 2019,
    year: 2024,
    lang: "sw",
    revision,
  };
  await assert.rejects(
    request(f, { spec: { ...spec, revision: "0".repeat(64) } }),
  );
  const { id } = await request(f, { spec, question: "private input" });
  let body;
  await questionTick(
    f.db,
    settings,
    async (_, opts) => {
      body = opts.body;
      return output([{ row: 0, kind: "change" }]);
    },
    f.clock,
  );
  assert.match(body, /SP.POP.TOTL/);
  assert.doesNotMatch(body, /private input/);
  assert.deepEqual((await answer(f.db, actor, id)).claims, [
    "NGA-SP.POP.TOTL:change",
  ]);
  assert.equal((await f.db.get("charges", id)).cost, 140);
});
test("invalid model highlights and uncertain delivery retain grounded answers", async () => {
  const f = fixture();
  await enable(f);
  const { id } = await request(f);
  await questionTick(
    f.db,
    settings,
    async () => output([{ row: 6, kind: "invented" }]),
    f.clock,
  );
  assert.equal((await answer(f.db, actor, id)).state, "Fallback");
  f.advance(11000);
  const second = await request(f);
  await questionTick(
    f.db,
    settings,
    async () => {
      throw Error("timeout");
    },
    f.clock,
  );
  assert.equal((await f.db.get("charges", second.id)).state, "Reserved");
  await f.act({
    action: "reconcile",
    id: second.id,
    consent: true,
    amount: 20,
  });
  assert.equal((await f.db.get("charges", second.id)).state, "Reconciled");
});
test("disabled accounts and expired queued requests do not incur charges", async () => {
  for (const suspend of [true, false]) {
    const f = fixture();
    await enable(f);
    const { id } = await request(f);
    if (suspend)
      await f.db.patch("profiles", actor.account, { disabled: true });
    else f.advance(120001);
    await questionTick(f.db, settings, () => assert.fail(), f.clock);
    assert.equal((await answer(f.db, actor, id)).state, "Fallback");
    assert.equal(await f.db.count("charges"), 0);
  }
});
