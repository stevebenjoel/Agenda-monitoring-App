import test from "node:test";
import assert from "node:assert/strict";
import { fixture, ticks } from "./hosted-fixture.mjs";
import { feed, record } from "./catalogue-fixture.mjs";
import { impactAction, impactView } from "../backend/impact.mjs";
const editor = { account: "editor", verified: true, permissions: ["review"] };
const citizen = { account: "participant", verified: true, permissions: [] };
const visitor = { ...citizen, account: "visitor" };
const weights = [30, 20, 15, 15, 10, 10];
async function lab(extra = {}) {
  const f = fixture(),
    admin = { ...f.admin, verified: true },
    staff = { ...f.staff, verified: true };
  await f.request("one", { discovery: true });
  await ticks(f.run(feed([{ ...record, stage: "Completed" }])), 6);
  const anchor = (await f.view()).candidates[0].id;
  await f.act({
    action: "evidence",
    id: anchor,
    decision: "Verified",
    note: "Confirmed source",
  });
  let cycle;
  const act = (x, a = admin) =>
    f.db.transaction((t) => impactAction(t, a, { cycle, ...x }, f.clock()));
  const view = (a = admin) => impactView(f.db, a, cycle, f.clock());
  const open = {
    action: "open",
    anchor,
    consent: true,
    excludeScale: false,
    rationale: "Verified criteria",
    weights,
    ...extra,
  };
  await act(open);
  cycle = (await view()).cycles[0].id;
  const survey = async (ai = false) =>
    act(
      {
        action: "survey",
        hash: (await view()).card.hash,
        lang: "en",
        audience: "Community",
        ai,
      },
      staff,
    );
  return {
    ...f,
    admin,
    staff,
    cycle,
    act,
    view,
    open,
    survey,
    anchor,
    command: f.act,
  };
}
const doc = (criterion) => ({
  action: "submit",
  consent: true,
  kind: "Document",
  title: "Reviewed annual record",
  body: "Extract from the annual record",
  locator: "Annex A",
  criterion,
  baseline: 0,
  actual: 80,
  target: 100,
});
const moderate = (id, decision = "Verified") => ({
  action: "moderate",
  decision,
  id,
  note: "Checked the primary source",
});
test("frozen methodology, verified identity, consent, moderation, privacy and duplicate checks", async () => {
  const f = await lab();
  await assert.rejects(f.act(f.open, citizen));
  await assert.rejects(f.act({ ...f.open, weights: [1, 1, 1, 1, 1, 1] }));
  await assert.rejects(f.act({ ...f.open, excludeScale: true }));
  await assert.rejects(f.view({ ...visitor, verified: false }));
  await assert.rejects(f.act({ ...doc(0), consent: false }, citizen));
  await assert.rejects(
    f.act({ ...doc(0), body: "Call me at user@example.com" }, citizen),
  );
  await f.act(doc(0), citizen);
  await assert.rejects(f.act(doc(0), citizen));
  const id = (await f.view()).inbox[0].id;
  await assert.rejects(
    f.act(moderate(id), { ...citizen, permissions: ["review"] }),
  );
  await assert.rejects(f.act(moderate(id), visitor));
  const v = await f.view(visitor);
  assert.deepEqual(v.mine, []);
  assert.equal(v.card, undefined);
  assert.equal(v.inbox, undefined);
  await f.act(moderate(id));
  assert.equal((await f.view()).card.score, null);
  await f.act(
    {
      action: "submit",
      kind: "Observation",
      body: "Observed the project in service.",
      consent: true,
    },
    visitor,
  );
  const obs = (await f.view()).inbox[0].id;
  await assert.rejects(f.act(moderate(obs)));
  await f.act(moderate(obs, "Acknowledged"));
  assert.equal((await f.view()).card.weightCovered, 30);
});
test("weighted score, independent recording, contradictions, revocation and participant withdrawal", async () => {
  const f = await lab({
    sector: true,
    excludeScale: true,
    weights: [40, 10, 15, 15, 10, 10],
  });
  for (let i = 0; i < 5; i++) {
    await f.act(
      { ...doc(i), actual: i ? 80 : 60, baseline: i ? 0 : 20 },
      citizen,
    );
    await f.act(moderate((await f.view()).inbox[0].id));
  }
  const c = (await f.view()).card;
  assert.equal(c.score, 66.67);
  const issue = { action: "issue", hash: c.hash, consent: true };
  await assert.rejects(f.act(issue));
  await f.act(issue, editor);
  assert.ok((await f.view()).saved[0].current);
  await f.act({ ...doc(0), actual: 42 }, visitor);
  const id = (await f.view()).inbox[0].id;
  await f.act(moderate(id));
  assert.equal((await f.view()).card.rows[0].state, "Conflicting");
  assert.equal((await f.view()).card.score, null);
  await assert.rejects(f.act(issue, editor));
  await f.act(moderate(id, "Revoked"));
  assert.equal((await f.view()).card.score, c.score);
  const own = (await f.view(citizen)).mine[0];
  await assert.rejects(f.act({ action: "withdraw", id: own.id }, visitor));
  await f.act({ action: "withdraw", id: own.id }, citizen);
  const d = await f.view();
  assert.equal(d.saved[0].current, false);
  assert.equal(d.card.score, null);
  assert.equal((await f.db.get("contributions", own.id)).payload, "{}");
});
test("revoked project evidence blocks score, form and contribution", async () => {
  const f = await lab();
  await f.command({
    action: "evidence",
    id: f.anchor,
    decision: "Revoked",
    note: "Source withdrawn",
  });
  assert.ok((await f.view()).unavailable);
  await assert.rejects(f.act(doc(0), citizen));
  await f.act({ action: "close" });
  assert.equal((await f.view(visitor)).cycles.length, 0);
});
test("second reviewer, conditional survey fields, expiry, owner-only withdrawal and no score inflation", async () => {
  const f = await lab();
  await f.survey();
  assert.deepEqual((await f.view(citizen)).forms, []);
  const s = (await f.view()).forms[0];
  const publish = { action: "publish", id: s.id, consent: true };
  await assert.rejects(f.act(publish, { ...f.staff, permissions: ["review"] }));
  await f.act(publish, editor);
  const answers = Object.fromEntries(
    s.form.fields
      .filter((v) => !v.conditional)
      .map((v) => [
        v.key,
        v.kind === "choice"
          ? "no"
          : v.kind === "count"
            ? "32"
            : "Observed change",
      ]),
  );
  const submit = {
    action: "submit",
    form: s.id,
    kind: "Response",
    answers,
    consent: true,
  };
  await assert.rejects(
    f.act({ ...submit, answers: { ...answers, 6: "yes" } }, citizen),
  );
  await f.act(submit, citizen);
  await assert.rejects(f.act(submit, citizen));
  assert.equal((await f.view()).card.weightCovered, 0);
  f.advance(31 * 86400000);
  await assert.rejects(f.act(submit, visitor));
  assert.deepEqual((await f.view(visitor)).forms, []);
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
test("AI drafting reserves once, uses no submissions and rejects privacy violations while charging usage", async () => {
  const f = await lab();
  await f.command({ action: "ai", value: true });
  await f.survey(true);
  let calls = 0;
  const send = async (url, x) => {
    calls++;
    assert.doesNotMatch(x.body, /Cooperative|participant|NGA/);
    const questions = JSON.parse(JSON.parse(x.body).messages[1].content).gaps;
    if (calls === 2) questions[0] = "What is your email address?";
    return Response.json({
      usage: { prompt_tokens: 110, completion_tokens: 90 },
      choices: [{ message: { content: JSON.stringify({ questions }) } }],
    });
  };
  await Promise.all([
    f.run({ send, settings }).tick(),
    f.run({ send, settings }).tick(),
  ]);
  assert.equal(calls, 1);
  assert.equal((await f.view()).forms[0].form.mode, "Hosted AI");
  await f.survey(true);
  await f.run({ send, settings }).tick();
  assert.equal((await f.view()).forms[0].reason, "Model output rejected");
  assert.equal(
    (await f.db.list("charges")).reduce((n, r) => n + r.cost, 0),
    400,
  );
});
test("AI timeout retains hold and requires administrative reconciliation", async () => {
  const f = await lab();
  await f.command({ action: "ai", value: true });
  await f.survey(true);
  let n = 0;
  await ticks(
    f.run({
      settings,
      send: async () => {
        n++;
        throw Error("offline");
      },
    }),
  );
  assert.equal(n, 1);
  const s = (await f.view()).forms[0];
  assert.equal(s.form.mode, "Gap rules");
  assert.equal((await f.db.get("charges", s.id)).state, "Reserved");
  await f.command({ action: "reconcile", id: s.id, amount: 30, consent: true });
  assert.equal((await f.db.get("charges", s.id)).state, "Reconciled");
});
