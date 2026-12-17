import { createHmac } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { join, isAbsolute } from "node:path";
import { lstat, readdir, readFile, writeFile } from "node:fs/promises";
import { backup, restore, inspect, source } from "./archive.mjs";
import { config, deploymentId } from "./config.mjs";
import { connect, repository } from "./sdk.mjs";
import { migrate } from "./migrate.mjs";

const hour = 3600000;
class GateFailure extends Error {}
function requireCheck(ok, message) {
  if (!ok) throw new GateFailure(message);
}
const archiveName =
  /^agenda-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[a-f0-9]{32}\.agbk$/;
function sign(result, secret) {
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update("agenda-drill-v1\n" + JSON.stringify(result))
    .digest("hex");
}
export function checkRecovery(c, summary, receipt, secret, now = Date.now()) {
  const current = (ts, age) =>
    Date.parse(ts) <= now && now - Date.parse(ts) <= age;
  requireCheck(
    isDeepStrictEqual(summary.source, source(c)) &&
      current(summary.created, 24 * hour),
    "Fresh backup required",
  );
  const r = receipt?.result;
  requireCheck(
    r &&
      receipt.mac === sign(r, secret) &&
      isDeepStrictEqual(r.source, source(c)) &&
      r.deployment === deploymentId(c) &&
      r.target !== c.project &&
      current(r.completed, 30 * 24 * hour) &&
      r.elapsed >= 0 &&
      r.elapsed <= 4 * hour,
    "Recent isolated restore drill required",
  );
}
export function operationsConfig(env, target = false) {
  const credential = target ? "APPWRITE_RESTORE_KEY" : "APPWRITE_BACKUP_KEY";
  const prefix = target ? "DR_" : "";
  for (const name of [
    "APPWRITE_API_KEY",
    "APPWRITE_WORKER_KEY",
    "APPWRITE_SCHEMA_KEY",
    target ? "APPWRITE_BACKUP_KEY" : "APPWRITE_RESTORE_KEY",
  ]) {
    requireCheck(!env[name]?.trim(), "Separate the operations credentials");
  }
  const c = config(
    {
      APPWRITE_SCHEMA_KEY: env[credential],
      ...Object.fromEntries(
        [
          "APPWRITE_ENDPOINT",
          "APPWRITE_PROJECT_ID",
          "APPWRITE_DATABASE_ID",
          "APPWRITE_BUCKET_ID",
        ].map((k) => [k, env[prefix + k]]),
      ),
    },
    true,
  );
  requireCheck(
    c.key !== env.BACKUP_ENCRYPTION_KEY,
    "Dedicated encryption key required",
  );
  return c;
}
export async function run(
  mode,
  env,
  make = connect,
  checkSchema = migrate,
  probe = fetch,
) {
  const dir = env.BACKUP_DIRECTORY,
    secret = env.BACKUP_ENCRYPTION_KEY;
  requireCheck(
    isAbsolute(dir || "") && /^[a-f0-9]{64}$/.test(secret),
    "Configure backup directory and key",
  );
  requireCheck(
    (await lstat(dir)).isDirectory(),
    "Mount a private backup directory",
  );
  requireCheck(
    ["backup", "verify", "restore", "ready"].includes(mode),
    "Invalid operation",
  );
  const selected = env.BACKUP_FILE;
  async function file() {
    const name =
      mode === "restore" || (mode === "verify" && selected)
        ? selected
        : (await readdir(dir))
            .filter((n) => archiveName.test(n))
            .sort()
            .at(-1);
    requireCheck(archiveName.test(name), "Select a completed backup");
    const path = join(dir, name);
    requireCheck((await lstat(path)).isFile(), "Regular archive required");
    return path;
  }
  if (mode === "verify") {
    const { created, rows, files } = await inspect(await file(), secret);
    return { created, rows, files };
  }
  const c = operationsConfig(env, mode === "restore");
  const sdk = make(c),
    start = Date.now();
  await checkSchema(sdk, c, false);
  if (mode === "backup") {
    const { name, rows, files } = await backup(sdk, c, dir, secret);
    return { name, rows, files };
  }
  if (mode === "restore") {
    const path = await file();
    const summary = await restore(
      sdk,
      c,
      path,
      secret,
      env.CONFIRM_EMPTY_RESTORE,
    );
    const result = {
      ...summary,
      deployment: deploymentId(summary.source),
      target: c.project,
      completed: new Date().toISOString(),
      elapsed: Date.now() - start,
    };
    await writeFile(
      path + "." + start + ".drill",
      JSON.stringify({ result, mac: sign(result, secret) }),
      { flag: "wx", mode: 0o600 },
    );
    return {
      rows: summary.rows,
      files: summary.files,
      elapsedMs: result.elapsed,
    };
  }
  const summary = await inspect(await file(), secret);
  const name = (await readdir(dir))
    .filter((n) => /^agenda-[\dTZ-]+-[a-f0-9]{32}\.agbk\.\d+\.drill$/.test(n))
    .sort((a, b) => Number(a.split(".").at(-2)) - Number(b.split(".").at(-2)))
    .at(-1);
  requireCheck(name, "Restore drill missing");
  const receipt = JSON.parse(await readFile(join(dir, name), "utf8"));
  checkRecovery(c, summary, receipt, secret);
  const [worker] = await repository(sdk.db, c.databaseId).list(
    "workers",
    {},
    1,
    "seen",
  );
  const age = Date.now() - Date.parse(worker?.seen);
  requireCheck(
    ["Processing", "Idle"].includes(worker?.status) && age >= 0 && age < 90000,
    "Worker unavailable",
  );
  const origin = new URL(env.SITE_ORIGIN);
  requireCheck(
    origin.protocol === "https:" && origin.origin === env.SITE_ORIGIN,
    "Canonical HTTPS origin required",
  );
  for (const [path, status] of [
    ["/ready", 200],
    ["/api/v1/developer/data/countries", 401],
    ["/api/dashboard", 401],
  ]) {
    const r = await probe(origin.origin + path, {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    requireCheck(
      r.status === status &&
        r.headers.get("cache-control") === "no-store" &&
        r.headers.get("strict-transport-security") &&
        r.headers
          .get("content-security-policy")
          ?.includes("frame-ancestors 'none'") &&
        r.headers.get("x-request-id"),
      "Gateway check failed",
    );
    if (path === "/ready") {
      const status = await r.json();
      requireCheck(
        status.status === "ready" && status.deployment === deploymentId(c),
        "Wrong gateway or schema",
      );
    } else await r.body?.cancel();
  }
  return {
    schema: true,
    worker: true,
    gateway: true,
    backup: summary.created,
    drill: receipt.result.completed,
  };
}
if (import.meta.main) {
  const mode = process.argv[2];
  const stop = new AbortController();
  if (mode === "schedule") {
    for (const signal of ["SIGINT", "SIGTERM"])
      process.on(signal, () => stop.abort());
  }
  do {
    try {
      const result = await run(
        mode === "schedule" ? "backup" : mode,
        process.env,
      );
      console.log(JSON.stringify({ ok: true, ...result }));
    } catch (error) {
      console.error(
        error instanceof GateFailure
          ? error.message
          : "Operations check failed. Check isolated credentials, schema, storage, recovery evidence and service health.",
      );
      process.exitCode = 1;
      break;
    }
    if (mode !== "schedule") break;
    await sleep(12 * hour, null, { signal: stop.signal }).catch(() => {});
  } while (!stop.signal.aborted);
}
