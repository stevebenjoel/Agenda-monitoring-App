import { admitted, start, heartbeat } from "./supervision-fixture.mjs";
import { researchAudit } from "../backend/research-audit.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { lab } from "./project-fixture.mjs";
import { fixture } from "./hosted-fixture.mjs";
import {
  sourceText,
  validateOriginal,
  periodEvidence,
  fullSettings,
} from "../backend/original.mjs";
import {
  inspectStory,
  readiness,
  scope,
  cacheKey,
} from "../backend/preflight-news.mjs";
import {
  queueOriginals,
  researchTick,
  scheduleChecked,
} from "../backend/full-research.mjs";
import { analysisId, fullId, storyDigest } from "../backend/news-projects.mjs";
import { newsView } from "../backend/news.mjs";
import { directory } from "../backend/participation.mjs";
import {
  requestData,
  requestTick,
  listRequests,
} from "../backend/retrieval.mjs";
import { key, iso } from "../backend/spending.mjs";
const hosts = new Set(["one.example", "two.example"]);
const settings = () =>
  fullSettings(
    { ARD_FULL_RESEARCH: "pilot", ARD_ARTICLE_HOSTS: [...hosts].join(",") },
    {
      hosts,
      target: "en",
      policy: {
        model: "test",
        input: 0.035,
        output: 1.5,
        perRun: 10000,
        perUser: 1e7,
        daily: 1e7,
        monthly: 1e7,
        calls: 500,
      },
      url: "https://model.example",
    },
  );
const passages = (second) =>
  second
    ? [
        "Independent engineers inspected the Tema installation during 2025 and reported that Énergie Ltd completed Coastal Solar Phase 1.",
        "Their survey measured actual power connections and described gaps in maintenance staff.",
      ]
    : [
        "During 2025 Énergie Ltd completed Coastal Solar Phase 1 in Tema according to local construction records.",
        "Public electricity infrastructure was inspected before commissioning and residents asked for transparent billing.",
      ];
function doc(second = false) {
  const p = passages(second);
  return {
    headline: p[0],
    passages: p,
    periodQuotes: [p[0]],
    language: "en",
    english: p.join(" "),
    translation: "",
    category: "Progress",
    facts: {
      project: ["Coastal Solar Phase 1"],
      implementer: ["Énergie Ltd"],
      location: ["Tema"],
    },
    stage: "Completed",
    stageQuote: "completed",
    goals: [{ id: 10, quote: "Coastal Solar Phase 1" }],
    limitations: "No service access data.",
  };
}
function html(second = false, tail = "") {
  return (
    "<html><nav>spam</nav><article><script>attack</script>" +
    [
      ...passages(second),
      "The named contractors provided engineering files and their independent examination remains open. No verified causal attribution or district level access rate has been supplied to the community.",
      tail,
    ]
      .map((s) => "<p>" + s + "</p>")
      .join("") +
    "</article></html>"
  );
}
const send = async (_, opts) =>
  Response.json({
    choices: [
      {
        message: {
          content: JSON.stringify(
            doc(opts.body.includes("Independent engineers")),
          ),
        },
      },
    ],
    usage: { prompt_tokens: 800, completion_tokens: 420 },
  });
