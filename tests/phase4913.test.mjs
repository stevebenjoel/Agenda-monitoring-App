import test from "node:test";
import assert from "node:assert/strict";
import { sample, grant } from "./publisher-fixture.mjs";
import { archiveTick } from "../backend/metadata-archive.mjs";
import { newsView } from "../backend/news.mjs";
import { analysisId, fullId, storyDigest } from "../backend/news-projects.mjs";
import { key, controls, iso } from "../backend/spending.mjs";
import { extractClaim, compareClaim } from "../backend/local-claims.mjs";
import { institution } from "../backend/institutions-index.mjs";
import { build } from "../backend/worker-build.mjs";

const view = async (f, marker = "") =>
  (
    await newsView(
      f.db,
      f.staff,
      new URLSearchParams({ view: "full", metadataAfter: marker }),
      f.clock(),
    )
  ).pilot.archive;
const tick = async (f, size = 20) => {
  f.advance(31000);
  return archiveTick(f.db, f.cfg, f.clock(), size);
};
async function change(f, s, summary) {
  const digest = storyDigest({ ...s, summary });
  await f.db.patch("newsStories", s.$id, { summary, digest });
  await f.db.patch("feedLicences", s.$id, { digest });
}
test("49.13 detects open hints without permission, rechecks without displaying excerpts and does not issue rights", async () => {
  const f = await sample();
  for (const [host, name] of [
    ["unfpa.org", "UNFPA"],
    ["ifad.org", "IFAD"],
    ["unep.org", "UNEP"],
  ]) {
    assert.equal(institution("www." + host), name);
    assert.equal(institution(host + ".invalid"), null);
  }
  await f.act({ ...grant, state: "Revoked", revision: 1 });
  await tick(f, 3);
  assert.equal((await view(f)).audit, undefined);
  for (let i = 0; i < 3; i++) await tick(f, 3);
  const a = await view(f, "Excluded");
  assert.deepEqual(a.audit.sources, [
    { host: "press.example", count: 9, open: 9 },
  ]);
  assert.equal(a.audit.reasons["Open licence hint needs permission"], 9);
  assert.equal(a.checks.length, 9);
  assert(!JSON.stringify(a).includes("Development report"));
  assert.equal(a.screened, 0);
  assert.equal((await f.db.list("publisherRights"))[0].state, "Revoked");
  assert.equal(f.reads(), 0);
});
test("analysis and original holds survive read-only inspection across passes", async () => {
  const f = await sample();
  const [s, t] = await f.db.list("newsStories");
  for (const id of [analysisId(s), fullId(t)])
    await f.db.add("charges", id, {
      actor: "news-desk",
      state: "Reserved",
      day: "2026-12-20",
      provider: "test",
      inputTokens: 0,
      outputTokens: 0,
      cost: 0,
      ceiling: 100,
    });
  const before = await f.db.list("charges");
  await tick(f);
  f.advance(3600000);
  await tick(f);
  const a = await view(f, "Held");
  assert.equal(a.cycles, 2);
  assert.equal(a.audit.reasons["Analysis reserved"], 1);
  assert.equal(a.audit.reasons["Original charge on file"], 1);
  assert.equal(a.outcomes.Held, 2);
  assert.equal(a.screened, 7);
  assert.equal(a.checks.length, 2);
  assert(!JSON.stringify(a.checks).includes("press.example"));
  assert.deepEqual(await f.db.list("charges"), before);
  assert.equal((await controls(f.db)).paid, false);
  assert.equal(await f.db.count("fullResearch"), 0);
  assert.match(build, /^49\.13-/);
  await assert.rejects(view(f, "Held:bad"));
  await assert.rejects(
    newsView(
      f.db,
      { account: "guest", permissions: [] },
      new URLSearchParams("view=full&metadataAfter=Held"),
      f.clock(),
    ),
  );
});
test("paged exclusion checks handle old checkpoints and never mix incomplete passes", async () => {
  const f = await sample(),
    [s] = await f.db.list("newsStories");
  for (let i = 0; i < 16; i++) {
    const { $id, $createdAt, $updatedAt, ...copy } = s;
    copy.url = "https://news.google.com/item/" + i;
    copy.digest = storyDigest(copy);
    await f.db.add("newsStories", key("item", i), copy);
  }
  await f.act({ ...grant, state: "Revoked", revision: 1 });
  await tick(f);
  const p = await f.db.get("metadataProgress", "feeds");
  const { fromHead, pass, sources, evidence, ...old } = JSON.parse(p.counts);
  await f.db.patch("metadataProgress", "feeds", {
    counts: JSON.stringify(old),
  });
  await tick(f);
  assert.equal((await view(f)).audit, undefined);
  f.advance(3600000);
  await tick(f);
  await tick(f);
  const a = await view(f, "Excluded"),
    b = await view(f, a.next);
  assert.equal(a.audit.reasons["Indirect link"], 16);
  assert.equal(
    Object.values(a.audit.reasons).reduce((n, v) => n + v, 0),
    25,
  );
  assert.equal(a.checks.length, 20);
  assert.equal(new Set([...a.checks, ...b.checks].map((x) => x.id)).size, 25);
  assert.equal(b.next, null);
});
test("multilingual metadata signals preserve units and flag uncertain milestones", async () => {
  const f = await sample(),
    stories = await f.db.list("newsStories");
  for (const [i, text] of [
    "Une école achevée avec 15 écoles",
    "Inaugurada escola para 12 famílias",
    "Shule imefunguliwa kwa wanafunzi",
    "افتتاح ١٢ مدرسة",
  ].entries())
    await change(f, stories[i], text);
  await tick(f);
  const a = await view(f);
  assert.equal(a.leads.length, 4);
  assert(a.leads.every((s) => s.claim.stage === "Completed"));
  assert(a.leads.some((s) => s.claim.amounts.includes("١٢ مدرسة")));
  assert.equal(a.audit.evidence["Needs evidence"], 4);
  for (const title of [
    "لم يتم افتتاح مدرسة",
    "Escola não foi inaugurada",
    "Shule bado imefunguliwa",
    "École prévue puis achevée",
  ])
    assert.equal(extractClaim({ title }, f.clock()).stage, "Check context");
  assert.equal(f.reads(), 0);
});
const observation = {
  authority: "https://www.ifad.org/terms",
  revision: 1,
  reviewer: "admin",
  name: "Test observation",
  agency: "IFAD",
  country: "GHA",
  year: 2024,
  metric: "EG.ELC.ACCS.ZS",
  unit: "%",
  state: "Reviewed",
  amount: "82.5",
  url: "https://www.ifad.org/data",
  expires: "2030-01-01",
};
test("a broken statistical snapshot cannot substantiate a brief or stall the archive", async () => {
  const f = await sample();
  const [s] = await f.db.list("newsStories");
  await change(f, s, "Ghana 2024 EG.ELC.ACCS.ZS 82%");
  await f.db.add("indicatorJobs", observation.metric, {
    state: "Current",
    wake: iso(f.clock() + 3600000),
    updated: iso(f.clock()),
    digest: "0".repeat(64),
    lease: "-",
    attempts: 0,
  });
  await tick(f);
  const a = await view(f);
  assert.equal(a.cycles, 1);
  assert.equal(a.audit.evidence["Incomplete comparison"], 1);
  assert.deepEqual(a.leads[0].comparisons, []);
  assert.equal(a.leads[0].brief.summary, null);
});
test("automatic comparison and private brief group related sources, prioritize conflicts and revalidate permissions", async () => {
  const f = await sample(),
    [s] = await f.db.list("newsStories");
  await change(f, s, "Ghana 2024 EG.ELC.ACCS.ZS a atteint 82,5%");
  for (const [agency, host] of [
    ["IFAD", "ifad.org"],
    ["UNFPA", "unfpa.org"],
    ["AfDB", "afdb.org"],
  ])
    await f.db.add("primarySources", key(agency), {
      ...observation,
      agency,
      url: "https://www." + host + "/data",
    });
  await tick(f);
  const a = await view(f),
    lead = a.leads[0];
  assert.equal(a.audit.evidence["Review agreement"], 1);
  assert.equal(lead.brief.families, 2);
  assert.match(lead.brief.summary, /82.5 %/);
  assert.equal(lead.comparisons.length, 3);
  assert.equal(
    (
      await compareClaim(
        f.db,
        { ...lead, host: "www.unicef.org" },
        [observation],
        f.clock(),
      )
    ).length,
    0,
  );
  await f.db.patch("primarySources", key("AfDB"), { amount: "81" });
  assert.equal((await view(f)).leads[0].brief.status, "Investigate conflict");
  await f.db.patch("primarySources", key("AfDB"), { state: "Retired" });
  assert.equal((await view(f)).leads[0].brief.status, "One source family");
  await f.act({ ...grant, state: "Revoked", revision: 1 });
  assert.deepEqual((await view(f)).leads, []);
  assert.equal(f.reads(), 0);
  assert.equal(await f.db.count("charges"), 0);
});
