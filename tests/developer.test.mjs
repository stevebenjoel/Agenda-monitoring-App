import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, createHash } from "node:crypto";
import { Readable } from "node:stream";
import { developer } from "../backend/developer.mjs";
import { partnerSecrets } from "../backend/partners.mjs";
import { payments } from "./billing-fixture.mjs";
import { server } from "../backend/server.mjs";
const request = {
  op: "request",
  scope: "indicators",
  terms: "internal-v1",
  version: 0,
};
const approve = {
  op: "approve",
  account: "member",
  quota: 3,
  version: 1,
  consent: true,
};
const issue = { op: "issue", version: 2, consent: true };
async function fixture() {
  const f = await payments();
  const user = {
    $id: "member",
    status: true,
    emailVerification: true,
    registration: "signup",
  };
  await f.db.patch("profiles", "member", { registered: "signup" });
  const dev = developer(f.db, f.c, { get: async () => user }, f.clock);
  const member = (x) => dev.action(f.member, x),
    admin = (x) => dev.action(f.admin, x);
  async function start(scope = "indicators", quota = 3) {
    await f.start();
    await f.api.action(f.member, { action: "sync" });
    await member({ ...request, scope });
    await admin({ ...approve, quota });
    return "Bearer " + (await member(issue)).token;
  }
  return {
    ...f,
    user,
    dev,
    memberAction: member,
    adminAction: admin,
    startDev: start,
  };
}
test("subscription, terms, ownership, approval and stale licence decisions", async () => {
  const f = await fixture();
  await assert.rejects(f.memberAction(request), { status: 403 });
  await f.start();
  await f.api.action(f.member, { action: "sync" });
  await assert.rejects(f.memberAction({ ...request, terms: "bad" }), {
    status: 422,
  });
  await f.memberAction({ ...request, account: "admin" });
  await assert.rejects(f.memberAction(approve), { status: 403 });
  await assert.rejects(f.memberAction({ ...issue, version: 1 }));
  await assert.rejects(f.dev.view(f.member, true));
  await assert.rejects(f.adminAction({ ...approve, quota: 0 }));
  await f.adminAction(approve);
  await assert.rejects(f.adminAction(approve), { status: 409 });
  const { token } = await f.memberAction(issue);
  assert.ok(
    !JSON.stringify(await f.db.get("apiLicenses", "member")).includes(token),
  );
  assert.ok(
    !JSON.stringify(await f.dev.view(f.admin, true)).includes("digest"),
  );
  const rotated = await f.memberAction({ ...issue, version: 3 });
  await assert.rejects(f.dev.data("Bearer " + token, "countries", "", "1"), {
    status: 401,
  });
  await f.memberAction({ op: "revoke", version: 4 });
  await assert.rejects(
    f.dev.data("Bearer " + rotated.token, "countries", "", "2"),
    { status: 401 },
  );
  const next = await f.memberAction({ ...issue, version: 5 });
  await f.adminAction({ op: "withdraw", account: "member", version: 6 });
  await assert.rejects(
    f.dev.data("Bearer " + next.token, "countries", "", "3"),
  );
});
test("scoped API, filtered cursor pages, limited fields, concurrency and midnight reset", async () => {
  const f = await fixture(),
    auth = await f.startDev("countries", 3);
  const read = (q) => f.dev.data(auth, "countries", q, "request");
  await assert.rejects(f.dev.data(auth, "indicators", "", "a"), {
    status: 403,
  });
  for (const q of [
    "limit=51",
    "limit=1&limit=2",
    "after=invalid",
    "key=secret",
    "country=xyz",
  ])
    await assert.rejects(read(q), { status: 422 });
  const first = await read("limit=2");
  assert.deepEqual(Object.keys(first.body.rows[0]), ["code", "name", "region"]);
  const second = await read("after=" + first.body.next + "&limit=2");
  assert.notDeepEqual(first.body.rows, second.body.rows);
  const results = await Promise.allSettled([read(""), read("")]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await f.dev.view(f.member)).used, 3);
  const next = await f.memberAction({ ...issue, version: 3 });
  await assert.rejects(
    f.dev.data("Bearer " + next.token, "countries", "", "a"),
    { status: 429 },
  );
  f.advance(86400000);
  assert.equal(
    (await f.dev.data("Bearer " + next.token, "countries", "", "a")).remaining,
    2,
  );
});
test("identity suspension, refund and key expiry block machine reads", async () => {
  const f = await fixture(),
    auth = await f.startDev();
  const read = () =>
    f.dev.data(auth, "indicators", "country=NGA&year=2020", "id");
  f.user.emailVerification = false;
  await assert.rejects(read());
  f.user.emailVerification = true;
  await f.db.patch("profiles", "member", { disabled: true });
  await assert.rejects(read());
  await f.db.patch("profiles", "member", { disabled: false });
  const r = await read();
  assert.equal(r.body.rows.length, 3);
  assert.equal(r.body.rows[0].year, 2020);
  assert.match(r.body.rows[0].source, /worldbank/);
  f.charge.amount_refunded = 100;
  await f.api.webhook(...f.sign("charge.refunded", f.charge));
  await assert.rejects(read(), { status: 403 });
  f.advance(91 * 86400000);
  await assert.rejects(read(), { status: 401 });
});
async function send(f, url, headers = {}, body) {
  const http = server(f.c, { licensed: f.dev.data, partner: f.dev.receive });
  const req = Object.assign(Readable.from(body ? [body] : []), {
    method: body ? "POST" : "GET",
    url,
    headers: {
      host: "example.test",
      "content-type": "application/json",
      ...headers,
    },
  });
  return new Promise((resolve) =>
    http.emit("request", req, {
      writeHead(status, h) {
        this.status = status;
        this.headers = h;
      },
      end(data) {
        resolve({ status: this.status, headers: this.headers, data });
      },
    }),
  );
}
test("HTTP machine endpoint rejects session-only access and supports conditional reads", async () => {
  const f = await fixture(),
    authorization = await f.startDev();
  const url = "/api/v1/developer/data/countries?country=NGA";
  assert.equal(
    (await send(f, url, { cookie: "__Host-agenda=123" })).status,
    401,
  );
  const res = await send(f, url, { authorization });
  assert.equal(res.status, 200);
  assert.equal(res.headers["X-RateLimit-Remaining"], "2");
  assert.equal(JSON.parse(res.data).rows[0].name, "Nigeria");
  assert.equal(
    (await send(f, url, { authorization, "if-none-match": res.headers.ETag }))
      .status,
    304,
  );
  assert.equal(
    (await f.dev.view(f.member)).calls[1].requestId,
    res.headers["X-Request-Id"],
  );
});
test("signed partner feed requires approval, exact mappings, freshness, provenance and idempotency", async () => {
  const f = await fixture(),
    secret = "ac".repeat(32);
  const url = "/api/v1/partners/peace";
  const x = {
    eventId: "annual_001",
    metric: "verifiedPeaceProjects",
    year: 2025,
    country: "NGA",
    verified: true,
    total: 42,
  };
  const post = (payload = x, offset = 0, alter = false) => {
    const body = Buffer.from(JSON.stringify(payload)),
      ts = String(f.clock() / 1000 + offset);
    const signature = createHmac("sha256", Buffer.from(secret, "hex"))
      .update("peace." + ts + ".")
      .update(body)
      .digest("hex");
    return send(
      f,
      url,
      { "x-agenda-timestamp": ts, "x-agenda-signature": signature },
      alter ? Buffer.concat([body, Buffer.from(" ")]) : body,
    );
  };
  assert.equal((await post()).status, 503);
  assert.throws(() =>
    partnerSecrets(
      { PARTNER_PEACE_SECRET: secret, PARTNER_RADIO_SECRET: secret },
      true,
      [],
    ),
  );
  f.c.partners = partnerSecrets({ PARTNER_PEACE_SECRET: secret }, true, []);
  assert.equal((await post()).status, 403);
  const change = {
    op: "partner",
    id: "peace",
    enabled: true,
    version: 0,
    consent: true,
  };
  await assert.rejects(f.memberAction(change));
  await assert.rejects(f.adminAction({ ...change, consent: false }));
  await f.adminAction(change);
  assert.equal((await post(x, -360)).status, 401);
  assert.equal((await post(x, 0, true)).status, 401);
  for (const extra of [
    { incident: "private" },
    { verified: false },
    { metric: "eventsHeld" },
    { total: -2 },
  ])
    assert.equal((await post({ ...x, ...extra })).status, 422);
  assert.equal((await post()).status, 200);
  assert.equal(JSON.parse((await post()).data).duplicate, true);
  assert.equal((await post({ ...x, total: 8 })).status, 409);
  const view = await f.dev.view(f.admin, true);
  assert.equal(view.imports.length, 1);
  assert.equal(view.imports[0].partner, "peace");
  assert.ok(!JSON.stringify(view).includes(secret));
  assert.equal((await f.dev.view(f.member)).imports, undefined);
  await f.adminAction({ ...change, enabled: false, version: 1 });
  assert.equal((await post()).status, 403);
});

