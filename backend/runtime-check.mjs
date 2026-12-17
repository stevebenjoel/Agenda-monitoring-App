import { Query } from "node-appwrite";
import { randomUUID } from "node:crypto";
import { director } from "./director.mjs";
import { config } from "./config.mjs";
import { connect, repository } from "./sdk.mjs";
import { hosted } from "./worker.mjs";
import { service } from "./service.mjs";
import { validateBucket } from "./migrate.mjs";
import { publicationBucket } from "./schema.mjs";

export async function checkRuntime(role, env, make = connect, probe = false) {
  if (!["web", "worker"].includes(role)) throw Error("Choose web or worker");
  const worker = role === "worker";
  // This origin is confined to the probe. No HTTP listener or email is started.
  const c = config(
    probe && !worker && !env.SITE_ORIGIN
      ? { ...env, SITE_ORIGIN: "https://localhost" }
      : env,
    false,
    worker,
  );
  if (!c) throw Error("Runtime is offline");
  const sdk = make(c);
  const queries = [Query.limit(1)];
  let step = "service configuration";
  try {
    if (worker) {
      hosted(env, () => sdk);
      step = "worker rows";
      await repository(sdk.db, c.databaseId).list("workers", {}, 1);
      step = "private export bucket";
      validateBucket(
        await sdk.storage.getBucket({ bucketId: publicationBucket.bucketId }),
        publicationBucket,
      );
    } else {
      step = "gateway rows and private bucket policies";
      await service(c, sdk).ready();
      step = "file metadata";
      for (const bucketId of [c.bucketId, publicationBucket.bucketId])
        await sdk.storage.listFiles({ bucketId, queries });
    }
    if (!worker || env.AGENDA_EMAIL_ENABLED === "true") {
      step = "user lookup";
      await sdk.users.list({ queries });
    }
    step = "transaction creation";
    const { $id: transactionId } = await sdk.db.createTransaction({ ttl: 60 });
    if (!transactionId) throw Error("Missing transaction ID");
    const id = randomUUID();
    const table = worker ? "workers" : "events";
    try {
      if (probe) {
        step = "staged row write";
        const tx = repository(sdk.db, c.databaseId, transactionId);
        if (worker) await director(tx, { agent: id }).heartbeat("Stopped");
        else
          await tx.add(table, id, {
            actor: "probe",
            action: "Gateway check",
            subject: "-",
          });
        step = "transaction readback";
        const row = await tx.get(table, id);
        if (
          row?.$id !== id ||
          (worker ? row.status !== "Stopped" : row.actor !== "probe")
        )
          throw Error();
      }
      step = "transaction rollback";
    } finally {
      await sdk.db
        .updateTransaction({ transactionId, rollback: true })
        .catch(() => {
          step = "transaction rollback";
          throw Error();
        });
    }
    if (probe) {
      step = "rollback verification";
      if (await repository(sdk.db, c.databaseId).get(table, id)) throw Error();
    }
  } catch {
    throw Error(role + " check failed during " + step);
  }
}
if (import.meta.main) {
  try {
    const probe = process.argv.includes("--probe");
    await checkRuntime(process.argv[2], process.env, connect, probe);
    console.log(
      probe
        ? "Connectivity, staged write, readback and rollback verified."
        : "Connectivity and empty transaction rollback passed. Session changes, file writes and email delivery remain untested.",
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
