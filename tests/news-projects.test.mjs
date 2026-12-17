import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { newsView, newsTick } from "../backend/news.mjs";
import { analysisTick } from "../backend/news-analysis.mjs";
import { backfill } from "../backend/news-projects.mjs";
import { analysis, answer } from "./news-analysis-fixture.mjs";

async function evidenceLab() {
  const f = await lab();
  await f.publish("one.example", {
    headline: "Coastal power",
    extra:
      "Local residents welcomed new panels during the public inauguration on Friday",
  });
  await f.publish("two.example", {
    headline: "Independent analysis",
    extra:
      "Engineers measured household consumption before and after construction using detailed logs",
  });
  const [{ id: caseId }] = (await f.view()).projects;
  const read = (actor = f.admin) =>
    newsView(
      f.db,
      actor,
      new URLSearchParams("view=confidence&case=" + caseId),
    );
  const rate = (r, patch = {}, actor) =>
    f.act(
      {
        action: "newsRate",
        caseId,
        id: r.id,
        revision: r.revision,
        digest: r.digest,
        version: r.rating?.version || 0,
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
        documented: ["beneficiaries"],
        document: r.url,
        period: "2026",
        note: "Reviewed original publisher",
        ...patch,
      },
      actor,
    );
  return { ...f, caseId, read, rate };
}
const people = (view) =>
  view.claims.find((c) => c.field === "beneficiaries" && c.period === "2026");
