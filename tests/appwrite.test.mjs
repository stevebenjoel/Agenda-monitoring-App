import test from "node:test";
import assert from "node:assert/strict";
import { Client, Storage, TablesDB } from "node-appwrite";
import { migrate } from "../backend/migrate.mjs";
import { config } from "../backend/config.mjs";
import { tables } from "../backend/schema.mjs";
import { repository } from "../backend/sdk.mjs";
import { fixture } from "./gateway-fixture.mjs";
import { service } from "../backend/service.mjs";
import { server } from "../backend/server.mjs";
import { Readable } from "node:stream";
const c = {
  databaseId: "test",
  bucketId: "docs",
  origin: "https://site.example",
};
const org = "riverlight-networks";
test("a staff account has member access on the public site and retains staff access on the admin site", async () => {
  const adminConfig = { ...c, surface: "admin" };
  const { app: adminApp, register, sdk, db } = fixture(adminConfig);
  const user = await register("staff@example.test", "Administrator");
  user.emailVerification = true;
  user.mfa = true;
  const publicApp = service({ ...c, surface: "public" }, sdk, db);
  const publicSite = await publicApp.site(user.email);
  const staffSite = await adminApp.site(user.email);
  assert.equal(publicSite.me.role, "Member");
  assert.deepEqual(publicSite.me.permissions, []);
  assert.equal(staffSite.me.role, "Administrator");
  assert.ok(staffSite.me.permissions.includes("manage"));
  assert.equal((await db.get("profiles", user.$id)).role, "Administrator");
  await assert.rejects(publicApp.dashboard(user.email));
  await assert.rejects(publicApp.desk(user.email, { action: "list" }));
  assert.equal((await adminApp.desk(user.email, { action: "list" })).records.length, 0);
});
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
test("legacy Appwrite keeps long research payloads outside the inline row budget", () => {
  for (const [name, field] of [
    ["fullResearch", "body"],
    ["researchCache", "content"],
  ]) {
    const { columns } = tables.find((t) => t.tableId === name);
    assert.ok(columns.find((c) => c.key === field).size > 16383);
  }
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

test("verified email and staff MFA gate Appwrite access, session revocation follows role changes", async () => {
  const { app, register, revoked, mail } = fixture();
  const owner = await register("owner@example.test", "Administrator");
  const member = await register("person@example.test");
  await assert.rejects(app.impact(member.email));
  await assert.rejects(
    app.account(owner.email, { op: "save", org, saved: true }),
  );
  await app.account(owner.email, { op: "sendVerification" });
  const link = { op: "verify", ...mail[0] };
  await app.account(null, link);
  await assert.rejects(app.account(null, link));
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
  assert.equal((await app.dashboard(owner.email)).operations.accounts, 2);
  assert.equal(
    (await app.administration(owner.email, "users")).users.length,
    2,
  );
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
    expectedRole: "Member",
    expectedDisabled: false,
    consent: true,
    reason: "Approved editorial appointment",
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
  const { id: org, alias } = (await app.site()).records[0];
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
    officialRole: "Director",
    reference: "https://registry.example/entry",
    consent: true,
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
  await app.account(owner.email, { ...claim, org: alias });
  await assert.rejects(app.account(owner.email, claim), /already have/);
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
    method: "Official register",
  };
  await assert.rejects(app.account(owner.email, approve));
  await assert.rejects(app.account(reviewer.email, approve), /integrity/);
  files.set(id, Buffer.from(claim.attachment));
  await app.account(reviewer.email, approve);
  assert.equal((await app.site()).records[0].represented, true);
  assert.equal((await app.site(owner.email)).me.requests[0].org, org);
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
test("Google sign-in preserves existing roles and creates only verified member profiles", async () => {
  const { app, sdk, db, register } = fixture();
  const admin = await register("admin-google@example.test", "Administrator");
  admin.emailVerification = true;
  admin.mfa = true;
  sdk.login.createSession = async () => ({ secret: admin.email });
  const signed = await app.googleComplete(admin.$id, "x".repeat(32));
  assert.equal(signed.cookie, admin.email);
  assert.equal((await db.get("profiles", admin.$id)).role, "Administrator");
  admin.challenge = true;
  const pending = await app.googleComplete(admin.$id, "x".repeat(32));
  assert.equal(pending.challenge, "challenge");
  admin.challenge = false;
  (await db.get("profiles", admin.$id)).disabled = true;
  await assert.rejects(app.googleComplete(admin.$id, "x".repeat(32)));
  const fresh = await sdk.guest.create({
    userId: "google-new",
    email: "new-google@example.test",
  });
  fresh.name = "New Person";
  fresh.emailVerification = true;
  sdk.login.createSession = async () => ({ secret: fresh.email });
  await app.googleComplete(fresh.$id, "x".repeat(32));
  assert.equal((await db.get("profiles", fresh.$id)).role, "Member");
  const rejected = await sdk.guest.create({
    userId: "google-unverified",
    email: "unverified-google@example.test",
  });
  sdk.login.createSession = async () => ({ secret: rejected.email });
  await assert.rejects(app.googleComplete(rejected.$id, "x".repeat(32)));
  assert.equal(await db.get("profiles", rejected.$id), undefined);
});
test("Google callback requires the originating browser state", async () => {
  let success,
    completed = 0;
  const http = server(c, {
    googleStart: async (ok) => {
      success = new URL(ok);
      return "https://appwrite.example/oauth";
    },
    googleComplete: async () => {
      completed++;
      return { cookie: "session-secret" };
    },
  });
  const start = await send(http, "/auth/google?return=%2Fadmin");
  assert.equal(start.status, 302);
  const stateCookie = start.headers["Set-Cookie"].split(";")[0];
  success.searchParams.set("userId", "person");
  success.searchParams.set("secret", "x".repeat(32));
  const path = success.pathname + success.search;
  assert.equal(
    (await send(http, path)).headers.Location,
    "/login?google=failed",
  );
  assert.equal(completed, 0);
  const valid = await send(http, path, null, { cookie: stateCookie });
  assert.equal(valid.headers.Location, "/admin");
  assert.equal(completed, 1);
  assert(
    valid.headers["Set-Cookie"].some((v) => v.startsWith("__Host-agenda=")),
  );
});
test("administration endpoints verify origin, identity and scope, audit denials and avoid caching", async () => {
  const { app, register, sdk } = fixture();
  const owner = Object.assign(
    await register("admin@example.test", "Administrator"),
    { emailVerification: true, mfa: true },
  );
  const viewer = Object.assign(
    await register("auditor@example.test", "Auditor"),
    { emailVerification: true, mfa: true },
  );
  const http = server(c, app);
  const lookup = (user, headers = {}) =>
    send(
      http,
      "/api/admin/users",
      { op: "list", filter: "email", value: owner.email },
      { cookie: "__Host-agenda=" + user.email, ...headers },
    );
  assert.equal(
    (await lookup(owner, { origin: "https://other.example" })).status,
    403,
  );
  assert.equal((await lookup(viewer)).status, 403);
  const result = await lookup(owner);
  assert.equal(result.status, 200);
  assert.equal(result.headers["Cache-Control"], "no-store");
  assert.equal(JSON.parse(result.data).users[0].id, owner.$id);
  sdk.login.createEmailPasswordSession = async () => {
    throw Object.assign(Error("secret"), { code: 401 });
  };
  await assert.rejects(
    app.account(null, {
      op: "login",
      email: "unverified@example.test",
      password: "fictional-password",
    }),
  );
  const log = await app.administration(viewer.email, "audit");
  assert.ok(
    log.events.some(
      (e) => e.action === "Authentication denied" && e.actor === "anonymous",
    ),
  );
  assert.ok(
    log.events.some(
      (e) => e.action === "Administration denied" && e.actor === viewer.$id,
    ),
  );
  assert.doesNotMatch(JSON.stringify(log), /@example|fictional-password/);
  const health = (await app.dashboard(viewer.email)).operations;
  assert.equal(health.storage, false);
  assert.equal(health.recentDenials, 2);
});
test("inbox HTTP permissions and subscription changes stay bound to the signed-in account", async () => {
  const { app, register, db } = fixture(),
    http = server(c, app);
  const u = await register("reader@example.test"),
    other = await register("another@example.test");
  const headers = { cookie: "__Host-agenda=" + u.email };
  const view = () => send(http, "/api/inbox", null, headers);
  assert.equal((await send(http, "/api/inbox")).status, 401);
  assert.equal((await view()).status, 403);
  u.emailVerification = true;
  const subscribe = {
    op: "subscribe",
    version: 0,
    cadence: "Weekly",
    metric: "all",
    place: "AFR",
    watch: true,
    mailAlerts: true,
    mailReports: true,
    consent: true,
    account: other.$id,
  };
  assert.equal(
    (await send(http, "/api/account", subscribe, headers)).status,
    200,
  );
  assert.equal(await db.get("subscriptions", other.$id), undefined);
  assert.equal(JSON.parse((await view()).data).subscription.cadence, "Weekly");
  assert.equal(
    (await send(http, "/api/account", subscribe, headers)).status,
    422,
  );
  await app.account(u.email, { op: "removal", request: true });
  const stopped = JSON.parse((await view()).data).subscription;
  assert.equal(stopped.cadence, "Off");
  assert.equal(stopped.mailAlerts, false);
  assert.equal((await app.site(u.email)).me.updates, false);
});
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
test("hosted staff boundaries, paginated account lookup, audit privacy and change integrity", async () => {
  const { app, register, db } = fixture();
  const staff = async (role) =>
    Object.assign(await register(role.toLowerCase() + "@example.test", role), {
      emailVerification: true,
      mfa: true,
    });
  const owner = await staff("Administrator"),
    auditor = await staff("Auditor"),
    editor = await staff("Editor"),
    member = await staff("Member");
  for (const role of ["Judge", "Integrity", "Researcher"]) {
    const user = await staff(role);
    await assert.rejects(app.administration(user.email, "users"));
    await assert.rejects(app.administration(user.email, "audit"));
  }
  await assert.rejects(app.administration(auditor.email, "users"));
  await assert.rejects(app.administration(editor.email, "changes"));
  await assert.rejects(app.dashboard(member.email));
  const overview = await app.dashboard(auditor.email);
  assert.equal(overview.access.Administrator.includes("manage"), true);
  assert.doesNotMatch(JSON.stringify(overview), /@example.test/);
  assert.equal((await app.dashboard(editor.email)).operations, undefined);
  const req = {
    op: "disable",
    id: member.$id,
    disabled: true,
    expectedDisabled: false,
    expectedRole: "Member",
    reason: "Requested temporary hold",
    consent: true,
  };
  for (const invalid of [
    { id: owner.$id },
    { reason: "" },
    { consent: false },
    { expectedRole: "Editor" },
    { op: "role", role: "constructor" },
  ])
    await assert.rejects(app.account(owner.email, { ...req, ...invalid }));
  await assert.rejects(app.account(auditor.email, req));
  await app.account(owner.email, req);
  await assert.rejects(app.account(owner.email, req));
  assert.equal((await app.site(member.email)).me, null);
  await app.account(owner.email, {
    ...req,
    disabled: false,
    expectedDisabled: true,
  });
  await app.account(owner.email, { ...req, op: "revokeSessions" });
  const history = await app.administration(auditor.email, "changes");
  assert.equal(history.events.length, 3);
  assert.ok(history.events.every((r) => r.intact));
  assert.equal(history.events[2].result, "Member · suspended");
  const audit = await app.administration(auditor.email, "audit", {
    filter: "action",
    value: "Privileged action denied",
  });
  assert.ok(audit.events.some((r) => r.actor === auditor.$id));
  assert.doesNotMatch(JSON.stringify(audit), /@example.test|temporary hold/);
  await db.patch("accessChanges", history.events[0].id, {
    reason: "altered test reason",
  });
  assert.equal(
    (await app.administration(owner.email, "changes")).events[0].intact,
    false,
  );
  await assert.rejects(app.account(owner.email, req));
  for (let i = 0; i < 18; i++) await register("user" + i + "@example.test");
  const first = await app.administration(owner.email, "users");
  const second = await app.administration(owner.email, "users", {
    after: first.next,
  });
  assert.equal(
    new Set([...first.users, ...second.users].map((u) => u.id)).size,
    25,
  );
  assert.equal(second.next, null);
  assert.equal(
    (
      await app.administration(owner.email, "users", {
        filter: "email",
        value: "USER1@example.test",
      })
    ).users.length,
    1,
  );
  await assert.rejects(
    app.administration(owner.email, "users", {
      filter: "secret",
      value: "bad",
    }),
  );
});
test("failed revocation locks out the target until an administrator completes the recorded reset", async () => {
  const { app, sdk, register } = fixture();
  const owner = Object.assign(
    await register("owner@example.test", "Administrator"),
    { emailVerification: true, mfa: true },
  );
  const target = Object.assign(await register("other@example.test"), {
    emailVerification: true,
    mfa: true,
  });
  const original = sdk.users.deleteSessions;
  sdk.users.deleteSessions = async () => {
    throw Error("provider down");
  };
  await assert.rejects(
    app.account(owner.email, {
      op: "role",
      role: "Administrator",
      expectedRole: "Member",
      expectedDisabled: false,
      id: target.$id,
      consent: true,
      reason: "Board approved appointment",
    }),
    { status: 503 },
  );
  await assert.rejects(app.dashboard(target.email));
  assert.equal((await app.dashboard(owner.email)).operations.locked, 1);
  const [p] = (await app.administration(owner.email, "locks")).users;
  const retry = { op: "retrySessions", id: p.id, changeId: p.lock };
  await assert.rejects(
    app.account(owner.email, { ...retry, changeId: "wrong" }),
  );
  sdk.users.deleteSessions = original;
  await app.account(owner.email, retry);
  await assert.rejects(app.account(owner.email, retry));
  assert.equal((await app.dashboard(owner.email)).operations.locked, 0);
  assert.equal(
    (await app.administration(owner.email, "changes")).events.length,
    1,
  );
});
test("hosted publication endpoints verify both files before release and enforce visibility", async () => {
  const { app, register, db, sdk, files } = fixture();
  const { publicationBucket } = await import("../backend/schema.mjs");
  const { publicationTick } = await import("../backend/publications.mjs");
  const { draft } = await import("./publication-fixture.mjs");
  const { sha } = await import("../backend/editions.mjs");
  sdk.storage.getBucket = async () => ({
    ...publicationBucket,
    $permissions: [],
  });
  const author = Object.assign(
    await register("writer@example.test", "Researcher"),
    { emailVerification: true, mfa: true },
  );
  const editor = Object.assign(
    await register("reviewer@example.test", "Editor"),
    { emailVerification: true, mfa: true },
  );
  const http = server(c, app);
  const action = (user, x) =>
    app.account(user.email, { op: "publication", ...x });
  await action(author, { ...draft, cadence: "Weekly" });
  await publicationTick(db, sdk.storage);
  const [r] = await db.list("publications");
  assert.equal(r.state, "Review");
  const url = "/api/library/" + r.$id;
  assert.equal((await send(http, url + "/pdf")).status, 404);
  assert.equal((await send(http, "/api/publications")).status, 401);
  const decision = {
    action: "publish",
    id: r.$id,
    version: r.version,
    digest: r.digest,
    reason: "Confirmed public sources",
    consent: true,
  };
  const id = JSON.parse(r.files).pptx.fileId,
    archive = files.get(id);
  files.set(id, Buffer.from("corrupt"));
  await assert.rejects(action(editor, decision), { status: 409 });
  files.set(id, archive);
  await action(editor, decision);
  const edition = JSON.parse((await send(http, url)).data);
  assert.equal(edition.digest, sha((await send(http, url + "/json")).data));
  assert.equal(
    (await send(http, url + "/pdf")).headers["Content-Type"],
    "application/pdf",
  );
  assert.equal(edition.state, undefined);
  await action(author, { ...decision, action: "stop", version: r.version });
  assert.equal(r.cadence, "Off");
  await action(editor, { ...decision, action: "withdraw", version: r.version });
  assert.equal((await send(http, url + "/csv")).status, 404);
});
test("gateway rejects ambiguous input, bounds IP traffic and coalesces concurrent probes", async () => {
  let calls = 0;
  const http = server(c, {
    ready: async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
    },
    site: async () => ({ ok: true }),
  });
  const pair = await Promise.all([send(http, "/ready"), send(http, "/ready")]);
  assert.equal(calls, 1);
  assert.equal(pair[0].status, 200);
  assert.equal(JSON.parse(pair[0].data).deployment.length, 24);
  assert.equal(
    (await send(http, "/api/site?access_token=private")).status,
    400,
  );
  assert.equal(
    (await send(http, "/api/site", null, { "content-encoding": "gzip" }))
      .status,
    415,
  );
  assert.equal(
    (await send(http, "/api/site", null, { "content-length": "10" })).status,
    400,
  );
  assert.equal((await send(http, "/api/site?" + "x".repeat(4096))).status, 414);
  const proxy = server(
    { ...c, proxy: "127.0.0.1" },
    { site: async () => ({ ok: true }) },
  );
  function hit(ip, peer = "127.0.0.1") {
    return new Promise((resolve) =>
      proxy.emit(
        "request",
        {
          method: "GET",
          url: "/api/site",
          headers: { host: "site.example", "x-real-ip": ip },
          socket: { remoteAddress: peer },
        },
        {
          writeHead(status, headers) {
            this.status = status;
            this.headers = headers;
          },
          end() {
            resolve(this);
          },
        },
      ),
    );
  }
  assert.equal((await hit("not-an-address")).status, 400);
  for (let i = 0; i < 300; i++)
    assert.equal((await hit("192.0.2.1")).status, 200);
  const limit = await hit("192.0.2.1");
  assert.equal(limit.status, 429);
  assert.equal(limit.headers["Retry-After"], "60");
  assert.equal((await hit("192.0.2.2")).status, 200);
  assert.equal((await hit("192.0.2.1", "192.0.2.3")).status, 200);
});
