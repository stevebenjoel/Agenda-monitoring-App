import test from "node:test";
import { Query } from "node-appwrite";
import { repository } from "../backend/sdk.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { sample, grant } from "./publisher-fixture.mjs";
import { start } from "./supervision-fixture.mjs";
import { archiveTick } from "../backend/metadata-archive.mjs";
import { analysisId, storyDigest } from "../backend/news-projects.mjs";
import { newsView } from "../backend/news.mjs";
import { scope, readiness, inspectStory } from "../backend/preflight-news.mjs";
import { controls, iso, key } from "../backend/spending.mjs";
import { extractClaim, compareClaim } from "../backend/local-claims.mjs";
import { registryTick } from "../backend/registry.mjs";
const view = async (f, q = "") =>
  (
    await newsView(
      f.db,
      f.staff,
      new URLSearchParams("view=full" + q),
      f.clock(),
    )
  ).pilot;
const tick = async (f, size = 3) => {
  f.advance(31000);
  return archiveTick(f.db, f.cfg, f.clock(), size);
};
const line = "Ghana 2024 EG.ELC.ACCS.ZS 82%";
async function change(f, s, summary = line) {
  const data = { summary, digest: storyDigest({ ...s, summary }) };
  await f.db.patch("newsStories", s.$id, data);
  await f.db.patch("feedLicences", s.$id, { digest: data.digest });
  return { ...s, ...data };
}
test("archive persists its cursor, resumes after transaction rollback, screens history and never queues AI", async () => {
  const f = await sample();
  const old = (await f.db.list("newsStories")).at(-1);
  await change(f, old);
  await tick(f);
  const p = await f.db.get("metadataProgress", "feeds");
  assert.equal((await view(f)).archive.leads.length, 0);
  const add = f.db.add;
  f.db.add = async (t, ...args) => {
    if (t === "metadataIndex") throw Error("stopped");
    return add(t, ...args);
  };
  await assert.rejects(tick(f), /stopped/);
  f.db.add = add;
  assert.deepEqual(await f.db.get("metadataProgress", "feeds"), p);
  for (let i = 0; i < 3; i++) await tick(f);
  const a = (await view(f)).archive;
  assert.equal(a.cycles, 1);
  assert.equal(a.total, 9);
  assert.equal(a.screened, 9);
  assert.equal(a.leads[0].claim.metric, "EG.ELC.ACCS.ZS");
  assert(!JSON.stringify(await f.db.list("metadataIndex")).includes(line));
  assert.equal(f.reads(), 0);
  for (const t of [
    "charges",
    "fullResearch",
    "researchCache",
    "benchmarkSlots",
  ])
    assert.equal(await f.db.count(t), 0);
  assert.equal((await controls(f.db)).paid, false);
});
test("recent lane detects edits between passes and revalidates holds and revoked rights on display", async () => {
  const f = await sample();
  await tick(f, 20);
  const [s] = await f.db.list("newsStories");
  const latest = await change(f, s);
  await tick(f);
  assert.equal((await view(f)).archive.leads.length, 1);
  await f.db.add("charges", analysisId(latest), {
    actor: "news-desk",
    state: "Reserved",
    day: "2026-12-20",
    provider: "test",
    inputTokens: 0,
    outputTokens: 0,
    cost: 0,
    ceiling: 100,
  });
  assert.equal((await view(f)).archive.leads.length, 0);
  await f.act({ ...grant, state: "Revoked", revision: 1 });
  f.advance(3600000);
  await tick(f, 20);
  assert.equal((await view(f)).archive.screened, 0);
  assert.equal(await f.db.count("charges"), 1);
});
test("paused workers do not advance or overwrite checkpoints", async () => {
  const f = await sample();
  await f.db.add("controls", "director", {
    paused: true,
    paid: false,
    version: 1,
  });
  await tick(f);
  assert.equal(await f.db.count("metadataIndex"), 0);
});
test("institutional directory counts exact and indirect references without accepting suffix spoofs", async () => {
  const f = await sample();
  const stories = await f.db.list("newsStories");
  for (const [i, url] of [
    "https://www.oecd.org/report",
    "https://news.google.com/item",
    "https://oecd.org.bad.example/",
  ].entries()) {
    const s = stories[i],
      data = { url, publisherUrl: "https://www.oecd.org" };
    await f.db.patch("newsStories", s.$id, {
      ...data,
      digest: storyDigest({ ...s, ...data }),
    });
  }
  await tick(f, 20);
  const row = (await view(f)).archive.directory.find(
    (x) => x.agency === "OECD",
  );
  assert.equal(row.direct, 1);
  assert.equal(row.indirect, 1);
  assert.equal(await f.db.count("publisherRights"), 1);
});
test("exact publications block other originals before retrieval and allocation, even with a broad host allowlist", async () => {
  const f = await sample();
  const [s, other] = await f.db.list("newsStories");
  const exact = {
    ...grant,
    revision: 1,
    coverage: "Publication",
    publications: s.url,
  };
  for (const publications of [
    "",
    "https://other.example/report",
    s.url + "?id=1",
    s.url + "#other",
    s.url + "\n" + s.url,
  ])
    await assert.rejects(f.act({ ...exact, publications }));
  await assert.rejects(f.act(exact, f.staff));
  await f.act(exact);
  await start(f, f.cfg, 5);
  for (let i = 0; i < 11; i++) await f.tick();
  assert.equal(f.reads(), 1);
  assert.equal((await f.db.get("researchRuns", "Preview")).used, 1);
  assert.equal(
    await f.db.count("previewFilters", { outcome: "Publication excluded" }),
    8,
  );
  assert.equal(
    await inspectStory(f.db, f.cfg, other, f.clock()),
    "Publication excluded",
  );
  assert.equal(f.reads(), 1);
  const pool = async () =>
    (
      await readiness(
        f.db,
        scope(f.cfg),
        f.clock(),
        await f.db.list("publisherRights"),
        true,
      )
    ).ready.length;
  assert.equal(await pool(), 1);
  assert.equal((await view(f)).history[0].review.publications, s.url);
  await f.db.remove(
    "publicationScopes",
    (await f.db.list("publicationScopes"))[0].$id,
  );
  assert.equal(await pool(), 0);
});
test("exact metadata cannot leak a sibling URL or become blanket rights by mistake", async () => {
  const f = await sample();
  const [a, b] = await f.db.list("newsStories");
  await change(f, a);
  await change(f, b);
  await assert.rejects(f.act({ ...grant, revision: 1, publications: a.url }));
  await f.act({
    ...grant,
    revision: 1,
    coverage: "Publication",
    publications: a.url,
    purposes: ["metadata", "discovery"],
  });
  await tick(f, 20);
  const v = await view(f);
  for (const list of [v.archive.leads, v.metadata])
    assert.deepEqual(
      list.map((s) => s.url),
      [a.url],
    );
  assert.equal(f.reads(), 0);
});
test("local extraction retains date, figure and stage and declines uncertain comparisons", () => {
  const claim = (title, country = "GHA") =>
    extractClaim({ title, country }, Date.UTC(2026, 11, 20));
  const r = claim("Ghana opened 15 schools on 2025-03-25");
  assert.deepEqual(r.dates, ["2025-03-25"]);
  assert.deepEqual(r.amounts, ["15 schools"]);
  assert.equal(r.stage, "Completed");
  assert.equal(claim("Ghana has not opened 15 schools").stage, "Check context");
  assert.equal(claim("Ghana plans to open 15 schools").stage, "Proposed");
  assert.equal(
    claim(
      "Access to electricity (% of population) reached 82% in Ghana in 2024",
    ).metric,
    "EG.ELC.ACCS.ZS",
  );
  for (const text of [
    line + " target",
    line + " in 2023",
    line.replace("Ghana", "Kenya"),
    line.replace("2024", "2030"),
    line.replace("EG.ELC.ACCS.ZS", "unknown"),
  ])
    assert.equal(claim(text).metric, undefined);
  assert.equal(claim(line, "GLOBAL").metric, undefined);
});
async function seed(f, code, unit, value) {
  const body = JSON.stringify({ unit, values: { GHA: { 2024: value } } });
  await f.db.add("indicatorJobs", code, {
    state: "Current",
    wake: iso(f.clock() + 3600000),
    updated: iso(f.clock()),
    digest: createHash("sha256").update(body).digest("hex"),
    lease: "-",
    attempts: 0,
  });
  await f.db.add("indicatorChunks", code + "-0", {
    series: code,
    part: 0,
    body,
  });
}
test("both official connectors use current worker observations and reject stale states, same sources and unit mismatch", async () => {
  const f = await sample();
  for (const [metric, agency, unit, host] of [
    ["EG.ELC.ACCS.ZS", "WDI", "", "data.worldbank.org"],
    ["EG_TBA_H2CO", "UN", "PERCENT", "unstats.un.org"],
  ]) {
    const signal = {
      country: "GHA",
      host: "press.example",
      claim: { metric, year: 2024, value: "82", unit: "%" },
    };
    const match = (s = signal) => compareClaim(f.db, s, [], f.clock());
    assert.deepEqual(await match(), []);
    await seed(f, metric, unit, 82);
    assert.equal((await match())[0].agency, agency);
    assert.equal((await match())[0].result, "Consistent");
    assert.deepEqual(await match({ ...signal, host }), []);
    assert.deepEqual(
      await match({ ...signal, claim: { ...signal.claim, unit: "km" } }),
      [],
    );
    await f.db.patch("indicatorJobs", metric, { state: "Retry" });
    assert.deepEqual(await match(), []);
  }
});
test("conflicting reviewed observations stay private and expired or same-origin data is ignored", async () => {
  const f = await sample();
  const [s] = await f.db.list("newsStories");
  await change(f, s);
  await tick(f, 20);
  const primary = {
    agency: "AfDB",
    country: "GHA",
    year: 2024,
    metric: "EG.ELC.ACCS.ZS",
    unit: "%",
    state: "Reviewed",
    amount: "81",
    url: "https://www.afdb.org/data",
    expires: "2030-01-01",
  };
  const lead = (await view(f)).archive.leads[0];
  const compare = (p, host = lead.host) =>
    compareClaim(f.db, { ...lead, host }, [p], f.clock());
  assert.equal((await compare(primary))[0].result, "Conflict");
  assert.deepEqual(await compare(primary, "data.afdb.org"), []);
  for (const patch of [
    { expires: "2020-01-01" },
    { year: 2023 },
    { country: "KEN" },
    { state: "Retired" },
    { unit: "people" },
  ])
    assert.deepEqual(await compare({ ...primary, ...patch }), []);
});
test("priority refresh only reorders already due series without shortening retry intervals", async () => {
  const f = await sample();
  const priority = "EG.ELC.ACCS.ZS",
    first = "IT.NET.USER.ZS";
  const cfg = {
    next: 0,
    due: [first, priority].map((code) => ({ code, provider: "WDI" })),
    priority: new Set([priority, "other"]),
    hours: 24,
  };
  const requests = [];
  await registryTick(
    f.db,
    cfg,
    async (url) => {
      requests.push(String(url));
      throw Error("offline");
    },
    f.clock,
  );
  assert(requests[0].includes(priority));
  assert.equal(cfg.due[0].code, first);
  assert.equal(await f.db.count("indicatorJobs"), 1);
});

