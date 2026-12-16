import test from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../research/engine.mjs";
import { portalService } from "../research/portal.mjs";
import { middleware } from "../research/local.mjs";
import { DatabaseSync } from "node:sqlite";
import { framework } from "../research/framework.mjs";
import published from "../src/publicFramework.json" with { type: "json" };
import directory from "../src/portfolio.json" with { type: "json" };
import { samples } from "../research/discovery.mjs";
const code = crypto.randomUUID(),
  password = "Example password for tests";
const org = directory.entries[0].id,
  body = "Synthetic affiliation with the test programme";
const register = (email, extra = {}) => ({
  op: "register",
  name: "Example tester",
  password,
  email: email + "@example.test",
  consent: true,
  ...extra,
});
const decide = {
  op: "decide",
  reason: "Checked independent local documents",
  consent: true,
  state: "Approved",
};
async function setup(t) {
  const s = openStore(":memory:");
  t.after(() => s.close());
  s.discover();
  const p = s.portal;
  p.initialize(code);
  const admin = (await p.account(null, register("operator", { code }))).token;
  const member = (
    await p.account(null, register("user", { role: "Administrator" }))
  ).token;
  return { s, p, admin, member, id: p.site(member).me.id };
}
test("withdrawal is owner-only and a delegated editor cannot manage accounts", async (t) => {
  const { s, p, admin, member } = await setup(t);
  await p.account(member, { op: "correction", org, body });
  const { id } = p.site(member).me.requests[0];
  await assert.rejects(p.account(admin, { op: "withdraw", id }));
  await p.account(member, { op: "withdraw", id });
  await assert.rejects(p.account(admin, { ...decide, id }));
  assert.equal(p.dashboard(admin, s).queue.length, 0);
  const u = await p.account(null, register("editor"));
  await p.account(admin, {
    op: "role",
    id: p.site(u.token).me.id,
    role: "Editor",
  });
  const { token } = await p.account(null, {
    op: "login",
    email: "editor@example.test",
    password,
  });
  await p.account(member, { op: "claim", org, body });
  const d = p.dashboard(token, s);
  assert.equal(d.users.length, 0);
  await p.account(token, { ...decide, id: d.queue[0].id });
  assert.equal(p.site(member).me.requests[0].state, "Approved");
  await assert.rejects(
    p.account(token, {
      op: "disable",
      id: p.site(member).me.id,
      disabled: true,
    }),
  );
});
test("public static records stay within the fixture and match the reference framework", () => {
  assert.deepEqual(published, framework);
  assert.deepEqual(
    directory.entries.map(({ id, ...x }) => x),
    samples[0].entries,
  );
});
test("member controls, one-time setup, login lifecycle, credential rotation and role revocation", async (t) => {
  const { s, p, admin, member, id } = await setup(t);
  assert.equal(p.site(member).me.role, "Member");
  assert.equal(p.site().me, null);
  assert.throws(() => p.dashboard(member, s));
  await assert.rejects(p.account(null, register("other", { code })));
  await assert.rejects(
    p.account(member, { op: "role", id, role: "Administrator" }),
  );
  await assert.rejects(
    p.account(admin, {
      op: "disable",
      id: p.site(admin).me.id,
      disabled: true,
    }),
  );
  await p.account(member, { op: "save", org, saved: true });
  assert.deepEqual(p.site(member).me.saved, [org]);
  assert.deepEqual(p.site(admin).me.saved, []);
  await p.account(admin, { op: "role", id, role: "Auditor" });
  assert.equal(p.site(member).me, null);
  const login = { op: "login", email: "user@example.test", password };
  const { token } = await p.account(null, login);
  assert.equal(p.dashboard(token, s).users.length, 0);
  assert.ok(p.dashboard(token, s).events.length);
  assert.equal(p.admin(token), false);
  assert.equal(p.canResearch(token), false);
  const next = await p.account(token, {
    op: "password",
    current: password,
    password: "changed test password",
  });
  assert.equal(p.site(token).me, null);
  await assert.rejects(p.account(null, login));
  await p.account(admin, { op: "disable", id, disabled: true });
  assert.equal(p.site(next.token).me, null);
  await assert.rejects(
    p.account(null, { ...login, password: "changed test password" }),
  );
  assert.doesNotMatch(
    JSON.stringify(p.dashboard(admin, s)),
    /verifier|salt|changed test password/,
  );
});
test("claims and descriptions enforce institution scope, independence, publication and revocation", async (t) => {
  const { s, p, admin, member } = await setup(t);
  const claim = { op: "claim", org, body };
  const edit = {
    op: "profile",
    org,
    body: "An approved sample programme overview",
  };
  await assert.rejects(p.account(member, edit));
  await p.account(member, claim);
  await assert.rejects(p.account(member, claim));
  const id = p.dashboard(admin, s).queue[0].id;
  assert.doesNotMatch(JSON.stringify(p.site()), /Synthetic affiliation/);
  await assert.rejects(p.account(member, { ...decide, id }));
  await p.account(admin, { ...decide, id });
  await assert.rejects(
    p.account(member, { ...edit, org: directory.entries[1].id }),
  );
  await p.account(member, edit);
  assert.equal(p.site().updates.length, 0);
  const change = p.site(member).me.requests[0];
  await p.account(admin, { ...decide, id: change.id });
  assert.deepEqual(Object.keys(p.site().updates[0]).sort(), [
    "body",
    "decided",
    "org",
  ]);
  await p.account(admin, { ...decide, id: change.id, state: "Revoked" });
  assert.equal(p.site().updates.length, 0);
  await p.account(admin, { ...decide, id, state: "Revoked" });
  await assert.rejects(p.account(member, edit));
  await p.account(admin, { ...claim, org: directory.entries[1].id });
  await assert.rejects(
    p.account(admin, { ...decide, id: p.site(admin).me.requests[0].id }),
  );
});
test("expired sessions fail closed and database stores no raw bearer or password", async (t) => {
  let now = 100;
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const p = portalService({ db, tx: (fn) => fn(), now: () => now });
  const { token } = await p.account(null, register("tester"));
  assert.notEqual(db.prepare("SELECT token FROM sessions").get().token, token);
  assert.equal(
    Object.values(db.prepare("SELECT * FROM accounts").get()).includes(
      password,
    ),
    false,
  );
  now += 8 * 3600000;
  assert.equal(p.site(token).me, null);
  await assert.rejects(p.account(token, { op: "save", org, saved: true }));
});
test("HTTP authorization protects legacy endpoints and invalidates sessions on role changes", async (t) => {
  const { s, p, member, admin, id } = await setup(t);
  const handle = middleware(s, 5173),
    host = "127.0.0.1:5173";
  async function call(path, token, body, origin = "http://" + host) {
    let status, headers;
    await handle(
      {
        url: "/api/" + path,
        method: body ? "POST" : "GET",
        socket: { remoteAddress: "127.0.0.1" },
        headers: {
          host,
          origin,
          cookie: "agenda=" + token,
          "content-type": "application/json",
        },
        setEncoding() {},
        async *[Symbol.asyncIterator]() {
          yield JSON.stringify(body);
        },
      },
      {
        writeHead(n, h) {
          status = n;
          headers = h;
        },
        end() {},
      },
    );
    return { status, headers };
  }
  for (const token of ["", member]) {
    for (const path of [
      "state",
      "dashboard",
      "impact",
      "awards",
      "intelligence",
      "action",
      "research",
      "reports",
      "ask",
      "create",
      "plan",
    ]) {
      assert.ok(
        [401, 403].includes(
          (
            await call(
              path,
              token,
              ["state", "dashboard"].includes(path)
                ? null
                : { op: "view", actor: "Chair", role: "Administrator" },
            )
          ).status,
        ),
        path,
      );
    }
  }
  assert.equal((await call("state", admin)).status, 200);
  assert.equal(
    (await call("account", admin, { op: "logout" }, "https://other")).status,
    403,
  );
  await p.account(admin, { op: "role", id, role: "Researcher" });
  const login = await call("account", "", {
    op: "login",
    email: "user@example.test",
    password,
  });
  assert.match(login.headers["Set-Cookie"], /HttpOnly; SameSite=Strict/);
  const token = login.headers["Set-Cookie"].split(";")[0].slice(7);
  assert.equal((await call("state", token)).status, 403);
  assert.equal((await call("dashboard", token)).status, 200);
  assert.equal(
    (
      await call("plan", token, {
        objective: "Test broadband",
        region: "West Africa",
        depth: "Rapid",
        cap: 20,
        year: 2026,
      })
    ).status,
    200,
  );
  await call("account", token, { op: "logout" });
  assert.equal((await call("dashboard", token)).status, 401);
});
