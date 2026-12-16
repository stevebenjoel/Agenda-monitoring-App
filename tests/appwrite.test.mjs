import test from "node:test";
import assert from "node:assert/strict";
import { Client, Storage, TablesDB } from "node-appwrite";
import { migrate } from "../backend/migrate.mjs";
import { config } from "../backend/config.mjs";
import { tables } from "../backend/schema.mjs";
import { repository } from "../backend/sdk.mjs";
import { service } from "../backend/service.mjs";
import { server } from "../backend/server.mjs";
import { Readable } from "node:stream";
const c = {
  databaseId: "test",
  bucketId: "docs",
  origin: "https://site.example",
};
const org = "riverlight-networks";
test("offline by default, partial runtime settings and mixed keys fail closed", () => {
  assert.equal(config({}), null);
  const env = {
    BACKEND_MODE: "appwrite",
    APPWRITE_PROJECT_ID: "project",
    APPWRITE_ENDPOINT: "https://appwrite.example/v1",
    APPWRITE_DATABASE_ID: "db",
    APPWRITE_BUCKET_ID: "docs",
    APPWRITE_API_KEY: "a".repeat(40),
    SITE_ORIGIN: c.origin,
  };
  assert.equal(config(env).origin, c.origin);
  assert.equal(config(env).awardKey, undefined);
  assert.throws(() => config({ ...env, AWARDS_SIGNING_KEY: "short" }));
  assert.equal(
    config({ ...env, AWARDS_SIGNING_KEY: "b".repeat(64) }).awardKey.length,
    64,
  );
  for (const k of Object.keys(env).slice(1))
    assert.throws(() => config({ ...env, [k]: "" }));
  assert.throws(() =>
    config({ ...env, SITE_ORIGIN: "http://insecure.example" }),
  );
  assert.throws(() => config({ ...env, APPWRITE_SCHEMA_KEY: "b".repeat(40) }));
  assert.throws(() => config({ ...env, APPWRITE_DATABASE_ID: "bad/id" }));
});
function schemaTransport() {
  const client = new Client()
    .setEndpoint("https://appwrite.example/v1")
    .setProject("test");
  const data = new Map();
  client.call = async (method, url, headers, body) => {
    const path = url.pathname.slice(3);
    if (method === "get") {
      if (!data.has(path))
        throw Object.assign(Error("not found"), { code: 404 });
      return data.get(path);
    }
    assert.equal(method, "post");
    let dest =
      path +
      "/" +
      (body.databaseId || body.tableId || body.bucketId || body.key);
    const v = {
      ...body,
      $permissions: body.permissions ?? [],
      status: "available",
    };
    if (path.includes("/columns/")) {
      v.type = path.split("/").at(-1);
      dest = path.slice(0, path.lastIndexOf("/") + 1) + body.key;
    }
    assert.equal(data.has(dest), false, dest);
    data.set(dest, v);
    return v;
  };
  return { db: new TablesDB(client), storage: new Storage(client), data };
}
test("official SDK schema calls support clean provisioning, idempotent check and policy drift detection", async () => {
  const sdk = schemaTransport();
  await assert.rejects(migrate(sdk, c), /database missing/);
  await migrate(sdk, c, true);
  await migrate(sdk, c, true);
  await migrate(sdk, c);
  const profiles = sdk.data.get("/tablesdb/test/tables/profiles");
  profiles.$permissions.push("public");
  await assert.rejects(migrate(sdk, c), /access/);
  profiles.$permissions = [];
  sdk.data.get("/storage/buckets/docs").antivirus = false;
  await assert.rejects(migrate(sdk, c), /bucket policy/);
  assert.ok(
    tables
      .find((t) => t.tableId === "ballots")
      .indexes.some(
        (i) => i.type === "unique" && i.columns.join() === "roundId,pseudonym",
      ),
  );
});
test("row repository keeps API permissions private, pages queries and aborts failed writes", async () => {
  const calls = [];
  const db = repository(
    {
      createTransaction: async () => ({ $id: "transaction" }),
      updateTransaction: async (x) => calls.push(x),
      createRow: async (x) => calls.push(x),
      listRows: async (x) => {
        calls.push(x);
        return {
          rows:
            calls.length === 1
              ? Array.from({ length: 100 }, (_, i) => ({ $id: String(i) }))
              : [],
        };
      },
    },
    "test",
  );
  assert.equal(
    (await db.list("requests", { state: ["Approved", "Pending"] })).length,
    100,
  );
  assert.ok(calls[1].queries.some((q) => q.includes("cursorAfter")));
  await assert.rejects(
    db.transaction(async (t) => {
      await t.add("events", "e", {});
      throw Error("failed");
    }),
  );
  assert.equal(calls[2].transactionId, "transaction");
  assert.deepEqual(calls[2].permissions, []);
  assert.ok(calls.at(-1).rollback);
});
function fixture() {
  const rows = new Map(tables.map((t) => [t.tableId, new Map()]));
  const db = {
    get: async (t, id) => rows.get(t).get(id),
    list: async (t, where = {}) =>
      [...rows.get(t).values()].filter((v) =>
        Object.entries(where).every(([k, x]) =>
          Array.isArray(x) ? x.includes(v[k]) : x === v[k],
        ),
      ),
    count: async (t, w) => (await db.list(t, w)).length,
    transaction: async (fn) => fn(db),
    add: async (t, id, data) => {
      const table = tables.find((x) => x.tableId === t);
      assert.deepEqual(
        Object.keys(data).sort(),
        table.columns.map((c) => c.key).sort(),
      );
      rows.get(t).set(id, {
        $id: id,
        $createdAt: new Date().toISOString(),
        $updatedAt: new Date().toISOString(),
        ...data,
      });
    },
    patch: async (t, id, data) => Object.assign(rows.get(t).get(id), data),
    remove: async (t, id) => rows.get(t).delete(id),
  };
  const users = new Map(),
    files = new Map(),
    revoked = [];
  const sdk = {
    guest: {
      create: async ({ userId, email }) => {
        const user = {
          $id: userId,
          email,
          status: true,
          emailVerification: false,
          mfa: false,
          registration: "2026-12-16T00:00:00Z",
        };
        users.set(email, user);
        return user;
      },
    },
    login: {
      createEmailPasswordSession: async ({ email }) => ({ secret: email }),
    },
    session: (s) => ({
      get: async () => {
        if (users.get(s)?.challenge)
          throw Object.assign(Error(), {
            type: "user_more_factors_required",
            code: 401,
          });
        return users.get(s);
      },
      createMfaChallenge: async () => ({ $id: "challenge" }),
      updateMfaChallenge: async () => {
        users.get(s).challenge = false;
        return {};
      },
      getSession: async () => ({
        factors: users.get(s).mfa ? ["password", "email"] : ["password"],
      }),
      updateEmailVerificationOTP: async () =>
        (users.get(s).emailVerification = true),
      deleteSession: async () => {},
    }),
    users: { deleteSessions: async ({ userId }) => revoked.push(userId) },
    storage: {
      createFile: async (x) => {
        assert.deepEqual(x.permissions, []);
        files.set(x.fileId, Buffer.from(await x.file.arrayBuffer()));
      },
      getFileDownload: async ({ fileId }) => files.get(fileId),
    },
  };
  const app = service(c, sdk, db);
  async function register(email, role = "Member") {
    const { cookie } = await app.account(null, {
      op: "register",
      name: "Test person",
      email,
      password: "fictional-passcode",
      role: "Administrator",
      consent: true,
    });
    assert.equal(cookie, email);
    const user = users.get(cookie);
    const p = await db.get("profiles", user.$id);
    assert.equal(p.role, "Member");
    p.role = role;
    return user;
  }
  return { app, register, files, revoked, db };
}
test("verified email and staff MFA gate Appwrite access, session revocation follows role changes", async () => {
  const { app, register, revoked } = fixture();
  const owner = await register("owner@example.test", "Administrator");
  const member = await register("person@example.test");
  await assert.rejects(app.impact(member.email));
  await assert.rejects(
    app.account(owner.email, { op: "save", org, saved: true }),
  );
  await app.account(owner.email, { op: "verify", otp: "123456" });
  await assert.rejects(app.dashboard(owner.email));
  assert.deepEqual((await app.impact(owner.email)).eligible, []);
  await assert.rejects(
    app.account(owner.email, {
      op: "impact",
      action: "open",
      consent: true,
      anchor: "sample",
    }),
  );
  owner.mfa = true;
  owner.challenge = true;
  const result = await app.account(null, {
    op: "login",
    email: owner.email,
    password: "fictional-passcode",
  });
  assert.equal(result.challenge, "challenge");
  await app.account(owner.email, {
    op: "challenge",
    challenge: result.challenge,
    otp: "123456",
  });
  assert.equal((await app.dashboard(owner.email)).users.length, 2);
  assert.deepEqual(await app.awards(null), { enabled: false });
  await assert.rejects(
    app.account(owner.email, { op: "awards", action: "create" }),
  );
  assert.equal((await app.impact(owner.email)).criteria.length, 6);
  const mission = {
    op: "create",
    objective: "Estimate electricity access",
    year: 2024,
    region: "West Africa",
    country: "NGA",
    days: 7,
  };
  await assert.rejects(app.account(member.email, mission));
  await assert.rejects(
    app.account(owner.email, { ...mission, country: "KEN" }),
  );
  await app.account(owner.email, mission);
  const { director } = await app.dashboard(owner.email);
  assert.equal(director.jobs[0].state, "Queued");
  assert.equal(director.schedules[0].days, 7);
  await app.account(owner.email, {
    op: "director",
    action: "pause",
    id: director.jobs[0].id,
  });
  assert.equal(
    (await app.dashboard(owner.email)).director.jobs[0].state,
    "Paused",
  );
  await app.account(owner.email, {
    op: "role",
    role: "Editor",
    id: member.$id,
  });
  assert.deepEqual(revoked, [member.$id]);
  assert.deepEqual((await app.site(member.email)).me.permissions, []);
  await assert.rejects(
    app.account(member.email, { op: "disable", id: owner.$id, disabled: true }),
  );
});
test("private attachments, scoped claims, independent decisions and public response filtering", async () => {
  const { app, register, files, db } = fixture();
  const { lab } = await import("./impact-fixture.mjs");
  const hosted = await lab();
  await hosted.command(
    { action: "publishSource", id: hosted.anchor, consent: true },
    { account: "publisher", permissions: ["review"] },
  );
  for (const table of ["leads", "sources", "evidence", "releases"]) {
    const [row] = await hosted.db.list(table);
    const { $id, $updatedAt, ...data } = row;
    await db.add(table, $id, data);
  }
  const org = (await app.site()).records[0].id;
  const owner = await register("applicant@example.test"),
    reviewer = await register("review@example.test", "Editor"),
    other = await register("other@example.test");
  owner.emailVerification =
    reviewer.emailVerification =
    other.emailVerification =
      true;
  reviewer.mfa = true;
  const claim = {
    op: "claim",
    org,
    body: "My private affiliation",
    attachment: "Private fictional excerpt",
  };
  await assert.rejects(
    app.account(owner.email, { ...claim, attachment: "<html>" }),
  );
  await assert.rejects(
    app.account(owner.email, { ...claim, attachment: "a".repeat(8193) }),
  );
  await app.account(owner.email, claim);
  const id = (await app.site(owner.email)).me.requests[0].id;
  assert.equal(
    (await app.download(owner.email, id)).toString(),
    claim.attachment,
  );
  await assert.rejects(app.download(other.email, id));
  assert.equal(
    (await app.download(reviewer.email, id)).toString(),
    claim.attachment,
  );
  files.set(id, Buffer.from("tampered"));
  await assert.rejects(app.download(owner.email, id), /integrity/);
  const approve = {
    op: "decide",
    state: "Approved",
    consent: true,
    id,
    reason: "Checked independently",
  };
  await assert.rejects(app.account(owner.email, approve));
  await app.account(reviewer.email, approve);
  const edit = { op: "profile", org, body: "Published sample institution" };
  await assert.rejects(app.account(other.email, edit));
  await app.account(owner.email, edit);
  assert.deepEqual((await app.site()).updates, []);
  const change = (await app.site(owner.email)).me.requests.find(
    (r) => r.kind === "Profile",
  );
  await app.account(reviewer.email, { ...approve, id: change.id });
  const publicData = await app.site();
  assert.equal(publicData.updates[0].body, edit.body);
  assert.doesNotMatch(
    JSON.stringify(publicData),
    /applicant|affiliation|excerpt|independently/,
  );
});
async function send(http, path, body, headers = {}) {
  const req = Object.assign(
    Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []),
    {
      method: body ? "POST" : "GET",
      url: path,
      headers: {
        host: "site.example",
        origin: c.origin,
        "content-type": "application/json",
        ...headers,
      },
    },
  );
  return new Promise((resolve) => {
    const res = {
      writeHead(status, h) {
        this.status = status;
        this.headers = h;
      },
      end(b) {
        resolve({ ...this, data: b.toString() });
      },
    };
    http.emit("request", req, res);
  });
}
test("production handler defaults offline, validates origin and limits requests, never returns session secrets in JSON", async () => {
  const offline = server(null);
  assert.equal((await send(offline, "/health")).status, 200);
  assert.equal((await send(offline, "/ready")).status, 503);
  assert.equal((await send(offline, "/api/site")).status, 503);
  assert.equal((await send(offline, "/.env")).status, 404);
  const live = server(c, {
    account: async () => ({ cookie: "opaque+secret" }),
    site: async () => ({}),
  });
  const request = { op: "login", email: "user@example.test" };
  assert.equal(
    (
      await send(live, "/api/account", request, {
        origin: "https://elsewhere.example",
      })
    ).status,
    403,
  );
  assert.equal(
    (await send(live, "/api/account", { ...request, data: "x".repeat(25000) }))
      .status,
    413,
  );
  const reply = await send(live, "/api/account", request);
  assert.match(
    reply.headers["Set-Cookie"],
    /__Host-agenda=opaque%2Bsecret.*HttpOnly; Secure; SameSite=Strict/,
  );
  assert.equal(reply.data, "{}");
  assert.match(
    reply.headers["Content-Security-Policy"],
    /frame-ancestors 'none'/,
  );
  for (let i = 0; i < 7; i++) await send(live, "/api/account", request);
  assert.equal((await send(live, "/api/account", request)).status, 429);
});