test("archive covers more than 100 records without double counting recent items or exposing stale candidates", async () => {
  const f = await sample();
  const [s] = await f.db.list("newsStories");
  await change(f, s);
  for (let i = 0; i < 110; i++) {
    const { $id, $updatedAt, ...item } = s;
    item.url = "https://press.example/more/" + i;
    item.digest = storyDigest(item);
    await f.db.add("newsStories", key("archive", i), item);
  }
  for (let i = 0; i < 6; i++) await tick(f, 20);
  const { archive, metadata } = await view(f);
  assert.equal(archive.cycles, 1);
  assert.equal(archive.total, 119);
  assert.equal(
    Object.values(archive.outcomes).reduce((a, b) => a + b, 0),
    119,
  );
  assert.equal(archive.leads.length, 1);
  assert.equal(metadata.length, 0);
  await change(f, s, "Correction with no usable information");
  assert.equal((await view(f)).archive.leads.length, 0);
});
test("permission expiry and actor checks cannot be bypassed through the archive", async () => {
  const f = await sample();
  const [s] = await f.db.list("newsStories");
  await change(f, s);
  await tick(f, 20);
  await assert.rejects(
    newsView(
      f.db,
      { account: "guest", permissions: [] },
      new URLSearchParams("view=full"),
      f.clock(),
    ),
  );
  await assert.rejects(view(f, "&metadataAfter=invalid"));
  f.advance(5 * 365 * 86400000);
  assert.deepEqual((await view(f)).archive.leads, []);
});