test("only independent appraised accounts contribute and policy changes are versioned", async () => {
  const f = await evidenceLab();
  const { reports, policy } = await f.read();
  const [a, b] = reports;
  await assert.rejects(f.read({ account: "other", permissions: [] }));
  await assert.rejects(f.rate(a, {}, f.staff));
  await assert.rejects(f.rate(a, { origin: "https://user:pass@example.org" }));
  await assert.rejects(f.rate(a, { documented: ["investment"] }));
  await f.rate(a);
  await assert.rejects(f.rate(a));
  await f.rate(b);
  const view = await f.read();
  assert.equal(people(view).score, 92);
  assert.equal(view.claims.find((c) => c.field === "stage").score, 67);
  const change = {
    ...policy,
    action: "newsPolicy",
    note: "Increase minimum evidence",
    minimum: 3,
  };
  await assert.rejects(f.act(change, f.staff));
  await assert.rejects(
    f.act({ ...change, weights: { ...policy.weights, context: 11 } }),
  );
  await assert.rejects(f.act({ ...change, thresholds: [20, 20, 50, 70] }));
  await f.act(change);
  await assert.rejects(f.act(change));
  assert.equal(people(await f.read()).score, null);
  await f.act({
    ...change,
    version: 1,
    minimum: 2,
    weights: {
      ...policy.weights,
      independence: 50,
      documentation: 1,
      context: 9,
    },
    thresholds: [10, 20, 30, 40],
  });
  assert.equal(people(await f.read()).score, 84);
  assert.equal(people(await f.read()).band, "Very high");
  assert.equal(await f.db.count("newsCheckLog"), 4);
  assert.equal(await f.db.count("charges"), 2);
});
test("shared ownership, common origin and declared syndication cannot produce independent corroboration", async () => {
  const f = await evidenceLab();
  let [a, b] = (await f.read()).reports;
  await f.rate(a, {
    owner: "News Network",
    origin: "https://wire.example/source?b=2&a=1",
  });
  for (const patch of [
    { owner: "NEWS-network" },
    { origin: "https://wire.example/source?a=1&b=2&utm_medium=partner" },
    { kind: "Syndicated" },
    { kind: "Unknown" },
    { checks: ["time"] },
  ]) {
    await f.rate(b, patch);
    const view = await f.read();
    b = view.reports.find((r) => r.id === b.id);
    assert.equal(people(view).groups.length, 1);
    assert.equal(people(view).score, null);
  }
});
test("periods, disputed figures, independent resolution and changed evidence", async () => {
  const f = await evidenceLab();
  for (const r of (await f.read()).reports) await f.rate(r);
  await f.publish("three.example", {
    quantity: 40,
    headline: "Village survey",
    extra:
      "Researchers conducted door to door interviews to evaluate how far electricity now reaches",
  });
  let view = await f.read();
  assert.match(people(view).withheld, /periods/);
  const third = (v) =>
    v.reports.find((r) => !r.rating || r.feed === "three.example");
  await f.rate(third(view), { period: "2025" });
  view = await f.read();
  assert.equal(people(view).score, 92);
  await f.rate(third(view));
  view = await f.read();
  const c = people(view);
  assert.equal(c.score, null);
  assert.equal(c.variants.length, 2);
  const other = { account: "editor", permissions: ["review"] };
  const decision = {
    action: "newsInvestigate",
    id: c.id,
    caseId: f.caseId,
    status: "Resolved",
    choice: c.variants.findIndex((v) => v.values.includes("30 families")),
    reference: "https://data.example/report",
    note: "Verified against original audited register",
    version: 0,
  };
  await assert.rejects(f.act(decision), /Another reviewer/);
  await assert.rejects(f.act({ ...decision, choice: 4 }, other));
  await assert.rejects(f.act({ ...decision, reference: "" }, other));
  await f.act({ ...decision, status: "Disputed" });
  assert.equal(people(await f.read()).score, null);
  await f.act({ ...decision, version: 1 }, other);
  assert.equal(people(await f.read()).score, 87);
  await f.rate(third(view), { kind: "Primary" });
  assert.equal(people(await f.read()).decision, null);
  assert.equal(people(await f.read()).score, null);
  await assert.rejects(f.act({ ...decision, version: 2 }, other));
});
test("similar wording across outlets with changed numbers is flagged without hiding disagreement", async () => {
  const f = await lab();
  for (const [host, quantity] of [
    ["wire.example", 30],
    ["press.example", 90],
  ])
    await f.publish(host, {
      quantity,
      extra:
        "The official statement was released to journalists by representatives following a meeting in the city centre",
    });
  const [p] = (await f.view()).projects;
  const v = await newsView(
    f.db,
    f.staff,
    new URLSearchParams("view=confidence&case=" + p.id),
  );
  assert.ok(v.reports.every((r) => r.signals.includes("Repeated text")));
  assert.ok(
    v.claims.some(
      (c) => c.field === "beneficiaries" && c.conflicting && c.score === null,
    ),
  );
});
async function lab() {
  const f = fixture();
  await f.act({ action: "ai", value: true });
  const view = async (filter = "", actor = f.staff) =>
    newsView(f.db, actor, new URLSearchParams("view=projects&" + filter));
  async function publish(
    host,
    {
      country = "GHA",
      location = "Tema",
      org = "Énergie Ltd",
      project = "Coastal Solar Phase 1",
      stage = "Implementation",
      quantity = 30,
      investment = "",
      date = "2026-02-05",
      url = "https://" + host + "/story",
      name = host,
      headline = "Local energy update",
      extra = "",
      existing = false,
    } = {},
  ) {
    const hosts = new Set([host]);
    const cfg = {
      ...analysis,
      hosts,
      target: "en",
      policy: { ...analysis.policy, perUser: 100000, daily: 100000, calls: 10 },
    };
    if (!existing) {
      await f.act({
        action: "newsRegister",
        country,
        kind: "Feed",
        url: "https://" + host + "/feed",
        name,
      });
      const [r] = await f.db.list("newsSources", { state: "Pending", name });
      await f.act({
        action: "newsApprove",
        state: r.state,
        id: r.$id,
        consent: true,
        language: "English",
        rights: "Approved news feed",
      });
    }
    const summary = [
      project,
      location,
      org,
      "Solar Bank",
      stage,
      quantity + " families",
      investment,
      extra,
    ]
      .join(" ")
      .trim();
    const body =
      "<feed><entry><title>" +
      headline +
      "</title><summary>" +
      summary +
      "</summary><published>" +
      date +
      'T12:00:00Z</published><link href="' +
      url +
      '"/></entry></feed>';
    await newsTick(
      f.db,
      { hosts, read: async () => ({ body }) },
      f.clock(),
      cfg,
    );
    await analysisTick(
      f.db,
      cfg,
      async () =>
        answer({
          language: "en",
          english: headline + " " + summary,
          translation: "",
          category: "Progress",
          stage,
          stageQuote: stage,
          facts: {
            project: project ? [project] : [],
            implementer: [org],
            funder: ["Solar Bank"],
            location: [location],
            beneficiaries: [quantity + " families"],
            investment: investment ? [investment] : [],
          },
          goals: [{ id: 7, quote: "Solar Bank" }],
        }),
      f.clock,
    );
    return (await f.db.list("newsSources", { name }))[0];
  }
  return { ...f, view, publish };
}

