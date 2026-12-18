import test from "node:test";
import assert from "node:assert/strict";
import { key } from "../backend/spending.mjs";
import { compare } from "../backend/premium.mjs";
import { indicators } from "../backend/studies.mjs";
import { payments, setupPlan, buy } from "./billing-fixture.mjs";
const population = "indicator=SP.POP.TOTL&year=2024",
  power = "indicator=EG.ELC.ACCS.ZS&year=2024";
async function subscribed(plan = "Institution", download = true) {
  const f = await payments();
  await f.api.action(f.admin, { ...setupPlan, plan, download });
  await f.api.action(f.member, { ...buy, plan });
  f.session.status = "complete";
  await f.api.action(f.member, { action: "sync" });
  return f;
}
async function claim(f, account, org = "cooperative") {
  const email = account + "@example.test",
    id = key(account, org);
  if (await f.db.get("profiles", account))
    await f.db.patch("profiles", account, { email });
  else
    await f.db.add("profiles", account, {
      email,
      role: "Member",
      disabled: false,
      removal: false,
    });
  await f.db.add("requests", id, {
    account,
    org,
    kind: "Claim",
    body: "private",
    state: "Approved",
    reason: "Checked",
    reviewer: "reviewer",
    lockKey: id,
    attached: false,
  });
  await f.db.add("participation", id, {
    target: org,
    targetName: "Energy Cooperative",
    category: "Agent",
    reference: "-",
    capacity: "Applicant",
    method: "Official register",
    emailHash: key(email),
  });
  return id;
}
const reader = { account: "reader", verified: true, permissions: [] };
const share = {
  action: "share",
  enabled: true,
  goal: 1,
  org: "cooperative",
  consent: true,
  download: false,
  version: 0,
};
test("regional comparison supports every code, includes 55 members and suppresses incompatible currencies", async () => {
  assert.equal(indicators.size, 827);
  for (const metric of indicators.values()) {
    const d = await compare(null, metric.code, 2024);
    assert.equal(d.goal, metric.goal);
    assert.equal(d.rows.length, 55);
    assert.ok(d.unit && d.revision.length === 64);
    if (d.blocked)
      assert.ok(
        d.rows.every((r) => r.median === null && r.difference === null),
      );
  }
});
test("premium filters, source-bound CSV, usage accounting and account suspension", async () => {
  const f = await subscribed("Research");
  const read = (q, csv = false) => f.api.premium(f.member, csv, q);
  const result = await read(population);
  assert.equal(result.rows.find((r) => r.iso === "NGA").level, 232679478);
  assert.equal(result.suffix, "");
  const csv = await read(population + "&revision=" + result.revision, true);
  assert.equal(csv.toString().trim().split("\r\n").length, 56);
  assert.ok(csv.toString().includes(result.revision));
  await assert.rejects(read(population + "&revision=old", true), {
    status: 409,
  });
  for (const q of [
    population + "&year=2020",
    "indicator=bad&year=2020",
    "indicator=SP.POP.TOTL&year=1999",
    "plan=Institution",
  ])
    await assert.rejects(read(q), { status: 422 });
  await assert.rejects(f.api.action(f.member, share));
  const admin = await f.api.view(f.admin, true);
  assert.equal(admin.breakdown[0].mrr, 2400);
  assert.equal(admin.activity.rows[0].exports, 1);
  assert.equal(admin.activity.rows[0].views, 1);
  assert.equal((await f.api.view(f.member)).activity, undefined);
  await f.db.patch("profiles", "member", { disabled: true });
  await assert.rejects(read(population));
});
test("institution access checks both claims, current scope, payment, download rights and explicit revocation", async () => {
  const f = await subscribed();
  const save = (x) => f.api.action(f.member, { ...share, ...x });
  await assert.rejects(save({}));
  const owner = await claim(f, "member");
  await claim(f, "reader");
  await assert.rejects(save({ goal: 21 }));
  await save({});
  await assert.rejects(save({}), { status: 409 });
  const v = await f.api.view(reader);
  assert.equal(v.membership, null);
  assert.equal(v.portal, false);
  assert.equal(v.grants.length, 1);
  const read = (q = population, csv = false, a = reader) =>
    f.api.premium(a, csv, q + "&licence=" + v.grants[0].id);
  assert.equal((await read()).rows.length, 55);
  await assert.rejects(read(power));
  await assert.rejects(read(population, true));
  await assert.rejects(f.api.premium(reader));
  await assert.rejects(read(population, false, f.admin));
  await save({ goal: 0, download: true, version: 1 });
  assert.ok(Buffer.isBuffer(await read(power, true)));
  await f.db.patch("profiles", "reader", { email: "other@example.test" });
  await assert.rejects(read());
  await f.db.patch("profiles", "reader", { email: "reader@example.test" });
  await f.db.patch("requests", owner, { state: "Revoked" });
  await assert.rejects(read());
  await f.db.patch("requests", owner, { state: "Approved" });
  const dashboard = await f.api.view(f.admin, true);
  assert.equal(dashboard.totals[0].mrr, 2400);
  assert.equal(
    dashboard.activity.rows.reduce((n, r) => n + r.shared, 0),
    2,
  );
  await save({ enabled: false, version: 2 });
  await assert.rejects(read());
  await save({ version: 3 });
  f.charge.amount_refunded = 100;
  await f.api.webhook(...f.sign("charge.refunded", f.charge));
  await assert.rejects(read());
  assert.equal((await f.api.view(f.admin, true)).breakdown[0].refunds, 100);
});
test("institutional sharing cannot elevate a view-only subscription or survive expiry", async () => {
  const f = await subscribed("Institution", false);
  await claim(f, "member");
  await claim(f, "reader");
  await assert.rejects(f.api.action(f.member, { ...share, download: true }));
  await f.api.action(f.member, share);
  const [r] = (await f.api.view(reader)).grants;
  f.advance(32 * 86400000);
  await assert.rejects(
    f.api.premium(reader, false, population + "&licence=" + r.id),
  );
});