test("archive counts include overflow beyond Appwrite's 5000 total", async () => {
  for (const size of [4999, 5000, 5071, 5500, 6251]) {
    let next = 5000;
    let calls = 0;
    const db = repository(
      {
        async listRows({ tableId, transactionId, queries, total }) {
          assert.equal(tableId, "metadataIndex");
          assert.equal(transactionId, "tx");
          assert.ok(queries.includes(Query.equal("outcome", ["Excluded"])));
          if (++calls === 1) {
            assert.equal(total, true);
            return { total: Math.min(5000, size) };
          }
          assert.equal(total, false);
          assert.ok(queries.includes(Query.select(["$id"])));
          assert.ok(queries.includes(Query.orderAsc("$createdAt")));
          assert.ok(
            queries.includes(
              next === 5000
                ? Query.offset(5000)
                : Query.cursorAfter(String(next - 1)),
            ),
          );
          const rows = [];
          while (next < size && rows.length < 500)
            rows.push({ $id: String(next++) });
          return { rows };
        },
      },
      "db",
      "tx",
    );
    assert.equal(
      await db.count("metadataIndex", { outcome: "Excluded" }),
      size,
    );
    if (size < 5000) assert.equal(calls, 1);
  }
});

test("archive counts reject stalled pages instead of reporting partial totals", async () => {
  const db = repository(
    {
      async listRows({ total }) {
        return total ? { total: 5000 } : { rows: [{ $id: "same" }] };
      },
    },
    "db",
  );
  await assert.rejects(db.count("newsStories"), /Count cursor stalled/);
});
