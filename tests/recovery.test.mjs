import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  readFile,
  writeFile,
  unlink,
  rmdir,
  readdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import { run, checkRecovery, operationsConfig } from "../backend/recovery.mjs";
import { inspect } from "../backend/archive.mjs";
import { tables, publicationBucket } from "../backend/schema.mjs";
import { config, deploymentId } from "../backend/config.mjs";
import { scan } from "../backend/preflight.mjs";

const key = () => randomBytes(32).toString("hex");
function sdk() {
  const data = Object.fromEntries(tables.map((t) => [t.tableId, []]));
  const buckets = { evidence: [], [publicationBucket.bucketId]: [] };
  function page(rows, queries) {
    const q = queries.map((s) => JSON.parse(s));
    const after = q.find((p) => p.method === "cursorAfter")?.values[0];
    const n = after ? rows.findIndex((r) => r.$id === after) + 1 : 0;
    return rows.slice(n, n + q.find((p) => p.method === "limit").values[0]);
  }
  return {
    data,
    buckets,
    db: {
      listRows: async ({ tableId, queries }) => ({
        rows: page(data[tableId], queries),
      }),
      createRow: async ({ tableId, rowId, data: row, permissions }) => {
        assert.deepEqual(permissions, []);
        data[tableId].push({ $id: rowId, ...row });
      },
      getRow: async ({ tableId, rowId }) =>
        data[tableId].find((r) => r.$id === rowId),
    },
    storage: {
      listFiles: async ({ bucketId, queries }) => ({
        files: page(buckets[bucketId], queries),
      }),
      createFile: async ({ bucketId, fileId, file, permissions }) => {
        assert.deepEqual(permissions, []);
        buckets[bucketId].push({
          $id: fileId,
          name: file.name,
          mimeType: file.type,
          sizeOriginal: file.size,
          body: Buffer.from(await file.arrayBuffer()),
          chunksTotal: 1,
          chunksUploaded: 1,
        });
      },
      getFileDownload: async ({ bucketId, fileId }) =>
        buckets[bucketId].find((f) => f.$id === fileId).body,
    },
  };
}
async function lab(t) {
  const dir = await mkdtemp(join(tmpdir(), "agenda-dr-"));
  t.after(async () => {
    for (const file of await readdir(dir)) await unlink(join(dir, file));
    await rmdir(dir);
  });
  const src = sdk(),
    dest = sdk();
  src.data.events = Array.from({ length: 56 }, (_, i) => ({
    $id: "row" + i,
    actor: "tester",
    subject: "confidential evidence",
    action: "review",
  }));
  src.data.workers.push({
    $id: "w",
    seen: new Date().toISOString(),
    status: "Idle",
    current: "-",
    limits: "{}",
    errors: 0,
  });
  for (const bucketId of Object.keys(src.buckets))
    await src.storage.createFile({
      bucketId,
      fileId: "example",
      permissions: [],
      file: new File(
        [randomBytes(900)],
        bucketId === "evidence" ? "evidence.txt" : "agenda-doc.pdf",
      ),
    });
  src.data.attachments.push({
    $id: "example",
    account: "member",
    requestId: "example",
    bytes: 900,
    digest: createHash("sha256")
      .update(src.buckets.evidence[0].body)
      .digest("hex"),
  });
  const secret = key();
  const env = {
    BACKUP_DIRECTORY: dir,
    BACKUP_ENCRYPTION_KEY: secret,
    APPWRITE_BACKUP_KEY: key(),
    APPWRITE_ENDPOINT: "https://db.example/v1",
    APPWRITE_PROJECT_ID: "source",
    APPWRITE_DATABASE_ID: "db",
    APPWRITE_BUCKET_ID: "evidence",
    SITE_ORIGIN: "https://site.example",
  };
  const execute = (mode, settings = env, probe) =>
    run(
      mode,
      settings,
      (c) => (c.project === "source" ? src : dest),
      async (s, c, apply) => assert.equal(apply, false),
      probe,
    );
  const r = await execute("backup");
  const target = {
    BACKUP_DIRECTORY: dir,
    BACKUP_ENCRYPTION_KEY: secret,
    APPWRITE_RESTORE_KEY: key(),
    DR_APPWRITE_ENDPOINT: env.APPWRITE_ENDPOINT,
    DR_APPWRITE_PROJECT_ID: "isolated",
    DR_APPWRITE_DATABASE_ID: "db",
    DR_APPWRITE_BUCKET_ID: "evidence",
    CONFIRM_EMPTY_RESTORE: "RESTORE-EMPTY-isolated",
    BACKUP_FILE: r.name,
  };
  return {
    src,
    dest,
    secret,
    env,
    target,
    dir,
    execute,
    path: join(dir, r.name),
  };
}
test("encrypted paginated recovery drill restores both stores, verifies content and gates deployment", async (t) => {
  const { src, dest, env, target, execute, path, secret, dir } = await lab(t);
  const bytes = await readFile(path);
  assert.ok(!bytes.includes("confidential evidence"));
  assert.ok(!bytes.includes(env.APPWRITE_BACKUP_KEY));
  assert.equal((await execute("verify")).rows, 58);
  await assert.rejects(execute("ready"), /drill/);
  await assert.rejects(
    execute("restore", {
      ...target,
      DR_APPWRITE_PROJECT_ID: "source",
      CONFIRM_EMPTY_RESTORE: "RESTORE-EMPTY-source",
    }),
  );
  await assert.rejects(
    execute("restore", { ...target, CONFIRM_EMPTY_RESTORE: "" }),
  );
  assert.equal((await execute("restore", target)).files, 2);
  assert.deepEqual(dest.data, src.data);
  assert.deepEqual(dest.buckets, src.buckets);
  await assert.rejects(execute("restore", target));
  const probe = async (url) =>
    new Response(
      JSON.stringify({
        status: "ready",
        deployment: deploymentId(operationsConfig(env)),
      }),
      {
        status: url.endsWith("/ready") ? 200 : 401,
        headers: {
          "cache-control": "no-store",
          "strict-transport-security": "max-age=31536000",
          "content-security-policy": "frame-ancestors 'none'",
          "x-request-id": "test",
        },
      },
    );
  assert.equal((await execute("ready", env, probe)).gateway, true);
  await assert.rejects(
    execute("ready", env, async () => new Response("ok")),
    /Gateway/,
  );
  src.data.workers[0].status = "Degraded";
  await assert.rejects(execute("ready", env, probe), /Worker/);
  const proof = JSON.parse(
    await readFile(
      join(
        dir,
        (await readdir(dir)).find((f) => f.endsWith(".drill")),
      ),
      "utf8",
    ),
  );
  const summary = await inspect(path, secret);
  assert.throws(
    () =>
      checkRecovery(
        operationsConfig(env),
        summary,
        proof,
        secret,
        Date.now() + 25 * 3600000,
      ),
    /Fresh/,
  );
  proof.result.elapsed++;
  assert.throws(
    () => checkRecovery(operationsConfig(env), summary, proof, secret),
    /drill/,
  );
});
test("wrong key, truncation, altered or appended bytes fail before the first restore write", async (t) => {
  const { execute, path, target, dest } = await lab(t);
  await assert.rejects(
    execute("verify", { ...target, BACKUP_ENCRYPTION_KEY: key() }),
  );
  const bytes = await readFile(path),
    changed = Buffer.from(bytes);
  changed[changed.length - 4] ^= 2;
  for (const sample of [
    bytes.subarray(0, -1),
    changed,
    Buffer.concat([bytes, Buffer.from("extra")]),
  ]) {
    await writeFile(path, sample);
    await assert.rejects(execute("restore", target));
    assert.equal(dest.buckets.evidence.length, 0);
    assert.equal(dest.data.events.length, 0);
  }
});
test("backup fails closed without settings, rejects unknown fields and segregates runtime secrets", async (t) => {
  let contacted = false;
  await assert.rejects(
    run("backup", {}, () => {
      contacted = true;
    }),
  );
  assert.equal(contacted, false);
  const { src, env, execute, dir } = await lab(t);
  src.buckets.evidence[0].body[0] ^= 1;
  await assert.rejects(execute("backup"));
  src.buckets.evidence.splice(0);
  await assert.rejects(execute("backup"));
  src.data.events[0].unexpected = "unmanaged";
  await assert.rejects(execute("backup"));
  assert.equal(
    (await readdir(dir)).filter((n) => n.endsWith(".agbk")).length,
    1,
  );
  assert.throws(() => operationsConfig({ ...env, APPWRITE_API_KEY: key() }));
  assert.throws(() =>
    config({ ...env, BACKEND_MODE: "appwrite", APPWRITE_API_KEY: key() }),
  );
  assert.throws(() => scan("ag19_" + "x".repeat(43), "fixture"));
  assert.throws(() => scan("sk-or-" + "x".repeat(40), "fixture"));
  assert.throws(() => scan("ARD_AI_KEY=" + "x".repeat(40), "fixture"));
  scan("APPWRITE_API_KEY=\nAPPWRITE_WORKER_KEY=\n", "blank template");
});
