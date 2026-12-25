import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { news, analysis, answer } from "./news-analysis-fixture.mjs";
import { newsTick, newsView } from "../backend/news.mjs";
import {
  localTick,
  analysisTick,
  enqueueAnalysis,
} from "../backend/news-analysis.mjs";
import { analysisId, storyDigest } from "../backend/news-projects.mjs";
import { screen, copyKey, reuseKey } from "../backend/local-research.mjs";
import { key, controls } from "../backend/spending.mjs";
import { policy } from "../backend/economy.mjs";

async function setup() {
  const f = fixture();
  await f.act({
    action: "newsRegister",
    kind: "Feed",
    name: "Example press",
    country: "SEN",
    url: "https://press.example/feed",
  });
  const [src] = await f.db.list("newsSources");
  await f.act({
    action: "newsApprove",
    id: src.$id,
    state: src.state,
    language: "French",
    rights: "Approved excerpt",
    consent: true,
  });
  await newsTick(f.db, news, f.clock(), analysis);
  const [s] = await f.db.list("newsStories");
  let calls = 0;
  const tick = (cfg = analysis) =>
    analysisTick(
      f.db,
      cfg,
      async () => {
        calls++;
        return answer();
      },
      f.clock,
    );
  const paid = (value) => f.act({ action: "ai", value });
  async function add(name, patch = {}) {
    const { $id, $updatedAt, ...data } = s;
    const row = { ...data, url: "https://press.example/" + name, ...patch };
    row.digest = storyDigest(row);
    const id = key(name);
    await f.db.add("newsStories", id, row);
    const copy = { ...row, $id: id };
    await enqueueAnalysis(f.db, copy, f.clock());
    return analysisId(copy);
  }
  return {
    ...f,
    s,
    add,
    tick,
    paid,
    calls: () => calls,
    read: (id) => f.db.get("newsAnalyses", id),
    view: () =>
      newsView(f.db, f.staff, new URLSearchParams("view=quality"), f.clock()),
  };
}
test("multilingual sector, action and quantity signals reject weak inputs without inventing evidence", () => {
  for (const title of [
    "Le Sénégal a installé 12 panneaux solaires",
    "A comunidade inaugurou 3 escolas públicas",
    "تم افتتاح مستشفى جديد لعلاج ٢٠ مريضا",
    "Shule mpya imefungua nafasi 30 kwa wanafunzi",
    "The rural clinic connected 35 families to water",
  ]) {
    const r = screen({ title, summary: "-" });
    assert.ok(r.priority, title);
    assert.equal(r.measured, true);
  }
  for (const title of [
    "Sports",
    "Movie premiere attracts 800 guests",
    "World news headlines for 2026",
    "Energy discussion for the year 2026",
  ])
    assert.equal(screen({ title }).priority, 0, title);
  assert.deepEqual(
    screen({ title: "Solar project delivered 30 MW to 15 households" })
      .quantities,
    ["30 MW", "15 households"],
  );
  assert.deepEqual(
    screen({
      title: "Output fell −3.5% across 1,200 households and ٢٫٥٪ elsewhere.",
    }).quantities,
    ["−3.5%", "1,200 households", "٢٫٥٪"],
  );
  assert.equal(
    screen(
      { title: "Solar energy" },
      "Celebrity guests enjoyed the film festival. ".repeat(8),
    ).priority,
    0,
  );
});
test("unpaid screening protects allowances and historical reservations, including global pause", async () => {
  const f = await setup(),
    id = await f.add("weak", {
      title: "Football match",
      summary: "The crowd cheered for 20 minutes.",
    });
  assert.equal((await f.read(id)).state, "Screened");
  await f.db.patch("newsAnalyses", id, {
    state: "Queued",
    reason: "Awaiting worker",
  });
  await f.act({ action: "pauseAll", value: true });
  await localTick(f.db, analysis, {}, f.clock());
  assert.equal((await f.read(id)).state, "Queued");
  await f.act({ action: "pauseAll", value: false });
  await localTick(f.db, analysis, {}, f.clock());
  assert.equal((await f.read(id)).state, "Screened");
  await f.tick();
  assert.equal(f.calls(), 0);
  assert.equal((await controls(f.db)).paid, false);
  assert.equal((await policy(f.db)).remaining, 20);
  assert.equal(await f.db.count("charges"), 0);
});
test("an exact copy references a metered draft without another call, charge, finding or vote", async () => {
  const f = await setup();
  await f.paid(true);
  await f.tick();
  const duplicate = await f.add("copy");
  await f.tick();
  const item = await f.read(duplicate);
  assert.equal(item.state, "Reused");
  assert.doesNotMatch(item.body, /solar/i);
  assert.equal(f.calls(), 1);
  assert.equal((await policy(f.db)).remaining, 19);
  assert.equal(await f.db.count("newsFindings"), 1);
  assert.equal(await f.db.count("charges"), 1);
  assert.match(
    (await f.view()).items.find((j) => j.id === duplicate).reference.english,
    /Solar/,
  );
  await f.db.patch("newsSources", f.s.source, { state: "Suspended" });
  assert.equal(
    (await f.view()).items.find((j) => j.id === duplicate).reference,
    undefined,
  );
});
test("historical drafts can be indexed while AI is off and expire without being replayed", async () => {
  const f = await setup();
  await f.paid(true);
  await f.tick();
  await f.paid(false);
  const ref = reuseKey(f.s, "ar", "fixture");
  await f.db.remove("researchReuse", ref);
  await localTick(f.db, analysis, { drafts: true }, f.clock());
  assert.equal((await f.db.get("researchReuse", ref)).job, analysisId(f.s));
  const id = await f.add("again");
  await localTick(f.db, analysis, {}, f.clock());
  assert.equal((await f.read(id)).state, "Reused");
  f.advance(14 * 86400000);
  assert.equal(
    (await f.view()).items.find((j) => j.id === id).reference,
    undefined,
  );
  assert.equal(f.calls(), 1);
});
test("version, date, country, changed numbers and negation separate cache keys", async () => {
  const { s } = await setup();
  for (const patch of [
    { country: "GHA" },
    { published: "2010-01-01" },
    { summary: s.summary.replace("12", "14") },
    { title: s.title + " - cancelled" },
  ])
    assert.notEqual(copyKey(s), copyKey({ ...s, ...patch }));
  assert.notEqual(reuseKey(s, "en", "m"), reuseKey(s, "fr", "m"));
  assert.notEqual(reuseKey(s, "en", "m"), reuseKey(s, "en", "other"));
});
test("typographic variants stay separate from evidence and are held without a second generation", async () => {
  const f = await setup();
  await f.db.remove("newsAnalyses", analysisId(f.s));
  await f.add("first", { title: "Projet solaire au Sénégal – Sénégal" });
  await f.paid(true);
  await f.tick();
  const id = await f.add("second", {
    title: "Projet solaire au Sénégal — Sénégal",
  });
  await f.tick();
  assert.equal((await f.read(id)).state, "Duplicate");
  assert.equal(f.calls(), 1);
});
test("uncertain provider usage blocks duplicate spending and retains the original hold", async () => {
  const f = await setup();
  await f.paid(true);
  await analysisTick(
    f.db,
    analysis,
    async () => {
      throw Error("uncertain");
    },
    f.clock,
  );
  const copy = await f.add("new");
  await f.tick();
  assert.equal((await f.read(copy)).state, "Duplicate");
  assert.equal((await f.db.get("charges", analysisId(f.s))).state, "Reserved");
  assert.equal(f.calls(), 0);
});
test("local priority chooses measured action before a weaker candidate and never bypasses spending gates", async () => {
  const f = await setup();
  const id = await f.add("weak", {
    title: "National solar policy review",
    summary: "Energy plan for 50 communities",
  });
  await f.paid(true);
  await f.tick();
  assert.equal((await f.read(id)).state, "Queued");
  assert.equal((await f.read(analysisId(f.s))).state, "Draft");
  await f.act({
    action: "costRelease",
    count: 0,
    revision: (await policy(f.db)).revision,
    consent: true,
  });
  await f.tick();
  assert.equal(f.calls(), 1);
});

