import assert from "node:assert/strict";
import test from "node:test";
import { fixture, ticks } from "./hosted-fixture.mjs";
import { feed, record, origin } from "./catalogue-fixture.mjs";
import { catalogueOrigin } from "../backend/discovery.mjs";
const decide = (id, decision = "Verified") => ({
  action: "evidence",
  id,
  decision,
  note: "Checked original registry entry",
});
test("tampered evidence is isolated and cannot silently remain in an existing report", async () => {
  const f = fixture();
  const [r] = await discover(f);
  await f.act(decide(r.id));
  await f.request("repeat");
  await ticks(f.run());
  await f.db.patch("leads", r.id, { body: "{}" });
  const d = await f.view();
  assert.equal(d.invalidEvidence, 1);
  assert.equal(d.institutions.length, 0);
  assert.equal(d.jobs[0].stale, true);
  assert.equal(d.jobs[0].cp.summary, undefined);
});
test("recurring discovery picks up unseen documents within the per-run retrieval bound", async () => {
  const f = fixture();
  const config = feed(
    Array.from({ length: 5 }, (_, n) => ({ ...record, locator: "Entry " + n })),
  );
  await f.request("daily", { days: 1, discovery: true });
  const w = f.run(config);
  await ticks(w, 6);
  assert.equal(await f.db.count("leads"), 3);
  f.advance(86400000);
  await ticks(w, 6);
  assert.equal(await f.db.count("leads"), 5);
});
async function discover(f, config = feed(), id = "discovery") {
  await f.request(id, { discovery: true });
  await ticks(f.run(config), 6);
  return (await f.view()).candidates;
}
test("catalogue locked by default, consent and worker configuration both required", async () => {
  assert.equal(catalogueOrigin({}), null);
  const config = {
    ARD_DISCOVERY_ENABLED: "true",
    ARD_CATALOGUE_ORIGIN: origin,
  };
  assert.equal(catalogueOrigin(config), origin);
  for (const value of [
    "https://127.0.0.1",
    "https://example.org/a",
    "http://example.org",
    "https://user@example.org",
  ])
    assert.throws(() =>
      catalogueOrigin({ ...config, ARD_CATALOGUE_ORIGIN: value }),
    );
  const f = fixture();
  await f.request();
  await ticks(f.run(feed()));
  assert.equal(await f.db.count("leads"), 0);
  await discover(f, { send: () => assert.fail() });
  assert.equal(await f.db.count("leads"), 0);
});
test("reject corrupt, cross-scope, oversized and future editions and block catalogue path injection", async () => {
  const f = fixture();
  const bad = feed([
    record,
    { ...record, country: "KEN" },
    { ...record, published: "2030-03-01" },
  ]);
  bad.index[0].sha256 = "a".repeat(64);
  bad.index.unshift({ id: "../other", sha256: "b".repeat(64) });
  assert.deepEqual(await discover(f, bad), []);
  assert.match((await f.view()).jobs[0].cp.discovery, /4 invalid/);
  assert.deepEqual(
    await discover(
      f,
      feed([{ ...record, project: ".".repeat(3500) }]),
      "large",
    ),
    [],
  );
});
test("quarantine, duplicate suppression, independent verification, graph, report refresh and withdrawal", async () => {
  const f = fixture();
  const [r] = await discover(f, feed([record, record]));
  assert.equal((await f.view(f.staff)).candidates.length, 0);
  assert.equal((await f.view()).jobs[0].report.projects.length, 0);
  assert.equal(await f.db.count("leads"), 1);
  await assert.rejects(f.act(decide(r.id), f.staff));
  await assert.rejects(
    f.act(decide(r.id), { ...f.staff, permissions: ["review"] }),
  );
  await f.act(decide(r.id));
  await assert.rejects(f.act(decide(r.id)));
  for (const t of ["institutions", "projects", "sources", "evidence", "edges"])
    assert.equal(await f.db.count(t), 1);
  assert.ok((await f.view()).jobs[0].stale);
  await discover(f, feed(), "second");
  const j = (await f.view()).jobs[0];
  assert.equal(j.report.projects[0].claims[0].name, record.institution);
  assert.equal(j.report.citations[0].digest, r.digest);
  assert.equal(await f.db.count("leads"), 1);
  await f.act(decide(r.id, "Revoked"));
  const d = await f.view();
  assert.ok(d.jobs[0].stale);
  assert.equal(d.jobs[0].report, undefined);
  assert.equal(d.institutions.length, 0);
  await assert.rejects(
    f.act({ action: "review", id: j.id, note: "Check failed source" }),
  );
});
test("syndication, contradictory editions, identity collision and rejection", async () => {
  const f = fixture();
  const rows = await discover(
    f,
    feed([
      record,
      { ...record, publisher: "Republisher" },
      {
        ...record,
        lineage: "other",
        stage: "Completed",
        publisher: "Audit example",
      },
    ]),
  );
  for (const r of rows.filter((r) => r.stage === "Planned"))
    await f.act(decide(r.id));
  assert.match((await f.view()).institutions[0].status, /Single origin/);
  await f.act(decide(rows.find((r) => r.stage === "Completed").id));
  assert.equal((await f.view()).institutions[0].status, "Conflicting accounts");
  const [collision] = await discover(
    f,
    feed([{ ...record, institution: "Different name" }]),
    "new",
  );
  await assert.rejects(f.act(decide(collision.id)));
  await f.act(decide(collision.id, "Rejected"));
  assert.equal((await f.view()).historyOfEvidence[0].state, "Rejected");
  assert.equal(
    (await f.view()).jobs[0].report.projects[0].status,
    "Conflicting accounts",
  );
});
test("metered AI report binds findings to citations, rejects invented figures and detects tampering", async () => {
  const f = fixture();
  await f.act({ action: "ai", value: true });
  const settings = {
    policy: {
      input: 1,
      output: 1,
      ceiling: 4352,
      daily: 10000,
      monthly: 10000,
      perRun: 5000,
      perUser: 10000,
      calls: 2,
      model: "test",
    },
  };
  let title = "Electricity reporting gaps";
  const send = async () =>
    Response.json({
      usage: { prompt_tokens: 100, completion_tokens: 60 },
      choices: [
        {
          message: {
            content: JSON.stringify({
              priority: 1,
              refs: ["snapshot"],
              followup: "How can local reporting be verified?",
              report: {
                title,
                overview: "Compare coverage across the reporting period.",
              },
            }),
          },
        },
      ],
    });
  await f.request("one", { ai: true });
  await ticks(f.run({ settings, send }));
  const j = (await f.view()).jobs[0];
  assert.equal(j.report.mode, "AI-generated draft");
  assert.equal(j.report.title, title);
  assert.match(j.report.findings[0], /62.5.*snapshot/);
  await f.db.patch("briefs", "one", { body: "{}" });
  assert.ok((await f.view()).jobs[0].stale);
  title = "Invented 55 percent";
  await f.request("two", { ai: true });
  await ticks(f.run({ settings, send }));
  const d = await f.view();
  assert.equal(d.jobs[0].report.mode, "Rules-based draft");
  assert.equal(d.budgets[0].spent, 320);
});
