import test from "node:test";
import assert from "node:assert/strict";
import { sample, grant } from "./publisher-fixture.mjs";
import { start } from "./supervision-fixture.mjs";
import { newsView } from "../backend/news.mjs";
import { decide, policyId } from "../backend/article-rights.mjs";
import { readiness, scope } from "../backend/preflight-news.mjs";
import { analysisId, storyDigest } from "../backend/news-projects.mjs";
import { alternatives, shortlist } from "../backend/research-review.mjs";
import { controls } from "../backend/spending.mjs";
import { tables } from "../backend/schema.mjs";
const view = async (f) =>
  (await newsView(f.db, f.staff, new URLSearchParams("view=full"), f.clock()))
    .pilot;
const badge =
  '<footer><a rel="license" href="https://creativecommons.org/licenses/by/4.0/">CC</a></footer>';
const policy = { ...grant, purposes: grant.purposes.join(",") };
const meta = { ...grant, revision: 1, purposes: ["discovery", "metadata"] };
test("publisher evidence distinguishes a matching policy without granting article rights", async () => {
  const f = await sample(() => badge);
  await f.act({ ...grant, coverage: "Publisher", revision: 1 });
  await start(f, f.cfg, 5);
  await f.tick();
  assert.equal(
    (await f.db.list("articleChecks"))[0].reason,
    "Publisher policy review",
  );
  assert.equal(await f.db.count("researchCache"), 0);
  assert.equal(
    decide(badge, policy, grant, {
      ...grant,
      coverage: "Publisher",
      revision: 3,
    }).reason,
    "Site licence only",
  );
  assert.equal((await controls(f.db)).paid, false);
});
test("guest bylines, split syndication, third party media and restrictive notices veto a licence", () => {
  const head =
    '<link rel="license" href="https://creativecommons.org/licenses/by/4.0/">';
  for (const notice of [
    "Guest contributor",
    "Republished <b>from</b> another outlet",
    "third-party material",
    '<meta name="author" content="Guest writer">',
    '<meta name="copyright" content="All rights reserved">',
    "No text and data mining",
    "Original article invité",
  ]) {
    assert.notEqual(
      decide(head + notice, policy, grant).reason,
      "Eligible",
      notice,
    );
  }
  assert.equal(decide(head, policy, grant).reason, "Eligible");
});
test("evidence notes are required, private, revision-bound and preserved after revocation", async () => {
  const f = await sample();
  assert(tables.find((t) => t.tableId === "rightsEvidence"));
  for (const bad of [
    { coverage: "Publisher", authority: "https://other.example/policy" },
    { coverage: "Agreement" },
    { attribution: "" },
    { exceptions: "x".repeat(401) },
  ])
    await assert.rejects(f.act({ ...meta, ...bad }));
  await assert.rejects(f.act(meta, f.staff));
  await f.act(meta);
  await assert.rejects(f.act(meta));
  await f.act({ ...meta, state: "Revoked", revision: 2 });
  const data = await view(f);
  assert.equal(
    data.history.find((h) => h.revision === 2).review.attribution,
    meta.attribution,
  );
  assert.equal(data.history.find((h) => h.revision === 3).review, undefined);
  assert.equal(await f.db.count("rightsEvidence"), 2);
  assert.equal(
    (await f.db.get("rightsEvidence", policyId(grant.host, 1))).revision,
    1,
  );
  assert.equal(data.metadata.length, 0);
});
test("priority sources merge live institutional and open signals without expired primary records", () => {
  const url = "https://data.worldbank.org/series";
  const result = alternatives(
    [
      { url, state: "Reviewed", expires: "2030-01-01" },
      { url: "https://old.example/", state: "Reviewed", expires: "2020-01-01" },
    ],
    { items: [{ host: "data.worldbank.org", agency: "WDI", links: [url] }] },
    [
      {
        host: "research.example",
        links: ["https://research.example/report"],
        count: 1,
      },
      { host: "blocked.example", count: 0 },
      { host: "data.worldbank.org", links: [url], count: 1 },
    ],
    Date.parse("2026-01-01"),
  );
  assert.deepEqual(
    result.map((s) => s.host),
    ["data.worldbank.org", "research.example"],
  );
  assert.equal(result[0].signals.length, 3);
});
async function permitted() {
  const f = await sample();
  await f.act(meta);
  const [s] = await f.db.list("newsStories");
  s.summary = "Ghana completed 24 solar energy installations in schools";
  s.digest = storyDigest(s);
  await f.db.patch("newsStories", s.$id, {
    digest: s.digest,
    summary: s.summary,
  });
  await f.db.patch("feedLicences", s.$id, { digest: s.digest });
  return { f, s };
}
test("permitted metadata signals omit prose, never retrieve or score and disappear on suspension", async () => {
  const { f, s } = await permitted();
  const result = await view(f);
  assert.equal(result.grants[0].rights.access, "Metadata only");
  assert(result.metadata[0].topics.includes("Energy"));
  assert(!JSON.stringify(result.metadata).includes(s.summary));
  assert.equal(result.eligible, 0);
  assert.equal(f.reads(), 0);
  for (const table of [
    "charges",
    "fullResearch",
    "researchCache",
    "benchmarkSlots",
  ])
    assert.equal(await f.db.count(table), 0);
  await f.db.patch("newsSources", s.source, { state: "Suspended" });
  assert.deepEqual((await view(f)).metadata, []);
});
test("metadata leads respect held charges, conflicting hints and withdrawn purposes", async () => {
  for (const block of [
    async (f, s) =>
      f.db.add("charges", analysisId(s), {
        actor: "news-desk",
        day: "2026-12-01",
        provider: "test",
        state: "Reserved",
        ceiling: 100,
        cost: 0,
        inputTokens: 0,
        outputTokens: 0,
      }),
    async (f, s) =>
      f.db.patch("feedLicences", s.$id, { license: "Restricted" }),
    async (f) => f.act({ ...meta, revision: 2, purposes: ["discovery"] }),
    async (f, s) => f.db.patch("newsStories", s.$id, { title: "changed" }),
  ]) {
    const { f, s } = await permitted();
    await block(f, s);
    assert.deepEqual((await view(f)).metadata, []);
  }
});
test("distinct shortlist is automatic, URL aliases do not fill it and no slots are reserved", async () => {
  const f = await sample();
  await start(f, f.cfg, 5);
  for (let i = 0; i < 8; i++) await f.tick();
  const refresh = async () =>
    shortlist(
      (
        await readiness(
          f.db,
          scope(f.cfg),
          f.clock(),
          await f.db.list("publisherRights"),
          true,
        )
      ).ready,
    );
  const list = await refresh();
  assert.equal(list.items.length, 5);
  assert(list.fingerprint);
  assert.deepEqual((await view(f)).shortlist, list);
  const [a, b] = await f.db.list("articleChecks");
  for (const [row, query] of [
    [a, "?a=1&b=2"],
    [b, "?b=2&a=1"],
  ]) {
    const url = "https://press.example/report" + query;
    for (const table of ["articleChecks", "articleRights"])
      await f.db.patch(table, row.$id, { url });
  }
  const next = await refresh();
  assert(next.items.length < 5);
  assert.equal(next.fingerprint, null);
  assert.equal(await f.db.count("benchmarkSlots"), 0);
  assert.equal((await controls(f.db)).paid, false);
});
