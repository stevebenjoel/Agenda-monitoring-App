import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { publicationBucket } from "../backend/schema.mjs";
import {
  library,
  publicationAction,
  publicationTick,
} from "../backend/publications.mjs";
export const draft = {
  action: "draft",
  place: "NGA",
  metric: "all",
  year: 2024,
  base: 2015,
  cadence: "Off",
};
export function publishing() {
  const f = fixture(),
    files = new Map();
  const storage = {
    getBucket: async () => ({ ...publicationBucket, $permissions: [] }),
    createFile: async ({ bucketId, fileId, file, permissions }) => {
      assert.equal(bucketId, publicationBucket.bucketId);
      assert.deepEqual(permissions, []);
      files.set(fileId, Buffer.from(await file.arrayBuffer()));
    },
    getFileDownload: async ({ fileId }) => files.get(fileId),
    deleteFile: async ({ fileId }) => files.delete(fileId),
  };
  return {
    ...f,
    storage,
    files,
    act: (a, x) =>
      f.db.transaction((t) => publicationAction(t, a, x, f.clock())),
    read: (a, id, format) => library(f.db, storage, a, id, format),
    tick: () => publicationTick(f.db, storage, f.clock),
  };
}
