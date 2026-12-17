import assert from "node:assert/strict";
import { tables } from "../backend/schema.mjs";
import { service } from "../backend/service.mjs";
export function fixture(
  c = { databaseId: "test", bucketId: "docs", origin: "https://site.example" },
) {
  const rows = new Map(tables.map((t) => [t.tableId, new Map()]));
  const db = {
    get: async (t, id) => rows.get(t).get(id),
    list: async (t, where = {}, limit = 2000, order = "$createdAt", after) =>
      [...rows.get(t).values()]
        .filter((v) =>
          Object.entries(where).every(([k, x]) =>
            Array.isArray(x) ? x.includes(v[k]) : x === v[k],
          ),
        )
        .sort((a, b) =>
          a[order] === b[order] ? 0 : a[order] > b[order] ? -1 : 1,
        )
        .filter(
          (_, i, all) => !after || i > all.findIndex((r) => r.$id === after),
        )
        .slice(0, limit),
    count: async (t, w) => (await db.list(t, w)).length,
    due: async (t, column, until, n) =>
      (await db.list(t, {}, 2000, column))
        .reverse()
        .filter((r) => r[column] <= until)
        .slice(0, n),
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
  const mail = [];
  const lookup = (id) => [...users.values()].find((u) => u.$id === id);
  const deliver = (userId, url) => {
    const secret = crypto.randomUUID();
    mail.push({ userId, secret, url });
    return { $id: "token", secret };
  };
  function consume({ userId, secret }, kind) {
    const i = mail.findIndex(
      (m) =>
        m.secret === secret &&
        m.userId === userId &&
        m.url === c.origin + "/auth/" + kind,
    );
    if (i < 0) throw Object.assign(Error("Invalid link"), { code: 401 });
    mail.splice(i, 1);
    return lookup(userId);
  }
  const sdk = {
    guest: {
      createRecovery: async ({ email, url }) => {
        const u = users.get(email);
        if (!u) throw Object.assign(Error(), { code: 404 });
        return deliver(u.$id, url);
      },
      updateRecovery: async (args) => {
        consume(args, "reset");
        return {};
      },
      updateEmailVerification: async (args) => {
        consume(args, "verify").emailVerification = true;
        return {};
      },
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
      createEmailVerification: async ({ url }) =>
        deliver(users.get(s).$id, url),
      deleteSessions: async () => revoked.push(users.get(s).$id),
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
  return { app, register, files, revoked, db, sdk, mail };
}