test("matching digits do not collapse different currencies or decimal amounts", async () => {
  const f = await lab();
  await f.publish("one.example", { investment: "€1.5 million" });
  await f.publish("two.example", { investment: "$1.5 million" });
  await f.publish("three.example", { investment: "$1,5 million" });
  const [p] = (await f.view()).projects;
  assert.equal(p.duplicates, 0);
  assert.ok(p.warnings.includes("Compare reported investment"));
});
test("different publishers consolidate named projects and institutions without adding reported beneficiary numbers", async () => {
  const f = await lab();
  await f.db.add("institutions", "known", {
    country: "GHA",
    name: "Energie LTD.",
    state: "Indexed",
    registry: "GHA-101",
    category: "Utility",
  });
  await f.publish("alpha.example", {
    stage: "Completed",
    date: "2026-04-08",
    quantity: 40,
  });
  await f.publish("beta.example", {
    org: "ENERGIE ltd.",
    project: "Coastal-Solar phase 1",
    stage: "Announced",
    date: "2025-01-03",
  });
  const { projects } = await f.view();
  assert.equal(projects.length, 1);
  const p = projects[0];
  assert.equal(p.institutions.length, 2);
  assert.deepEqual(p.institutions[0].registries, ["GHA-101"]);
  assert.deepEqual(p.institutions[1].roles, ["funder"]);
  assert.equal(p.institutions[0].aliases.length, 2);
  assert.deepEqual(
    p.reports.map((r) => r.stage),
    ["Completed", "Announced"],
  );
  assert.equal(p.duplicates, 0);
  assert.ok(p.warnings.includes("Compare reported beneficiaries"));
  assert.equal(await f.db.count("projects"), 0);
  assert.equal(await f.db.count("scorecards"), 0);
  assert.equal(await f.db.count("institutions"), 1);
});
test("copied and near-identical reports retain all citations, same URL avoids duplicate analysis", async () => {
  const f = await lab();
  await f.publish("one.example");
  await f.publish("two.example");
  await f.publish("three.example", { extra: "today" });
  await f.publish("four.example", { url: "https://one.example/story" });
  const {
    projects: [p],
  } = await f.view();
  assert.equal(p.reports.length, 3);
  assert.equal(p.duplicates, 2);
  assert.equal(await f.db.count("charges"), 3);
  assert.equal(
    p.reports.find((r) => r.feed === "one.example").also[0].name,
    "four.example",
  );
  assert.equal(p.publishers.length, 3);
  assert.equal(await f.db.count("newsSightings"), 1);
});
test("country, place and phase differences stay separate and weak matches are flagged", async () => {
  const f = await lab();
  await f.publish("one.example");
  await f.publish("two.example", { project: "Coastal Solar Phase 2" });
  await f.publish("three.example", { location: "Accra" });
  await f.publish("four.example", { country: "NGA" });
  const { projects } = await f.view();
  assert.equal(projects.length, 4);
  assert.equal((await f.view("country=GHA")).projects.length, 3);
  assert.equal(projects.find((p) => p.country === "NGA").related.length, 0);
  assert.ok(projects.some((p) => p.related.length));
  await assert.rejects(
    f.view("", { permissions: [] }),
    (e) => e.status === 403,
  );
});
test("reviewers link, split and reset a single report with audit records and stale-write protection", async () => {
  const f = await lab();
  await f.publish("a.example");
  await f.publish("b.example", { project: "Coastal Array" });
  await f.publish("c.example", { country: "NGA" });
  const [a, b] = (await f.view("country=GHA")).projects.map(
    (p) => p.reports[0],
  );
  const c = (await f.view("country=NGA")).projects[0].reports[0];
  const link = {
    action: "newsIdentity",
    id: a.id,
    revision: a.revision,
    decision: "Link",
    target: b.id,
    targetRevision: b.revision,
    reason: "Same project register number",
  };
  await assert.rejects(f.act(link, f.staff));
  await assert.rejects(f.act({ ...link, reason: "" }));
  await assert.rejects(f.act({ ...link, target: c.id }));
  await f.act(link, { account: "editor", permissions: ["review"] });
  await assert.rejects(f.act(link));
  const combined = (await f.view("country=GHA")).projects;
  assert.equal(combined.length, 1);
  assert.equal(combined[0].reports.length, 2);
  await f.act({ ...link, revision: 2, decision: "Split" });
  assert.equal((await f.view("country=GHA")).projects.length, 2);
  await f.act({ ...link, revision: 3, decision: "Reset" });
  assert.equal((await f.db.get("newsFindings", a.id)).caseId, a.caseId);
  assert.equal(await f.db.count("newsReviews"), 3);
});
test("suspension, stale fingerprints and corrections cannot keep superseded facts in current history", async () => {
  const f = await lab();
  const src = await f.publish("one.example");
  await f.publish("two.example", { stage: "Suspended" });
  const [p] = (await f.view()).projects;
  assert.ok(p.warnings.includes("Different stages reported on one day"));
  await f.act({ action: "newsSuspend", id: src.$id, state: "Active" });
  assert.equal((await f.view()).projects[0].reports.length, 1);
  f.advance(3600001);
  await f.publish("two.example", {
    existing: true,
    stage: "Completed",
    project: "Harbour Grid",
  });
  assert.equal((await f.view("case=" + p.id)).projects.length, 0);
  const [next] = (await f.view()).projects;
  assert.equal(next.title, "Harbour Grid");
  await f.db.patch("newsStories", next.reports[0].id, {
    title: "Unexpected edit",
  });
  assert.equal((await f.view()).projects.length, 0);
});
test("global reports require both a place and a matching implementer to consolidate distinct wording", async () => {
  const f = await lab();
  await f.publish("one.example", { country: "GLOBAL" });
  await f.publish("two.example", { country: "GLOBAL", stage: "Funded" });
  await f.publish("three.example", { country: "GLOBAL", org: "Local agency" });
  const { projects } = await f.view();
  assert.equal(projects.length, 2);
  assert.ok(projects.some((p) => p.reports.length === 2));
});
test("backfill indexes eligible pre-existing drafts once without replaying paid analysis", async () => {
  const f = await lab();
  await f.publish("one.example", { project: "" });
  const [s] = await f.db.list("newsStories");
  await f.db.remove("newsFindings", s.$id);
  assert.equal(await backfill(f.db, f.clock), 1);
  assert.equal(await backfill(f.db, f.clock), 0);
  assert.equal(await f.db.count("charges"), 1);
  assert.ok(
    (await f.view()).projects[0].warnings.includes(
      "Project name missing or ambiguous",
    ),
  );
});
