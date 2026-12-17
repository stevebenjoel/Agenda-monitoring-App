import { Query } from "node-appwrite";
import { config } from "./config.mjs";
import { connect, repository } from "./sdk.mjs";
import { hosted } from "./worker.mjs";
import { service } from "./service.mjs";
import { validateBucket } from "./migrate.mjs";
import { publicationBucket } from "./schema.mjs";

export async function checkRuntime(role, env, make = connect) {
  if (!["web", "worker"].includes(role)) throw Error("Choose web or worker");
  const worker = role === "worker";
  const c = config(env, false, worker);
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
    step = "transaction rollback";
    await sdk.db.updateTransaction({ transactionId, rollback: true });
  } catch {
    throw Error(role + " check failed during " + step);
  }
}
if (import.meta.main) {
  try {
    await checkRuntime(process.argv[2], process.env);
    console.log(
      "Connectivity and empty transaction rollback passed. Session changes, file writes and email delivery remain untested.",
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
