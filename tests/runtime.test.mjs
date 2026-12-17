import test from "node:test";
import assert from "node:assert/strict";
import { checkRuntime } from "../backend/runtime-check.mjs";
import { connect } from "../backend/sdk.mjs";
import { bucket, publicationBucket } from "../backend/schema.mjs";
const base = {
  BACKEND_MODE: "appwrite",
  APPWRITE_PROJECT_ID: "project",
  APPWRITE_ENDPOINT: "https://api.example.test/v1",
  APPWRITE_DATABASE_ID: "agenda-monitor",
  APPWRITE_BUCKET_ID: "profile-evidence",
  SITE_ORIGIN: "https://site.example.test",
};
const key = "synthetic".repeat(5);
const web = { ...base, APPWRITE_API_KEY: key };
const worker = { ...base, APPWRITE_WORKER_KEY: key };
test("runtime checks require an enabled role with isolated credentials", async () => {
  for (const [role, env] of [
    ["web", {}],
    ["worker", web],
    ["web", worker],
    ["web", { ...web, ...worker }],
    ["worker", { ...worker, APPWRITE_SCHEMA_KEY: key }],
  ]) {
    await assert.rejects(
      checkRuntime(role, env, () => assert.fail()),
      /offline|separation/,
    );
  }
});
function mock() {
  const calls = [];
  function make(c) {
    const sdk = connect(c);
    sdk.db.client.call = async (method, url, headers, data) => {
      calls.push([method, url.pathname, data]);
      if (
        url.pathname.includes("/buckets/") &&
        !url.pathname.endsWith("/files")
      )
        return {
          ...(url.pathname.endsWith(publicationBucket.bucketId)
            ? publicationBucket
            : bucket),
          $permissions: [],
        };
      if (url.pathname.endsWith("/transactions")) return { $id: "empty" };
      return { rows: [] };
    };
    return sdk;
  }
  return { calls, make };
}
test("1.8 SDK probes use role-specific metadata and roll back without starting jobs", async () => {
  for (const [role, env, users, files] of [
    ["web", web, 1, 2],
    ["worker", worker, 0, 0],
    ["worker", { ...worker, AGENDA_EMAIL_ENABLED: "true" }, 1, 0],
  ]) {
    const { make, calls } = mock();
    await checkRuntime(role, env, make);
    assert.equal(
      calls.filter(([, path]) => path.endsWith("/users")).length,
      users,
    );
    assert.equal(
      calls.filter(([, path]) => path.endsWith("/files")).length,
      files,
    );
    assert.deepEqual(
      calls
        .filter(([method]) => method !== "get")
        .map(([method, path, data]) => [
          method,
          path,
          JSON.parse(JSON.stringify(data)),
        ]),
      [
        ["post", "/v1/tablesdb/transactions", { ttl: 60 }],
        ["patch", "/v1/tablesdb/transactions/empty", { rollback: true }],
      ],
    );
  }
});
test("domain-free checks stage web events and worker heartbeats and always roll back", async () => {
  for (const [role, env, table] of [
    ["web", web, "events"],
    ["worker", worker, "workers"],
  ]) {
    for (const fail of [false, true]) {
      let staged,
        rolled = false,
        verified = false;
      const { make } = mock();
      const attempt = checkRuntime(
        role,
        { ...env, SITE_ORIGIN: "" },
        (c) => {
          const sdk = make(c);
          const client = sdk.db.client;
          const original = client.call;
          client.call = async (method, url, headers, data) => {
            if (url.pathname.endsWith("/transactions/empty")) {
              assert.equal(data.rollback, true);
              assert.equal(data.commit, undefined);
              rolled = true;
              staged = null;
            }
            if (url.pathname.includes("/tables/" + table + "/rows")) {
              if (method === "post") {
                assert.equal(data.transactionId, "empty");
                assert.equal(
                  role === "worker" ? data.data.status : data.data.actor,
                  role === "worker" ? "Stopped" : "probe",
                );
                staged = { ...data.data, $id: data.rowId };
                return staged;
              }
              if (!url.pathname.endsWith("/rows")) {
                if (rolled) {
                  assert.equal(data.transactionId, undefined);
                  verified = true;
                } else assert.equal(data.transactionId, "empty");
                if (!staged) throw Object.assign(Error(), { code: 404 });
                if (fail) throw Error(key);
                return staged;
              }
            }
            return original(method, url, headers, data);
          };
          return sdk;
        },
        true,
      );
      if (fail) await assert.rejects(attempt, /transaction readback$/);
      else await attempt;
      assert.equal(rolled, true);
      assert.equal(verified, !fail);
    }
  }
});
test("runtime check redacts provider errors", async () => {
  await assert.rejects(
    checkRuntime("web", web, (c) => {
      const sdk = connect(c);
      sdk.db.client.call = async () => {
        throw Error(key);
      };
      return sdk;
    }),
    /^Error: web check failed during gateway rows and private bucket policies$/,
  );
});
test("SDK keeps admin credentials out of guest and session requests and preserves link and messaging fields", async () => {
  const sdk = connect({
    endpoint: base.APPWRITE_ENDPOINT,
    project: "project",
    key,
  });
  const auth = sdk.session("session");
  assert.equal(auth.client.headers["X-Appwrite-Response-Format"], "1.8.0");
  assert.equal(sdk.login.client.headers["X-Appwrite-Key"], key);
  const sent = [];
  for (const client of [auth.client, sdk.guest.client, sdk.messaging.client]) {
    if (client !== sdk.messaging.client)
      assert.equal(client.headers["X-Appwrite-Key"], undefined);
    client.call = async (method, url, headers, data) => sent.push(data);
  }
  const url = base.SITE_ORIGIN + "/auth/verify";
  await auth.createEmailVerification({ url });
  const token = { userId: "reader", secret: "link-secret" };
  await sdk.guest.updateEmailVerification(token);
  await sdk.guest.updateRecovery({ ...token, password: "example-pass" });
  await sdk.messaging.createEmail({
    messageId: "alert",
    subject: "Notice",
    content: "Hello",
    targets: ["target"],
  });
  assert.equal(sent[0].url, url);
  assert.equal(sent[1].secret, token.secret);
  assert.equal(sent[2].password, "example-pass");
  assert.deepEqual(sent[3].targets, ["target"]);
});
