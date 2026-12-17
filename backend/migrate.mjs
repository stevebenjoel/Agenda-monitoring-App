import { setTimeout as sleep } from "node:timers/promises";
import { config } from "./config.mjs";
import { connect, optional } from "./sdk.mjs";
import { tables, bucket, publicationBucket } from "./schema.mjs";
function assert(value, label) {
  if (!value) throw Error("Schema mismatch: " + label);
}
function privateResource(value, flag, label) {
  assert(
    value.enabled === true &&
      value[flag] === false &&
      Array.isArray(value.$permissions) &&
      value.$permissions.length === 0,
    label + " access",
  );
}
export function validateBucket(v, policy = bucket) {
  privateResource(v, "fileSecurity", "bucket");
  assert(
    v.encryption === true &&
      v.antivirus === true &&
      v.maximumFileSize === policy.maximumFileSize &&
      v.allowedFileExtensions?.slice().sort().join(",") ===
        policy.allowedFileExtensions.join(","),
    "bucket policy",
  );
}
export async function migrate(
  { db, storage },
  { databaseId, bucketId },
  apply = false,
) {
  async function ensure(label, get, create, wait = false) {
    let value = await optional(get);
    if (!value) {
      assert(apply, label + " missing");
      value = await create();
    }
    if (wait) {
      for (
        let i = 0;
        i < 60 && ["processing", "pending"].includes(value.status);
        i++
      ) {
        await sleep(1000);
        value = await get();
      }
      assert(value.status === "available", label + " unavailable");
    }
    return value;
  }
  const database = await ensure(
    "database",
    () => db.get({ databaseId }),
    () => db.create({ databaseId, name: "Agenda Monitor", enabled: true }),
  );
  assert(
    bucketId !== publicationBucket.bucketId,
    "separate publication bucket",
  );
  assert(database.enabled === true, "database disabled");
  for (const { tableId, columns, indexes } of tables) {
    const table = { databaseId, tableId };
    const current = await ensure(
      tableId,
      () => db.getTable(table),
      () =>
        db.createTable({
          ...table,
          name: tableId,
          permissions: [],
          rowSecurity: false,
          enabled: true,
        }),
    );
    privateResource(current, "rowSecurity", tableId);
    for (const { type, ...params } of columns) {
      const { key } = params,
        label = tableId + "." + key;
      const method =
        "create" + type[0].toUpperCase() + type.slice(1) + "Column";
      const col = await ensure(
        label,
        () => db.getColumn({ ...table, key }),
        () => db[method]({ ...table, ...params }),
        true,
      );
      assert(
        (col.type === type || (type === "float" && col.type === "double")) &&
          col.required === params.required &&
          !col.array &&
          (!params.size || params.size === col.size),
        label,
      );
    }
    for (const idx of indexes) {
      const label = tableId + "." + idx.key;
      const actual = await ensure(
        label,
        () => db.getIndex({ ...table, key: idx.key }),
        () => db.createIndex({ ...table, ...idx }),
        true,
      );
      assert(
        actual.type === idx.type &&
          actual.columns.join(",") === idx.columns.join(","),
        label,
      );
    }
  }
  validateBucket(
    await ensure(
      "bucket",
      () => storage.getBucket({ bucketId }),
      () => storage.createBucket({ bucketId, ...bucket }),
    ),
  );
  validateBucket(
    await ensure(
      "publication bucket",
      () => storage.getBucket({ bucketId: publicationBucket.bucketId }),
      () => storage.createBucket(publicationBucket),
    ),
    publicationBucket,
  );
}
if (import.meta.main) {
  const mode = process.argv[2] || "plan";
  if (mode === "plan") {
    console.log(
      JSON.stringify(
        { version: 13, tables, bucket, publicationBucket },
        null,
        2,
      ),
    );
  } else {
    try {
      assert(["check", "apply"].includes(mode), "unknown mode");
      const c = config(process.env, true);
      await migrate(connect(c), c, mode === "apply");
      console.log("Schema v13 verified.");
    } catch (e) {
      console.error(
        e.message?.startsWith("Schema mismatch:") ||
          e.message?.startsWith("Invalid or missing")
          ? e.message
          : "Appwrite schema request failed (" + (e.code || "transport") + ").",
      );
      process.exitCode = 1;
    }
  }
}