const cfg = () => ({
  ...settings(),
  read: async (url) => ({ body: html(url.includes("two.example"), url) }),
});
test("original text only and periods require explicit activity evidence", () => {
  assert.throws(() => sourceText("<main><p>headline</p></main>"));
  const text = sourceText(html());
  assert.doesNotMatch(text, /attack|spam/);
  assert.equal(periodEvidence(["Published in 2025"]).status, "Missing");
  assert.equal(periodEvidence(["In 2024 and 2025"]).status, "Conflicting");
  assert.equal(
    validateOriginal({ published: "2026" }, text, doc(), "en").periodEvidence
      .value,
    "2025",
  );
  assert.throws(() =>
    validateOriginal(
      {},
      text,
      { ...doc(), periodQuotes: ["During 2026"] },
      "en",
    ),
  );
  assert.throws(() =>
    validateOriginal(
      {},
      text,
      { ...doc(), facts: { location: ["Accra"] } },
      "en",
    ),
  );
});
async function seed(schedule = true) {
  const f = await lab();
  await f.publish("one.example");
  await f.publish("two.example", { headline: "Other publisher" });
  const config = cfg();
  for (const host of hosts)
    await f.act({
      action: "newsPermission",
      coverage: "Agreement",
      attribution: "Credit author and publisher",
      exceptions: "Exclude third party material",
      basis: "Agreement",
      purposes: [
        "discovery",
        "metadata",
        "retrieval",
        "cache",
        "AI",
        "translation",
        "commercial",
        "republication",
      ],
      host,
      authority: "https://" + host + "/license",
      expires: "2035-01-01",
      state: "Approved",
      consent: true,
      revision: 0,
    });
  await admitted(f, config);
  if (schedule)
    for (const s of await f.db.list("newsStories")) {
      await inspectStory(f.db, config, s, f.clock());
      await scheduleChecked(f.db, config, s, "Pilot", f.clock());
    }
  return { ...f, config };
}
test("two original sources → documented claims → independent lead verification → release → withdrawal", async () => {
  const f = await seed();
  assert.equal(await f.db.count("fullResearch"), 2);
  for (let i = 0; i < 2; i++) await researchTick(f.db, f.config, send, f.clock);
  const jobs = await f.db.list("fullResearch");
  assert.deepEqual(
    jobs.map((j) => j.reason),
    Array(2).fill("Unverified. Period Explicit"),
  );
  assert.equal(await f.db.count("newsAnalyses", { state: "Draft" }), 2);
  const project = (await f.view()).projects[0];
  const action = {
    action: "newsPromote",
    id: jobs[0].$id,
    registry: "energy",
    projectId: "coastal",
    category: "Company",
    metric: "EG.ELC.ACCS.ZS",
    consent: true,
  };
  await assert.rejects(f.act(action, f.staff));
  for (const r of project.reports) {
    const rate = {
      action: "newsRate",
      id: r.id,
      caseId: project.id,
      digest: r.digest,
      revision: r.revision,
      version: 0,
      kind: "Original",
      owner: r.feed,
      origin: r.url,
      checks: [
        "identity",
        "editorial",
        "corrections",
        "trackRecord",
        "place",
        "time",
        "disclosure",
      ],
      documented: ["stage", "implementer"],
      document: r.url,
      period: "2025",
      note: "Verified publication and primary documentation",
    };
    await assert.rejects(f.act({ ...rate, period: "2026" }));
    await f.act(rate);
  }
  await f.act(action, f.staff);
  const [lead] = await f.db.list("leads");
  assert.equal(lead.state, "Pending");
  const decision = {
    action: "evidence",
    decision: "Verified",
    note: "Reviewed original records",
    id: lead.$id,
  };
  await assert.rejects(
    f.act(decision, { ...f.staff, permissions: ["review"] }),
  );
  await f.act(decision);
  assert.equal(await f.db.count("projects"), 1);
  assert.equal(await f.db.count("institutions"), 1);
  assert.deepEqual(await directory(f.db), []);
  const publish = { action: "publishSource", id: lead.$id, consent: true };
  await assert.rejects(f.act(publish));
  await f.act(publish, { account: "editor", permissions: ["review"] });
  const [item] = await directory(f.db);
  assert.equal((await researchAudit(f.db, f.config)).Pilot.published, 1);
  assert.equal(item.year, 2025);
  assert.equal(item.project, "Coastal Solar Phase 1");
  assert.equal(item.name, "Énergie Ltd");
  assert.equal(item.evidence[0].url, jobs[0].url);
  assert.doesNotMatch(
    JSON.stringify(item),
    /limitations|primary documentation|citations/,
  );
  await f.db.patch(
    "newsSources",
    (await f.db.get("newsStories", jobs[1].story)).source,
    { state: "Suspended" },
  );
  assert.deepEqual(await directory(f.db), []);
});
test("uncertain charges are held and retries bounded", async () => {
  const f = await seed();
  let calls = 0;
  await researchTick(
    f.db,
    f.config,
    async () => {
      calls++;
      throw Error("timeout");
    },
    f.clock,
  );
  for (const j of await f.db.list("fullResearch", { state: "Queued" }))
    await f.db.remove("researchCache", cacheKey(j.url, j.digest));
  f.config.read = async () => {
    throw Error("timeout");
  };
  for (let i = 0; i < 5; i++) {
    f.advance(600000);
    await heartbeat(f, f.config);
    await heartbeat(f, f.config);
    await researchTick(f.db, f.config, send, f.clock);
  }
  assert.equal(await f.db.count("charges", { state: "Reserved" }), 1);
  assert.equal(calls, 1);
  assert.equal(await f.db.count("fullResearch", { state: "Interrupted" }), 1);
  assert.equal(await f.db.count("fullResearch", { state: "Unavailable" }), 1);
});
test("isolated pilot selects 100, caches articles, blocks backlog until authorized", async () => {
  const f = await seed(false),
    s = (await f.db.list("newsStories"))[0];
  for (let n = 0; n < 104; n++) {
    const { $id, $createdAt, $updatedAt, ...row } = s;
    row.url = "https://one.example/test-" + n;
    row.digest = storyDigest(row);
    await f.db.add("newsStories", key("synthetic", n), row);
  }
  const c = cfg(),
    preview = { ...cfg(), mode: "preview" };
  const previous = await f.db.count("charges");
  await f.act({ action: "ai", value: false });
  await start(f, preview, 100);
  for (let n = 0; n < 106; n++) {
    if (n === 100) {
      assert.equal(await f.db.count("previewSamples"), 100);
      await start(f, preview, 10);
    }
    await researchTick(
      f.db,
      preview,
      () => assert.fail("preview dispatch"),
      f.clock,
    );
  }
  await heartbeat(f, c);
  const allow = {
    action: "newsAuthorizePilot",
    scope: scope(c),
    consent: true,
    token: "test",
  };
  await f.db.patch("researchRuns", "Pilot", { state: "Stopped" });
  await assert.rejects(f.act(allow, f.staff));
  const { windows } = await import("../backend/spending.mjs");
  const [daily, , , calls] = await windows(f.db, f.clock(), "news-desk");
  for (const [window, patch] of [
    [daily, { reserved: c.policy.daily }],
    [calls, { spent: c.policy.calls }],
  ]) {
    const prior = await f.db.get("usage", window.id);
    await f.db.patch("usage", window.id, patch);
    await assert.rejects(f.act(allow), /allowance/);
    await f.db.patch("usage", window.id, {
      reserved: prior.reserved,
      spent: prior.spent,
    });
  }
  await f.act(allow);
  assert.equal((await f.db.get("controls", "director")).paid, false);
  assert.equal((await f.db.get("researchRuns", "Pilot")).estimate, 565800);
  await assert.rejects(f.act(allow));
  await f.act({ action: "ai", value: true });
  assert.equal(await f.db.count("charges"), previous);
  assert.equal(await f.db.count("fullResearch"), 0);
  assert.equal(
    (
      await readiness(
        f.db,
        scope(c),
        f.clock(),
        await f.db.list("publisherRights"),
      )
    ).ready.length,
    106,
  );
  for (let n = 0; n < 12; n++) await queueOriginals(f.db, c, f.clock());
  assert.equal(await f.db.count("fullResearch"), 100);
  await assert.rejects(f.act({ action: "newsAcceptPilot", consent: true }));
  for (let n = 0; n < 100; n++) await researchTick(f.db, c, send, f.clock);
  const page = await newsView(f.db, f.admin, new URLSearchParams("view=full"));
  assert.equal(page.counts.Draft, 100);
  assert.equal(await f.db.count("researchCache"), 106);
  assert.equal(await f.db.count("releases"), 0);
  await f.act({ action: "newsAcceptPilot", consent: true });
  await heartbeat(f, { ...cfg(), mode: "backlog" });
  await queueOriginals(f.db, { ...cfg(), mode: "backlog" }, f.clock());
  assert.equal(await f.db.count("fullResearch", { batch: "Backlog" }), 6);
  c.mode = "backlog";
  for (let n = 0; n < 6; n++) await researchTick(f.db, c, send, f.clock);
  const audit = await researchAudit(f.db, c);
  assert.equal(audit.eligibleUnscheduled, 0);
  for (const [batch, n] of [
    [audit.Pilot, 100],
    [audit.Backlog, 6],
  ]) {
    for (const k of [
      "selected",
      "acquired",
      "analysed",
      "validated",
      "awaitingReview",
    ])
      assert.equal(batch[k], n, k);
    for (const k of ["published", "failed", "unavailable"])
      assert.equal(batch[k], 0, k);
  }
});
test("duplicate bodies, stale leases and uncertain usage do not generate repeat charges", async () => {
  const f = await seed(false);
  const prior = await f.db.count("charges");
  f.config.read = async () => ({ body: html() });
  for (const s of await f.db.list("newsStories"))
    await inspectStory(f.db, f.config, s, f.clock());
  const view = await readiness(
    f.db,
    scope(f.config),
    f.clock(),
    await f.db.list("publisherRights"),
  );
  assert.equal(view.counts.Duplicate, 1);
  await scheduleChecked(f.db, f.config, view.ready[0], "Pilot", f.clock());
  const first = (await f.db.list("fullResearch"))[0];
  await f.db.patch("fullResearch", first.$id, {
    state: "Fetching",
    lease: "expired",
    wake: iso(f.clock() - 1),
  });
  for (let n = 0; n < 3; n++) await researchTick(f.db, f.config, send, f.clock);
  assert.equal(await f.db.count("charges"), prior + 1);
  assert.equal((await researchAudit(f.db, f.config)).Pilot.states.Draft, 1);
});
test("host permissions and budget waits protect full article retrieval", async () => {
  const f = await seed();
  const config = f.config;
  assert.throws(() =>
    fullSettings(
      { ARD_FULL_RESEARCH: "pilot", ARD_ARTICLE_HOSTS: "news.google.com" },
      config,
    ),
  );
  const [j] = await f.db.list("fullResearch");
  const s = await f.db.get("newsStories", j.story);
  await f.db.patch("fullResearch", j.$id, { state: "Held" });
  const action = {
    action: "newsOriginalURL",
    id: j.$id,
    url: s.url,
    consent: true,
  };
  await assert.rejects(
    f.act({ ...action, url: "https://different.example/item" }),
  );
  const prior = analysisId(s);
  await f.db.patch("charges", prior, { state: "Reserved" });
  await assert.rejects(f.act(action));
  await f.db.patch("charges", prior, { state: "Reconciled" });
  await f.act(action);
  config.policy.calls = 0;
  await admitted(f, config);
  for (let n = 0; n < 2; n++) await researchTick(f.db, config, send, f.clock);
  const waiting = await f.db.get("fullResearch", j.$id);
  assert.equal(waiting.state, "Queued");
  assert.match(waiting.reason, /Daily calls/);
  assert.ok(!(await f.db.get("charges", j.$id)));
  config.policy.calls = 500;
  config.read = async () => {
    throw Error("unexpected second download");
  };
  f.advance(86400000);
  await admitted(f, config);
  for (let n = 0; n < 2; n++) await researchTick(f.db, config, send, f.clock);
  assert.equal(await f.db.count("fullResearch", { state: "Draft" }), 2);
});
test("original connection recovery still checks current publisher rights and never calls the model in preview", async () => {
  const f = await seed();
  const fail = async () => {
    throw Object.assign(Error("offline"), { cause: { code: "ECONNREFUSED" } });
  };
  for (let i = 0; i < 2; i++) await researchTick(f.db, f.config, fail, f.clock);
  assert.equal(await f.db.count("aiRecovery"), 2);
  f.advance(61000);
  await researchTick(
    f.db,
    { ...f.config, mode: "preview" },
    () => assert.fail("preview"),
    f.clock,
  );
  for (const host of hosts)
    await f.act({
      action: "newsPermission",
      host,
      revision: 1,
      state: "Revoked",
      consent: true,
    });
  for (let i = 0; i < 2; i++)
    await researchTick(f.db, f.config, () => assert.fail("revoked"), f.clock);
  assert.equal(await f.db.count("fullResearch", { state: "Unavailable" }), 2);
});
test("revoked permissions prevent another dispatch even when content is cached", async () => {
  const f = await seed();
  for (const host of hosts)
    await f.act({
      action: "newsPermission",
      host,
      state: "Revoked",
      consent: true,
      revision: 1,
    });
  const prior = await f.db.count("charges");
  for (let n = 0; n < 2; n++)
    await researchTick(f.db, f.config, () => assert.fail("revoked"), f.clock);
  assert.equal(await f.db.count("charges"), prior);
  assert.equal(await f.db.count("fullResearch", { state: "Unavailable" }), 2);
});
test("public watch expires without publishing private research", async () => {
  const f = fixture(),
    actor = { account: "author", verified: true };
  for (const kind of ["Projects", "Institutions", "Intelligence", "Library"]) {
    await requestData(f.db, actor, { kind, country: "GHA" }, f.clock());
    await requestTick(f.db, null, null, f.clock());
  }
  assert.equal(await f.db.count("dataRequests", { state: "Checking" }), 4);
  for (let n = 0; n < 4; n++)
    await requestTick(f.db, null, null, f.clock() + 86400000);
  assert.equal(await f.db.count("notifications"), 4);
  assert.equal(await f.db.count("dataRequests", { state: "Unavailable" }), 4);
});
test("personal requests deduplicate, retain missing data, notify and isolate", async () => {
  const f = fixture(),
    actor = { account: "author", verified: true };
  const x = {
    kind: "Indicator",
    country: "NGA",
    code: "EG.ELC.ACCS.ZS",
    year: 2024,
  };
  await assert.rejects(
    requestData(f.db, { ...actor, verified: false }, x, f.clock()),
  );
  for (let i = 0; i < 2; i++) await requestData(f.db, actor, x, f.clock());
  await requestTick(f.db, null, null, f.clock());
  assert.equal((await listRequests(f.db, actor))[0].state, "Available");
  assert.equal(await f.db.count("notifications"), 1);
  assert.deepEqual(
    await listRequests(f.db, { ...actor, account: "other" }),
    [],
  );
  await requestData(f.db, actor, { ...x, country: "ESH" }, f.clock());
  await requestTick(f.db, null, null, f.clock());
  assert.equal((await listRequests(f.db, actor))[0].state, "Unavailable");
});
