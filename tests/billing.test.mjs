import test from "node:test";
import assert from "node:assert/strict";
import { billing } from "../backend/billing.mjs";
import { config } from "../backend/config.mjs";
import { payments, buy, setupPlan } from "./billing-fixture.mjs";
import { server } from "../backend/server.mjs";
import { once } from "node:events";
test("test-only configuration, verified ownership, administrator and auditor boundaries", async () => {
  const env = {
    BACKEND_MODE: "appwrite",
    SITE_ORIGIN: "https://example.test",
    APPWRITE_ENDPOINT: "https://endpoint.test/v1",
    APPWRITE_API_KEY: "a".repeat(40),
    APPWRITE_BUCKET_ID: "b",
    APPWRITE_DATABASE_ID: "db",
    APPWRITE_PROJECT_ID: "project",
  };
  assert.equal(config(env).billing, undefined);
  assert.throws(() =>
    config({
      ...env,
      STRIPE_TEST_SECRET_KEY: "sk_live_" + "a".repeat(40),
      STRIPE_TEST_WEBHOOK_SECRET: "whsec_" + "b".repeat(40),
    }),
  );
  const f = await payments(),
    offline = billing(f.db, {});
  await assert.rejects(offline.action(f.member, buy), { status: 503 });
  await assert.rejects(f.api.action(f.member, setupPlan));
  await assert.rejects(f.api.action({ ...f.member, verified: false }, buy));
  await assert.rejects(f.api.view(f.member, true));
  await assert.rejects(f.api.action(f.admin, { ...setupPlan, amount: -1 }));
  await f.api.action(f.admin, setupPlan);
  await assert.rejects(f.api.action(f.admin, setupPlan), { status: 409 });
  await assert.rejects(f.api.action(f.member, { ...buy, version: 0 }));
  await f.api.action(f.member, {
    ...buy,
    amount: 1,
    account: "other",
    currency: "eur",
  });
  assert.equal(f.requests[0].data.line_items[0].price_data.unit_amount, 2400);
  assert.equal(f.requests[0].data.customer_email, f.member.user.email);
  await f.api.action(f.member, buy);
  assert.equal(f.requests.length, 1);
  await assert.rejects(f.api.premium(f.member));
  await f.api.action(f.member, { action: "expire" });
  assert.equal((await f.api.view(f.member)).membership, null);
});
test("signed recurring checkout, replay controls, immutable terms, private billing and expiration", async () => {
  const f = await payments();
  await f.start();
  const args = f.sign("invoice.paid", f.invoice);
  await assert.rejects(f.api.webhook(args[0], "invalid"), { status: 400 });
  await assert.rejects(
    f.api.webhook(...f.sign("invoice.paid", f.invoice, "live", true)),
    { status: 400 },
  );
  await f.api.webhook(...args);
  await f.api.webhook(...args);
  await f.api.action(f.admin, {
    ...setupPlan,
    amount: 5000,
    version: 1,
    download: false,
  });
  const v = await f.api.view(f.member);
  assert.equal(v.membership.amount, 2400);
  assert.equal(v.invoices.length, 1);
  assert.equal((await f.api.premium(f.member, false)).rows.length, 165);
  assert.equal(
    (await f.api.premium(f.member, true)).toString().split("\r\n").length,
    167,
  );
  const other = { ...f.member, account: "someone" };
  await assert.rejects(f.api.premium(other, true));
  assert.deepEqual((await f.api.view(other)).invoices, []);
  await assert.rejects(f.api.action(other, { action: "portal" }));
  await f.api.action(f.member, { action: "portal", customer: "other" });
  assert.equal(f.requests.at(-1).customer, f.session.customer);
  const totals = async () =>
    (await f.api.view({ permissions: ["audit"], verified: true }, true))
      .totals[0];
  assert.equal((await totals()).mrr, 2400);
  f.sub.cancel_at_period_end = true;
  await f.api.action(f.member, { action: "sync" });
  assert.equal((await totals()).mrr, 0);
  assert.equal((await totals()).gross, 2400);
  f.advance(31 * 86400000);
  await assert.rejects(f.api.premium(f.member));
  f.sub.status = "canceled";
  await f.api.webhook(...f.sign("customer.subscription.deleted", f.sub));
  assert.equal((await f.api.view(f.member)).membership, null);
});
test("charge mismatch, past due, disputes, refunds and older webhooks cannot grant premium", async () => {
  const f = await payments();
  await f.start();
  f.charge.amount = 1;
  await assert.rejects(f.api.webhook(...f.sign("invoice.paid", f.invoice)), {
    status: 409,
  });
  await assert.rejects(f.api.premium(f.member));
  f.charge.amount = 2400;
  await f.api.webhook(...f.sign("invoice.paid", f.invoice));
  f.charge.amount_refunded = 500;
  await f.api.webhook(...f.sign("charge.refunded", f.charge));
  await f.api.webhook(...f.sign("invoice.paid", f.invoice, "late"));
  await assert.rejects(f.api.premium(f.member));
  assert.equal((await f.api.view(f.admin, true)).totals[0].refunds, 500);
  f.charge.amount_refunded = 0;
  f.charge.disputed = true;
  await f.api.webhook(
    ...f.sign("charge.dispute.created", { charge: f.charge.id }),
  );
  await assert.rejects(f.api.premium(f.member));
  f.charge.disputed = false;
  f.sub.status = "past_due";
  await f.api.webhook(...f.sign("invoice.payment_failed", f.invoice));
  assert.equal((await f.api.view(f.member)).membership.state, "Past due");
});
test("real HTTP webhook route requires signed original bytes, no browser session or origin exception elsewhere", async () => {
  const f = await payments();
  await f.start();
  const settings = { ...f.c, origin: "http://127.0.0.1" };
  const http = server(settings, { webhook: f.api.webhook });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  settings.origin = "http://127.0.0.1:" + http.address().port;
  const [body, signature] = f.sign("checkout.session.completed", f.session);
  const call = (data, path = "billing/webhook") =>
    fetch(settings.origin + "/api/" + path, {
      method: "POST",
      body: data,
      headers: { "stripe-signature": signature },
    });
  try {
    assert.equal(
      (await call(Buffer.concat([body, Buffer.from(" ")]))).status,
      400,
    );
    assert.equal((await call(body, "billing")).status, 403);
    assert.equal((await call(body)).status, 200);
  } finally {
    http.close();
    http.closeAllConnections();
  }
});
test("renewal extends the paid period once and benchmark export follows the granted plan", async () => {
  const f = await payments();
  await f.api.action(f.admin, { ...setupPlan, download: false });
  await f.api.action(f.member, buy);
  f.session.status = "complete";
  await f.api.action(f.member, { action: "sync" });
  await assert.rejects(f.api.premium(f.member, true));
  f.advance(31 * 86400000);
  await assert.rejects(f.api.premium(f.member));
  f.item.current_period_end += 31 * 86400;
  f.invoice.id = f.sub.latest_invoice = "in_second";
  f.invoice.created = f.clock() / 1000;
  f.charge.id = "ch_second";
  const args = f.sign("invoice.paid", f.invoice, "evt_renewal");
  await Promise.all([f.api.webhook(...args), f.api.webhook(...args)]);
  assert.equal((await f.api.view(f.member)).invoices.length, 2);
  assert.equal((await f.api.view(f.admin, true)).totals[0].gross, 4800);
  assert.equal((await f.api.premium(f.member)).rows.length, 165);
});
test("a timeout before checkout delivery can be abandoned and retried", async () => {
  const f = await payments();
  await f.api.action(f.admin, setupPlan);
  const sessions = f.stripe.checkout.sessions,
    create = sessions.create;
  sessions.create = async () => {
    throw new Error("timeout");
  };
  await assert.rejects(f.api.action(f.member, buy), { status: 503 });
  await f.api.action(f.member, { action: "expire" });
  sessions.create = create;
  await f.api.action(f.member, buy);
  assert.equal(f.requests.length, 1);
});
test("cancellation revokes access even with an unexpected final invoice total", async () => {
  const f = await payments();
  await f.start();
  await f.api.action(f.member, { action: "sync" });
  f.invoice.total = 0;
  f.sub.status = "canceled";
  await f.api.webhook(...f.sign("customer.subscription.deleted", f.sub));
  await assert.rejects(f.api.premium(f.member));
  assert.equal((await f.api.view(f.member)).membership, null);
});
test("premium HTTP routes forward the selected series and enforce the CSV revision", async () => {
  const f = await payments();
  await f.start();
  await f.api.action(f.member, { action: "sync" });
  const settings = { ...f.c, origin: "http://127.0.0.1" };
  const http = server(settings, {
    billing: (_secret, section, _action, query) =>
      f.api.premium(f.member, section === "premium.csv", query),
  });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  settings.origin = "http://127.0.0.1:" + http.address().port;
  const get = (path) =>
    fetch(settings.origin + "/api/premium" + path, {
      headers: { cookie: "__Host-agenda=test" },
    });
  try {
    const query = "?indicator=SP.POP.TOTL&year=2024";
    const response = await get(query);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const d = await response.json();
    assert.equal(d.code, "SP.POP.TOTL");
    const file = await get(".csv" + query + "&revision=" + d.revision);
    assert.equal(file.status, 200);
    assert.match(file.headers.get("content-type"), /text\/csv/);
    assert.ok((await file.text()).includes(d.revision));
    assert.equal((await get(".csv" + query + "&revision=changed")).status, 409);
  } finally {
    http.close();
    http.closeAllConnections();
  }
});