test("twenty controlled inputs spend one allowance and preserve independently reviewable leads", async () => {
  const f = await setup();
  for (let i = 0; i < 10; i++)
    await f.add("unrelated-" + i, {
      title: "Football match",
      summary: "The crowd cheered for 20 minutes.",
    });
  for (let i = 0; i < 9; i++) await f.add("syndicated-" + i);
  await f.paid(true);
  for (let i = 0; i < 12; i++) await f.tick();
  assert.equal(f.calls(), 1);
  assert.equal(await f.db.count("newsStories"), 20);
  assert.equal(await f.db.count("charges"), 1);
  assert.equal((await policy(f.db)).remaining, 19);
  const { counts } = await f.view();
  assert.deepEqual([counts.Screened, counts.Reused, counts.Draft], [10, 9, 1]);
});
test("staff cannot see reused text after a correction to the original", async () => {
  const f = await setup();
  await f.paid(true);
  await f.tick();
  const copy = await f.add("correction");
  await f.tick();
  assert.equal((await f.read(copy)).state, "Reused");
  const summary = "A correction supersedes the original 12 panels.";
  await f.db.patch("newsStories", f.s.$id, {
    summary,
    digest: storyDigest({ ...f.s, summary }),
  });
  const row = (await f.view()).items.find((item) => item.id === copy);
  assert.equal(row.reference, undefined);
  assert.equal(f.calls(), 1);
});