test("licensed catalogue pages and observations cover every registry code with typed units, source and quota enforcement", async () => {
  const f = await fixture(),
    auth = await f.startDev("indicators", 900);
  const read = async (q) =>
    (await f.dev.data(auth, "indicators", q, "registry")).body;
  for (const q of [
    "catalog=0",
    "catalog=1&country=NGA",
    "catalog=1&indicator=SP.POP.TOTL",
    "indicator=unknown",
    "indicator=SP.POP.TOTL&year=1999",
    "indicator=SP.POP.TOTL&indicator=SP.POP.TOTL",
  ])
    await assert.rejects(read(q), { status: 422 });
  const catalogue = [];
  let cursor = null;
  do {
    const page = await read(
      "catalog=1&limit=50" + (cursor ? "&after=" + cursor : ""),
    );
    catalogue.push(...page.rows);
    cursor = page.next;
  } while (cursor);
  assert.equal(new Set(catalogue.map((m) => m.code)).size, 827);
  assert.equal(new Set(catalogue.map((m) => m.goal)).size, 20);
  assert.equal(new Set(catalogue.map((m) => m.aspiration)).size, 7);
  for (const m of catalogue) {
    const {
      rows: [r],
    } = await read("country=NGA&year=2024&indicator=" + m.code);
    assert.equal(r.indicator, m.code);
    assert.equal(r.goal, m.goal);
    assert.equal(r.aspiration, m.aspiration);
    assert.ok(r.unit && r.source && r.revision.length === 64);
    assert.ok(r.value === null || Number.isFinite(r.value));
  }
  const p = await read("indicator=SP.POP.TOTL&year=2024&limit=50");
  assert.equal(p.rows.length, 50);
  assert.equal(
    (await read("indicator=SP.POP.TOTL&year=2024&after=" + p.next)).rows.length,
    5,
  );
  await assert.rejects(
    read("indicator=SG_NHR_CMPLNC&year=2024&after=" + p.next),
    { status: 422 },
  );
  assert.equal((await f.db.list("apiCalls", {}, 1000)).length, 846);
});
test("catalogue uses the licensed indicators scope and shares quotas with observation requests", async () => {
  const f = await fixture(),
    auth = await f.startDev("countries");
  await assert.rejects(f.dev.data(auth, "indicators", "catalog=1", "a"), {
    status: 403,
  });
  const g = await fixture(),
    authorization = await g.startDev("indicators", 2);
  const url = "/api/v1/developer/data/indicators?";
  const call = (q) => send(g, url + q, { authorization });
  assert.equal((await call("catalog=1")).status, 200);
  const res = await call("country=NGA&indicator=SP.POP.TOTL&year=2024");
  const [r] = JSON.parse(res.data).rows;
  assert.equal(r.value, 232679478);
  assert.equal(r.percent, undefined);
  assert.equal((await call("catalog=1")).status, 429);
  const summary = await g.api.view(g.admin, true);
  assert.deepEqual(summary.activity.rows, [
    {
      plan: "Research",
      code: "SP.POP.TOTL",
      views: 0,
      exports: 0,
      api: 1,
      shared: 0,
    },
  ]);
  assert.equal(summary.breakdown[0].mrr, 2400);
});
test("licensed pages cannot mix vintages after an indicator refresh", async () => {
  const f = await fixture(),
    auth = await f.startDev();
  const series = "SP.POP.TOTL",
    query = "indicator=" + series + "&year=2024";
  const read = (extra) =>
    f.dev.data(auth, "indicators", query + extra, "refresh");
  const first = await read("&limit=1");
  const body = JSON.stringify({
    unit: "people",
    values: { NGA: { 2024: 123 } },
  });
  await f.db.add("indicatorJobs", series, {
    digest: createHash("sha256").update(body).digest("hex"),
    state: "Current",
    lease: "-",
    attempts: 0,
    wake: new Date(f.clock()).toISOString(),
    updated: new Date(f.clock()).toISOString(),
  });
  await f.db.add("indicatorChunks", "new", { series, part: 0, body });
  await assert.rejects(read("&after=" + first.body.next), { status: 422 });
  const fresh = await read("&country=NGA");
  assert.equal(fresh.body.rows[0].value, 123);
  assert.equal(fresh.body.rows[0].origin, "Worker");
  assert.equal(fresh.remaining, 1);
});
