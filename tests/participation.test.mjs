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
