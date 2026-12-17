import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { open, rename } from "node:fs/promises";
import { join } from "node:path";
import { gzip, gunzip } from "node:zlib";
import { promisify, isDeepStrictEqual } from "node:util";
import { Query } from "node-appwrite";
import { tables, bucket, publicationBucket } from "./schema.mjs";
import { validId } from "./config.mjs";

const compress = promisify(gzip),
  expand = promisify(gunzip);
const schema = { tables, bucket, publicationBucket };
const magic = Buffer.from("AGENDA01");
const max = 12 * 1024 * 1024;
const sha = (b) => createHash("sha256").update(b).digest("hex");
function requireValid(ok) {
  if (!ok) throw Error("Archive verification failed");
}
function encodeKey(hex) {
  requireValid(typeof hex === "string" && /^[0-9a-f]{64}$/.test(hex));
  return Buffer.from(hex, "hex");
}
export function source(c) {
  return {
    project: c.project,
    databaseId: c.databaseId,
    bucketId: c.bucketId,
    endpoint: c.endpoint,
  };
}
function aad(nonce, i) {
  return Buffer.concat([magic, nonce, Buffer.from(String(i))]);
}
async function read(fd, size, position) {
  const bytes = Buffer.alloc(size);
  let n = 0;
  while (n < size) {
    const r = await fd.read(bytes, n, size - n, position + n);
    requireValid(r.bytesRead > 0);
    n += r.bytesRead;
  }
  return bytes;
}
async function write(fd, bytes) {
  let n = 0;
  while (n < bytes.length) {
    const r = await fd.write(bytes, n, bytes.length - n);
    requireValid(r.bytesWritten > 0);
    n += r.bytesWritten;
  }
}
const stores = (c) => [c.bucketId, publicationBucket.bucketId];
function fields(table, row) {
  const data = {};
  for (const { key } of table.columns) {
    requireValid(Object.hasOwn(row, key) && row[key] !== undefined);
    data[key] = row[key];
  }
  requireValid(
    Object.keys(row).every((k) => k.startsWith("$") || Object.hasOwn(data, k)),
  );
  return data;
}
async function* records(sdk, c) {
  for (const table of tables) {
    const { tableId } = table;
    let cursor;
    do {
      const queries = [Query.orderAsc("$createdAt"), Query.limit(25)];
      if (cursor) queries.push(Query.cursorAfter(cursor));
      const { rows } = await sdk.db.listRows({
        databaseId: c.databaseId,
        tableId,
        queries,
        total: false,
      });
      if (!rows.length) break;
      const data = rows.map((r) => ({ id: r.$id, data: fields(table, r) }));
      yield { tableId, rows: data };
      requireValid(cursor !== data.at(-1).id);
      cursor = data.at(-1).id;
      if (rows.length < 25) break;
    } while (cursor);
  }
  for (const [store, bucketId] of stores(c).entries()) {
    let cursor;
    do {
      const queries = [Query.orderAsc("$createdAt"), Query.limit(25)];
      if (cursor) queries.push(Query.cursorAfter(cursor));
      const { files } = await sdk.storage.listFiles({
        bucketId,
        queries,
        total: false,
      });
      for (const f of files) {
        const { $id: fileId, name, mimeType, sizeOriginal } = f;
        requireValid(
          sizeOriginal <=
            (store ? publicationBucket : bucket).maximumFileSize &&
            f.chunksUploaded === f.chunksTotal,
        );
        const bytes = Buffer.from(
          await sdk.storage.getFileDownload({ bucketId, fileId }),
        );
        requireValid(bytes.length === sizeOriginal);
        yield {
          store,
          fileId,
          name,
          mimeType,
          bytes: bytes.toString("base64"),
          digest: sha(bytes),
        };
      }
      if (files.length < 25) break;
      requireValid(cursor !== files.at(-1).$id);
      cursor = files.at(-1).$id;
    } while (cursor);
  }
}
export async function backup(sdk, c, dir, hex) {
  const secret = encodeKey(hex),
    nonce = randomBytes(16),
    created = new Date().toISOString();
  const name =
    "agenda-" +
    created.replace(/[:.]/g, "-") +
    "-" +
    nonce.toString("hex") +
    ".agbk";
  const path = join(dir, name),
    tmp = path + ".partial";
  const fd = await open(tmp, "wx", 0o600);
  let index = 0,
    rows = 0,
    files = 0;
  async function put(record) {
    const input = Buffer.from(JSON.stringify(record));
    requireValid(input.length <= max);
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", secret, iv);
    cipher.setAAD(aad(nonce, index++));
    const ciphertext = Buffer.concat([
      cipher.update(await compress(input)),
      cipher.final(),
    ]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(ciphertext.length);
    await write(
      fd,
      Buffer.concat([length, iv, cipher.getAuthTag(), ciphertext]),
    );
  }
  try {
    await write(fd, Buffer.concat([magic, nonce]));
    await put({ source: source(c), created, schema });
    for await (const record of records(sdk, c)) {
      if (record.rows) rows += record.rows.length;
      else files++;
      await put(record);
    }
    await put({ end: true, rows, files });
    await fd.sync();
  } finally {
    await fd.close();
  }
  const summary = await inspect(tmp, hex);
  await rename(tmp, path);
  return { name, ...summary };
}
async function scan(fd, secret, consume, expectedNonce) {
  const { size } = await fd.stat();
  const head = await read(fd, 24, 0);
  requireValid(head.subarray(0, 8).equals(magic));
  const nonce = head.subarray(8);
  const requiredFiles = new Map();
  if (expectedNonce) requireValid(nonce.equals(expectedNonce));
  let i = 0,
    pos = 24,
    header,
    rows = 0,
    files = 0;
  while (pos < size) {
    const prefix = await read(fd, 32, pos),
      length = prefix.readUInt32BE();
    requireValid(length > 0 && length <= max && pos + 32 + length <= size);
    const decipher = createDecipheriv(
      "aes-256-gcm",
      secret,
      prefix.subarray(4, 16),
    );
    decipher.setAAD(aad(nonce, i++));
    decipher.setAuthTag(prefix.subarray(16));
    const block = Buffer.concat([
      decipher.update(await read(fd, length, pos + 32)),
      decipher.final(),
    ]);
    pos += length + 32;
    const r = JSON.parse(
      (await expand(block, { maxOutputLength: max })).toString("utf8"),
    );
    if (i === 1) {
      requireValid(
        isDeepStrictEqual(schema, r.schema) &&
          validId(r.source.project) &&
          Number.isFinite(Date.parse(r.created)),
      );
      header = r;
      continue;
    }
    if (r.end) {
      requireValid(
        pos === size &&
          r.rows === rows &&
          r.files === files &&
          !requiredFiles.size,
      );
      return {
        nonce,
        source: header.source,
        created: header.created,
        rows,
        files,
      };
    }
    if (r.rows) {
      const table = tables.find((t) => t.tableId === r.tableId);
      requireValid(table && Array.isArray(r.rows) && r.rows.length <= 25);
      for (const row of r.rows) {
        requireValid(validId(row.id));
        fields(table, row.data);
        if (r.tableId === "attachments")
          requiredFiles.set("0:" + row.id, {
            digest: row.data.digest,
            size: row.data.bytes,
          });
        if (r.tableId === "publications") {
          const refs = JSON.parse(row.data.files);
          if (row.data.state === "Public") requireValid(refs.pdf && refs.pptx);
          for (const file of Object.values(refs))
            requiredFiles.set("1:" + file.fileId, file);
        }
      }
      rows += r.rows.length;
    } else {
      requireValid(
        [0, 1].includes(r.store) &&
          validId(r.fileId) &&
          typeof r.name === "string" &&
          !/[\\/\x00-\x1f]/.test(r.name) &&
          sha(Buffer.from(r.bytes, "base64")) === r.digest,
      );
      const reference = r.store + ":" + r.fileId;
      const expected = requiredFiles.get(reference);
      if (expected) {
        requireValid(
          expected.digest === r.digest &&
            expected.size === Buffer.byteLength(r.bytes, "base64"),
        );
        requiredFiles.delete(reference);
      }
      files++;
    }
    if (consume) await consume(r);
  }
  throw Error("Incomplete archive");
}
export async function inspect(path, hex) {
  const fd = await open(path, "r");
  try {
    const { nonce, ...summary } = await scan(fd, encodeKey(hex));
    return summary;
  } finally {
    await fd.close();
  }
}
export async function restore(sdk, c, path, hex, confirmation) {
  const fd = await open(path, "r"),
    secret = encodeKey(hex);
  try {
    const { nonce, ...summary } = await scan(fd, secret);
    requireValid(
      c.project !== summary.source.project &&
        confirmation === "RESTORE-EMPTY-" + c.project,
    );
    for (const { tableId } of tables) {
      const { rows } = await sdk.db.listRows({
        databaseId: c.databaseId,
        tableId,
        queries: [Query.limit(1)],
        total: false,
      });
      requireValid(!rows.length);
    }
    for (const bucketId of stores(c)) {
      const { files } = await sdk.storage.listFiles({
        bucketId,
        queries: [Query.limit(1)],
        total: false,
      });
      requireValid(!files.length);
    }
    await scan(
      fd,
      secret,
      async (r) => {
        if (r.rows) {
          const table = tables.find((t) => t.tableId === r.tableId);
          for (const { id, data } of r.rows) {
            const p = {
              databaseId: c.databaseId,
              tableId: r.tableId,
              rowId: id,
            };
            await sdk.db.createRow({ ...p, data, permissions: [] });
            requireValid(
              isDeepStrictEqual(fields(table, await sdk.db.getRow(p)), data),
            );
          }
        } else {
          const p = { bucketId: stores(c)[r.store], fileId: r.fileId };
          await sdk.storage.createFile({
            ...p,
            file: new File([Buffer.from(r.bytes, "base64")], r.name, {
              type: r.mimeType,
            }),
            permissions: [],
          });
          requireValid(
            sha(Buffer.from(await sdk.storage.getFileDownload(p))) === r.digest,
          );
        }
      },
      nonce,
    );
    return summary;
  } finally {
    await fd.close();
  }
}
