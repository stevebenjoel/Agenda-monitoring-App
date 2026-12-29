import {
  Client,
  Account,
  Users,
  Messaging,
  Storage,
  TablesDB,
  Query,
} from "node-appwrite";
export function connect(c) {
  const client = () =>
    new Client().setEndpoint(c.endpoint).setProject(c.project);
  const admin = client().setKey(c.key);
  return {
    db: new TablesDB(admin),
    storage: new Storage(admin),
    users: new Users(admin),
    messaging: new Messaging(admin),
    login: new Account(admin),
    guest: new Account(client()),
    session: (secret) => new Account(client().setSession(secret)),
  };
}

export async function optional(job) {
  try {
    return await job();
  } catch (e) {
    if (e.code === 404) return null;
    throw e;
  }
}
export function repository(db, databaseId, transactionId) {
  const table = (tableId) => ({ databaseId, tableId, transactionId });
  return {
    async due(t, column, at, limit = 8) {
      const queries = [
        Query.lessThanEqual(column, at),
        Query.orderAsc(column),
        Query.limit(limit),
      ];
      return (await db.listRows({ ...table(t), queries, total: false })).rows;
    },
    get: (t, rowId) => optional(() => db.getRow({ ...table(t), rowId })),
    add: (t, rowId, data) =>
      db.createRow({ ...table(t), rowId, data, permissions: [] }),
    patch: (t, rowId, data) => db.updateRow({ ...table(t), rowId, data }),
    remove: (t, rowId) => db.deleteRow({ ...table(t), rowId }),
    async list(t, where = {}, limit = 2000, order = "$createdAt", after) {
      const rows = [];
      while (rows.length < limit) {
        const size = Math.min(100, limit - rows.length);
        const queries = [
          ...Object.entries(where).map(([k, v]) =>
            Query.equal(k, Array.isArray(v) ? v : [v]),
          ),
          Query.orderDesc(order),
          Query.limit(size),
        ];
        const cursor = rows.at(-1)?.$id ?? after;
        if (cursor) queries.push(Query.cursorAfter(cursor));
        const response = await db.listRows({
          ...table(t),
          queries,
          total: false,
        });
        rows.push(...response.rows);
        if (response.rows.length < size) break;
      }
      return rows;
    },
    async count(t, where = {}) {
      const filters = Object.entries(where).map(([k, v]) =>
        Query.equal(k, Array.isArray(v) ? v : [v]),
      );
      const { total } = await db.listRows({
        ...table(t),
        queries: [...filters, Query.limit(1)],
        total: true,
      });
      // Self-hosted Appwrite caps totals. Skip the known prefix once, then
      // count only overflow IDs in creation order so new arrivals append.
      if (total !== 5000) return total;
      let count = total;
      let cursor;
      const seen = new Set();
      for (;;) {
        const { rows } = await db.listRows({
          ...table(t),
          queries: [
            ...filters,
            Query.select(["$id"]),
            Query.orderAsc("$createdAt"),
            Query.limit(500),
            cursor ? Query.cursorAfter(cursor) : Query.offset(total),
          ],
          total: false,
        });
        if (!rows.length) return count;
        cursor = rows.at(-1).$id;
        if (!cursor || seen.has(cursor)) throw new Error("Count cursor stalled");
        seen.add(cursor);
        count += rows.length;
      }
    },
    async transaction(fn) {
      const { $id: id } = await db.createTransaction({ ttl: 60 });
      try {
        const tx = repository(db, databaseId, id);
        tx.deskEnabled = this?.deskEnabled === true;
        const result = await fn(tx);
        await db.updateTransaction({ transactionId: id, commit: true });
        return result;
      } catch (e) {
        await db
          .updateTransaction({ transactionId: id, rollback: true })
          .catch(() => {});
        throw e;
      }
    },
  };
}
