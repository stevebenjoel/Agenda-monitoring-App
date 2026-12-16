import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../research/engine.mjs";
import { samples } from "../research/discovery.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const scope = {
  org: "org:NGA:ORG-1",
  project: "project:NGA:PRJ-1",
  period: 2026,
};
const note = "Reviewed fictional evidence and limitations";
const doc = {
  op: "document",
  desk: "Analyst",
  date: "2026-01-01",
  description: "Verified fictional output records",
  consent: true,
  actual: 80,
  target: 100,
  baseline: 0,
  locator: "Independent audit table 2",
};
const feedback = {
  op: "submit",
  desk: "Citizen",
  type: "Observation",
  date: "2026-01-01",
  description: "Fictional community lead",
  consent: true,
  attachment: "Example plain text",
};
const rule = {
  op: "method",
  desk: "Analyst",
  weights: [30, 20, 15, 15, 10, 10],
  rationale: note,
  excludeScale: false,
  scope: "Rural broadband rollout",
};
const form = {
  op: "generate",
  desk: "Analyst",
  lang: "en",
  audience: "Institution",
};
function setup(opts = {}, path = ":memory:") {
  const store = openStore(path, {
    clock: () => Date.UTC(2026, 11, 16),
    ...opts,
  });
  store.discover();
  const act = (p) => store.participation.command({ ...scope, ...p });
  const view = () => act({ op: "view" });
  async function freeze(opts = {}) {
    const id = await act({ ...rule, ...opts });
    await act({ op: "freeze", desk: "Panel", note, id });
  }
  async function verify(criterion, patch = {}) {
    const id = await act({ ...doc, criterion, ...patch });
    await act({ op: "verify", desk: "Verifier", independent: true, id, note });
    return id;
  }
  const identify = () =>
    store.intelligence.command({ op: "review", id: scope.org, reason: note });
  return { store, act, view, freeze, verify, identify };
}
test("no score for drafts, provisional identity, missing evidence or conflicts", async () => {
  const { view, act, freeze, verify, identify, store } = setup();
  await assert.rejects(act({ ...rule, weights: [50, 20, 15, 15, 10, 10] }));
  await assert.rejects(
    act({ ...rule, scope: "All sectors", excludeScale: true }),
  );
  await act(rule);
  assert.equal((await view()).card.rule, null);
  await freeze();
  for (let i = 0; i < 6; i++) await verify(i);
  assert.equal((await view()).card.score, null);
  identify();
  assert.equal((await view()).card.score, 80);
  const conflict = await verify(2, { actual: 55 });
  assert.equal((await view()).card.score, null);
  await act({ op: "revoke", id: conflict, desk: "Verifier", note });
  assert.equal((await view()).card.score, 80);
  for (const source of samples.slice(1))
    store.intelligence.command({ op: "allow", id: source.url, reason: note });
  assert.equal((await view()).card.score, null);
});
test("weighted formula, capped outcomes, freeze, reproducible snapshot and stale dependencies", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "impact-")), "store.db");
  const { view, freeze, verify, act, identify, store } = setup({}, path);
  identify();
  await freeze({ excludeScale: true });
  const id = await verify(0, { baseline: 50, actual: 125 });
  for (let i = 1; i < 5; i++) await verify(i);
  const card = (await view()).card;
  assert.equal(card.score, 86.67);
  assert.equal(card.denominator, 90);
  assert.equal(card.rows[0].value, 100);
  assert.equal(card.rows[5].state, "Excluded");
  const save = {
    op: "issue",
    desk: "Panel",
    hash: card.hash,
    independent: true,
    note,
  };
  await assert.rejects(act({ ...save, independent: false }));
  await act(save);
  await assert.rejects(act(save));
  store.close();
  const next = setup({}, path);
  assert.equal((await next.view()).card.hash, card.hash);
  assert.equal((await next.view()).cards[0].stale, false);
  await next.act({ op: "revoke", id, desk: "Verifier", note });
  const state = await next.view();
  assert.equal(state.cards[0].stale, true);
  assert.equal(state.cards[0].score, 86.67);
  assert.equal(state.card.score, null);
  await assert.rejects(next.act(save));
  next.store.close();
});
test("only independently reviewed documents count, no cross-period or self-report credit", async () => {
  const { act, view, freeze, identify } = setup();
  await freeze();
  identify();
  for (const change of [
    { consent: false },
    { date: "2025-01-01" },
    { attachment: "<script>" },
    { attachment: "x".repeat(8200) },
    { description: "Contact me at foo@example.org" },
    { attachment: "binary\u0000data" },
    { type: "Document" },
  ])
    await assert.rejects(act({ ...feedback, ...change }));
  const id = await act({
    ...feedback,
    measure: { criterion: 0 },
    status: "Verified",
  });
  await assert.rejects(act(feedback));
  await assert.rejects(
    act({ op: "verify", desk: "Verifier", id, note, independent: true }),
  );
  await act({ op: "reject", desk: "Verifier", id, note });
  await act({ op: "appeal", desk: "Citizen", id, note });
  await act({ op: "accept", desk: "Verifier", id, note });
  assert.equal((await view()).card.weightCovered, 0);
  const evidence = await act({ ...doc, criterion: 1 });
  await assert.rejects(
    act({
      op: "verify",
      desk: "Analyst",
      id: evidence,
      note,
      independent: true,
    }),
  );
  await assert.rejects(
    act({ op: "verify", desk: "Verifier", id: evidence, note }),
  );
  assert.equal((await view()).card.weightCovered, 0);
  await act({
    op: "verify",
    desk: "Verifier",
    id: evidence,
    note,
    independent: true,
  });
  assert.equal((await view()).card.weightCovered, 20);
  assert.equal((await act({ op: "view", period: 2025 })).card.weightCovered, 0);
});
test("questionnaires follow gaps, preserve revisions and enforce consent, conditional fields, expiry and one response", async () => {
  let time = Date.UTC(2026, 11, 16);
  const { act, view, verify } = setup({ clock: () => time });
  await verify(4);
  const original = await act({ ...form, lang: "ar", audience: "Community" });
  const { fields } = (await view()).forms[0];
  assert.ok(!fields.some((f) => f.key === 4));
  assert.match(fields[0].question, /\p{Script=Arabic}/u);
  const id = await act({
    op: "edit",
    desk: "Analyst",
    id: original,
    questions: fields.map((f) => f.question),
  });
  await assert.rejects(
    act({ op: "approve", desk: "Panel", id: original, note }),
  );
  const reply = {
    op: "respond",
    desk: "Citizen",
    id,
    consent: true,
    answers: Object.fromEntries(
      fields.map((f) => [
        f.key,
        f.key === 6 ? "yes" : f.key === 2 ? "30" : "Example",
      ]),
    ),
  };
  await assert.rejects(act(reply));
  await act({ op: "approve", desk: "Panel", id, note });
  await assert.rejects(act({ ...reply, consent: false }));
  await assert.rejects(
    act({ ...reply, answers: { ...reply.answers, 6: "no" } }),
  );
  const both = await Promise.allSettled([act(reply), act(reply)]);
  assert.equal(both.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await view()).items.at(-1).status, "Pending");
  const second = await act(form);
  await act({ op: "approve", desk: "Panel", id: second, note });
  time += 7 * 86400000;
  await assert.rejects(act({ ...reply, id: second }));
});
test("AI receives only approved question prompts and fails safely against invalid output", async () => {
  let calls = 0;
  const { act, view, store } = setup({
    model: "test",
    send: async (url, req) => {
      const prompt = JSON.parse(JSON.parse(req.body).prompt);
      assert.deepEqual(Object.keys(prompt), [
        "language",
        "audience",
        "topic",
        "gaps",
      ]);
      calls++;
      return Response.json({
        done: true,
        response: JSON.stringify({
          questions: prompt.gaps.map((x) =>
            calls === 1 ? x.question : "What is your phone number?",
          ),
        }),
      });
    },
  });
  await act({ ...form, ai: true });
  await act({ ...form, ai: true });
  assert.equal((await view()).forms[0].mode, "Local AI");
  assert.equal((await view()).forms[1].mode, "Fallback");
  assert.equal(store.capabilities().remaining, 8);
});
