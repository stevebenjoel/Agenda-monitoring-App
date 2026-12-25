import { feedbackTick } from "../backend/feedback.mjs";
import { publicDesk, dispatchTick } from "../backend/dispatches.mjs";
import { progressView } from "../backend/progress.mjs";
import { analyze } from "../src/continentalData.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./gateway-fixture.mjs";
import { dispatchFixture } from "./dispatch-fixture.mjs";

async function setup() {
  const f = await dispatchFixture();
  await f.publish();
  const { app, db, register } = fixture();
  for (const table of [
    "institutions",
    "publicSelections",
    "newsStories",
    "newsFindings",
    "newsAnalyses",
    "newsSources",
    "newsChecks",
  ]) {
    for (const row of await f.db.list(table)) {
      const { $id, $createdAt, $updatedAt, ...data } = row;
      await db.add(table, $id, data);
    }
  }
  const a = await register("agent@example.test"),
    e = await register("editor@example.test", "Editor"),
    c = await register("citizen@example.test");
  a.emailVerification =
    e.emailVerification =
    c.emailVerification =
    e.mfa =
      true;
  const [record] = (await app.site()).records;
  assert.equal(record.name, "Énergie Ltd");
  const org = record.id;
  const send = (x, user = a) =>
    app.account(user.email, {
      org,
      body: "Private proof of delivery",
      consent: true,
      ...x,
    });
  const decide = (id, extra = {}) =>
    send(
      {
        op: "decide",
        id,
        reason: "Verified independently",
        state: "Approved",
        ...extra,
      },
      e,
    );
  return {
    register,
    a,
    c,
    e,
    app,
    db,
    send,
    decide,
    org,
    target: record.bulletins[0].id,
  };
}
test("verified representation requires independent authority checks and ends on release", async () => {
  const { a, c, e, app, db, send, decide, org } = await setup();
  const claim = {
    op: "claim",
    officialRole: "Company secretary",
    reference: "https://example.test/official",
  };
  await assert.rejects(send({ ...claim, consent: false }));
  await assert.rejects(send({ ...claim, reference: "javascript:alert(1)" }));
  await send(claim);
  await assert.rejects(send(claim));
  const [r] = (await app.dashboard(e.email)).queue;
  assert.equal(r.category, claim.officialRole);
  await assert.rejects(decide(r.id));
  await decide(r.id, { method: "Independent callback" });
  assert.equal((await app.site()).records[0].represented, true);
  assert.deepEqual((await app.site(a.email)).me.permissions, []);
  const evidence = {
    op: "evidence",
    capacity: "Institution",
    target: org,
    category: "Delivery",
    reference: claim.reference,
  };
  await assert.rejects(send(evidence, c));
  await send(evidence);
  await db.patch("profiles", a.$id, { disabled: true });
  assert.equal((await app.site()).records[0].represented, false);
  await db.patch("profiles", a.$id, { disabled: false });
  await send({ op: "withdraw", id: r.id });
  assert.equal((await app.site()).records[0].represented, false);
  assert.equal(
    (await db.list("requests", { kind: "Evidence" }))[0].state,
    "Rejected",
  );
  await assert.rejects(send(evidence));
});
test("citizen submissions are private, target bound and cannot change released scores", async () => {
  const { a, c, e, app, db, send, decide, org, target } = await setup();
  const before = await app.site();
  const x = { op: "evidence", target, category: "Outcomes" };
  await assert.rejects(send(x, c));
  await assert.rejects(send({ ...x, op: "correction", target: "foreign" }, c));
  c.emailVerification = false;
  await assert.rejects(send({ ...x, op: "observation" }, c));
  c.emailVerification = true;
  await send({ ...x, attachment: "Private text" }, c);
  await send({ ...x, op: "observation" }, c);
  await send({ ...x, op: "correction" }, c);
  const queue = (await app.dashboard(e.email)).queue;
  assert.equal(queue.length, 3);
  assert.ok(
    queue.every(
      (r) => r.capacity === "Citizen" && r.target === target && r.org === org,
    ),
  );
  assert.equal((await app.site(a.email)).me.requests.length, 0);
  const evidence = queue.find((r) => r.kind === "Evidence");
  await assert.rejects(app.download(a.email, evidence.id));
  await decide(evidence.id);
  assert.deepEqual(await app.site(), before);
  const fix = queue.find((r) => r.kind === "Correction");
  await db.patch(
    "publicSelections",
    (await db.list("publicSelections", { kind: "Indicator" }))[0].$id,
    { state: "Withdrawn" },
  );
  await assert.rejects(decide(fix.id));
  await send({ op: "withdraw", id: fix.id }, c);
  assert.equal((await db.get("requests", fix.id)).state, "Withdrawn");
});
const settings = {
  url: "https://provider.example",
  secret: "fixture",
  policy: {
    daily: 50000,
    monthly: 50000,
    perUser: 50000,
    calls: 3,
    ceiling: 5000,
    perRun: 5000,
    input: 1,
    output: 1,
    model: "fixture",
  },
};
const labels = {
  alignment: "Contradiction",
  theme: "Access",
  sentiment: "Negative",
  check: "Quantity",
};
test("consent, spending limits, privacy and strict feedback labels", async () => {
  const { db, send, app, c, e, target } = await setup();
  let payload;
  const respond = (result) => async (_, opts) => {
    payload = opts.body;
    return Response.json({
      usage: { prompt_tokens: 110, completion_tokens: 25 },
      choices: [{ message: { content: JSON.stringify(result) } }],
    });
  };
  const msg = {
    target,
    category: "Delivery",
    body: "Only 20 people got access. person@example.test",
    attachment: "Private file",
  };
  await send({ ...msg, op: "observation" }, c);
  assert.equal(await db.count("feedbackAnalysis"), 0);
  const { configure } = await import("../backend/economy.mjs");
  await db.transaction((t) =>
    configure(
      t,
      { account: "admin", permissions: ["manage"] },
      {
        action: "costSwitch",
        module: "feedback",
        revision: 0,
        value: true,
        consent: true,
      },
      Date.now(),
    ),
  );
  await db.patch("controls", "director", {
    paused: false,
    paid: true,
    version: 2,
  });
  await send({ ...msg, op: "evidence", aiConsent: true }, c);
  await feedbackTick(db, settings, respond(labels), Date.now);
  assert.doesNotMatch(payload, /Private file|person@example|citizen@example/);
  assert.match(payload, /30 families/);
  const report = (await app.dashboard(e.email)).queue.find(
    (r) => r.kind === "Evidence",
  );
  assert.equal(report.analysis.theme, "Access");
  assert.equal(report.state, "Pending");
  assert.equal((await db.get("charges", report.id)).cost, 135);
  assert.equal((await publicDesk(db)).items[0].score, 50);
  await send({ ...msg, op: "correction", aiConsent: true }, c);
  await feedbackTick(
    db,
    settings,
    respond({ ...labels, score: 100 }),
    Date.now,
  );
  assert.equal(
    await db.count("feedbackAnalysis", { state: "Invalid output" }),
    1,
  );
  await send({ ...msg, op: "observation", aiConsent: true });
  await feedbackTick(
    db,
    { ...settings, policy: { ...settings.policy, calls: 2 } },
    respond(labels),
    Date.now,
  );
  assert.equal(
    await db.count("feedbackAnalysis", { state: "Budget exhausted" }),
    1,
  );
  assert.equal(await db.count("charges"), 2);
});
async function correction() {
  const f = await setup();
  const { app, e, send, c, target, register, decide } = f;
  const peer = await register("peer@example.test", "Editor");
  peer.emailVerification = peer.mfa = true;
  await send({ op: "correction", category: "Outcomes", target }, c);
  const [{ id }] = (await app.dashboard(e.email)).queue;
  await decide(id);
  const propose = {
    op: "adjudicate",
    stage: "Proposed",
    reason: "Compared both public returns",
    primary: "https://one.example/return",
    secondary: "https://two.example/return",
    quantity: "42",
    id,
  };
  const apply = {
    op: "adjudicate",
    stage: "Applied",
    reason: "Independently checked both primary records",
    id,
  };
  return { ...f, peer, propose, apply };
}
test("a second reviewer triggers automatic re-scoring and corrected public rankings", async () => {
  const { db, send, app, e, peer, c, propose, apply } = await correction();
  await assert.rejects(send(propose, c));
  await assert.rejects(send({ ...propose, quantity: "2.5" }, e));
  await assert.rejects(send({ ...propose, secondary: propose.primary }, e));
  const [before] = (await publicDesk(db)).items;
  const rank = (item) =>
    analyze(
      {
        year: item.period.slice(0, 4),
        items: [
          item,
          {
            ...item,
            caseId: "second",
            country: "NGA",
            institution: { id: "second", name: "Second" },
            score: 65,
          },
        ],
      },
      item.period,
      0,
      "",
    );
  assert.equal(rank(before).countries[0].id, "NGA");
  await send(propose, e);
  await assert.rejects(send(apply, e));
  assert.equal((await publicDesk(db)).items[0].score, 50);
  await send(apply, peer);
  await assert.rejects(send(apply, peer));
  assert.equal((await publicDesk(db)).items.length, 0);
  const summary = await progressView(
    db,
    { permissions: ["review"] },
    before.period.slice(0, 4),
    "GHA",
  );
  assert.equal(summary.institutions[0].score, 80);
  await dispatchTick(db, Date.now() + 1000);
  const [after] = (await publicDesk(db)).items;
  assert.equal(after.score, 80);
  assert.equal(rank(after).countries[0].id, "GHA");
  assert.equal(rank(after).institutions[0].name, "Énergie Ltd");
  assert.deepEqual(after.correction, [propose.primary, propose.secondary]);
  assert.doesNotMatch(JSON.stringify(after), /Compared|Private|peer@example/);
  assert.equal((await app.site(c.email)).me.requests[0].resolution, "Applied");
});
test("paused and withdrawn submissions do not dispatch to a provider", async () => {
  const { c, db, send, target } = await setup();
  await db.add("controls", "director", {
    paused: true,
    paid: true,
    version: 1,
  });
  await send(
    { op: "observation", target, category: "Delivery", aiConsent: true },
    c,
  );
  const [job] = await db.list("feedbackAnalysis");
  let calls = 0;
  const tick = () =>
    feedbackTick(
      db,
      settings,
      async () => {
        calls++;
      },
      Date.now,
    );
  await tick();
  assert.equal((await db.get("feedbackAnalysis", job.$id)).state, "Queued");
  await send({ op: "withdraw", id: job.$id }, c);
  await db.patch("controls", "director", { paused: false });
  await tick();
  assert.equal((await db.get("feedbackAnalysis", job.$id)).state, "Closed");
  assert.equal(await db.count("charges"), 0);
  assert.equal(calls, 0);
});

