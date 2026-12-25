import assert from "node:assert/strict";
import { tables } from "../backend/schema.mjs";
import {
  director,
  command,
  enqueue,
  options,
  monitor,
} from "../backend/director.mjs";
export function fixture() {
  let now = Date.UTC(2026, 11, 20),
    rows = new Map(tables.map((t) => [t.tableId, new Map()]));
  let lock = Promise.resolve();
  const db = {
    async transaction(fn) {
      const operation = lock.then(async () => {
        const initial = structuredClone(rows);
        try {
          return await fn(db);
        } catch (e) {
          rows = initial;
          throw e;
        }
      });
      lock = operation.catch(() => {});
      return operation;
    },
    async get(t, id) {
      return structuredClone(rows.get(t).get(id));
    },
    async remove(t, id) {
      rows.get(t).delete(id);
    },
    async add(t, id, data) {
      const cols = tables.find((table) => table.tableId === t).columns;
      if (rows.get(t).has(id))
        throw Object.assign(Error("Conflict"), { code: 409 });
      if (t !== "profiles") {
        assert.deepEqual(
          Object.keys(data).sort(),
          cols.map((col) => col.key).sort(),
        );
        for (const col of cols)
          if (col.size)
            assert.ok(
              typeof data[col.key] === "string" &&
                data[col.key].length <= col.size,
              t + "." + col.key,
            );
      }
      rows.get(t).set(id, {
        $id: id,
        $updatedAt: new Date(now).toISOString(),
        ...structuredClone(data),
      });
    },
    async patch(t, id, patch) {
      const row = rows.get(t).get(id);
      if (patch.checkpoint) assert.ok(patch.checkpoint.length <= 11500);
      Object.assign(row, structuredClone(patch));
    },
    async list(t, where = {}, limit = 2000, order = "$createdAt", after) {
      return structuredClone(
        [...rows.get(t).values()]
          .reverse()
          .filter((row) =>
            Object.entries(where).every(([k, v]) =>
              Array.isArray(v) ? v.includes(row[k]) : row[k] === v,
            ),
          )
          .filter(
            (_, i, items) =>
              !after || i > items.findIndex((r) => r.$id === after),
          )
          .slice(0, limit),
      );
    },
    async count(t, where) {
      return (await db.list(t, where)).length;
    },
    async due(t, column, at, n) {
      return (await db.list(t))
        .filter((r) => r[column] <= at)
        .sort((a, b) => a[column].localeCompare(b[column]))
        .slice(0, n);
    },
  };
  // Explicit test grant for existing paid paths. Production defaults deny AI.
  rows
    .get("spendPolicy")
    .set("director", {
      $id: "director",
      revision: 1,
      economy: false,
      news: true,
      research: true,
      reports: true,
      questions: true,
      surveys: true,
      feedback: true,
      translations: true,
      tavily: true,
      remaining: 20,
      expires: new Date(now + 86400000).toISOString(),
    });
  const admin = {
    account: "admin",
    permissions: ["manage", "research", "review", "audit"],
  };
  const staff = { account: "author", permissions: ["research"] };
  rows.get("profiles").set("author", { $id: "author", role: "Researcher" });
  const request = (id = "job", patch = {}) => {
    const mission = {
      actor: "author",
      period: 2024,
      region: "West Africa",
      objective: "Electricity access",
      cap: 20,
      depth: "Rapid",
      country: "NGA",
      ...patch,
    };
    return db.transaction((t) =>
      enqueue(t, id, mission, options(mission), now),
    );
  };
  return {
    db,
    admin,
    staff,
    request,
    clock: () => now,
    advance: (n) => (now += n),
    run: (opts = {}) => director(db, { clock: () => now, ...opts }),
    act: (x, a = admin) => db.transaction((t) => command(t, a, x, now)),
    view: (a = admin) => monitor(db, a, now),
  };
}
export async function ticks(worker, n = 5) {
  for (let i = 0; i < n; i++) await worker.tick();
}