test("suspended proposers cannot authorize a revision and manual resolutions preserve published data", async () => {
  const { db, send, e, peer, propose, apply } = await correction();
  await send(propose, e);
  await db.patch("profiles", e.$id, { disabled: true });
  await assert.rejects(send(apply, peer));
  assert.equal((await publicDesk(db)).items[0].score, 50);
  const manual = await correction();
  await manual.send({ ...manual.apply, stage: "Confirmed" }, manual.e);
  await assert.rejects(manual.send(manual.propose, manual.peer));
  assert.equal((await publicDesk(manual.db)).items[0].score, 50);
  assert.equal(
    (await manual.app.site(manual.c.email)).me.requests[0].resolution,
    "Confirmed",
  );
});
test("stale corrections cannot replace withdrawn evidence and can be closed without scoring", async () => {
  const { db, send, e, peer, propose, apply } = await correction();
  await send(propose, e);
  const [row] = await db.list("publicSelections", { kind: "Indicator" });
  await db.patch("publicSelections", row.$id, { state: "Withdrawn" });
  await assert.rejects(send(apply, peer));
  await send({ ...apply, stage: "Declined" }, peer);
  assert.equal((await db.get("adjudications", apply.id)).stage, "Declined");
  assert.equal((await db.get("newsChecks", row.$id)).version, 1);
});
