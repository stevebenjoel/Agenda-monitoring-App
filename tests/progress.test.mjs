import test from "node:test";
import assert from "node:assert/strict";
import { evidenceLab } from "./project-fixture.mjs";
import { newsView } from "../backend/news.mjs";
import { key } from "../backend/spending.mjs";
import { measure, summarizeProgress } from "../backend/progress.mjs";
async function setup(options = {}) {
  const f = await evidenceLab(options);
  for (const r of (await f.read()).reports)
    await f.rate(r, {
      documented: [
        "beneficiaries",
        "stage",
        "implementer",
        ...(options.output ? ["output"] : []),
      ],
    });
  const org = key("institution", "GHA", "EN-01");
  await f.db.add("institutions", org, {
    state: "Indexed",
    country: "GHA",
    name: "Énergie Ltd",
    registry: "EN-01",
    category: "Energy",
  });
  const [c] = (await f.read()).indicators;
  const verify = {
    action: "newsImpact",
    caseId: f.caseId,
    id: c.id,
    revision: c.revision,
    version: 0,
    confirmed: true,
    reference: "https://record.example/plan",
    goal: 7,
    baseline: 10,
    target: 50,
    registry: "EN-01",
    note: "Confirmed household delivery against the register",
  };
  const view = (query = "year=2026", actor = f.staff) =>
    newsView(f.db, actor, new URLSearchParams("view=progress&" + query));
  return { ...f, org, c, verify, view };
}
test("promises cannot score and measured reductions use a signed target gap", async () => {
  const planned = await setup({ stage: "Planned" });
  assert.match(planned.c.blocked, /delivery stage/);
  await assert.rejects(planned.act(planned.verify));
  const f = await setup({ output: "20 tonnes" });
  const c = (await f.read()).indicators.find((c) => c.field === "output");
  await f.act({
    ...f.verify,
    id: c.id,
    revision: c.revision,
    baseline: 35,
    target: 10,
  });
  assert.equal((await f.view()).projects[0].score, 60);
});
test("oversized projects do not silently score only the active subset", async () => {
  const f = await setup();
  await f.act(f.verify);
  const [finding] = await f.db.list("newsFindings");
  const row = Object.fromEntries(
    Object.entries(finding).filter(([name]) => !name.startsWith("$")),
  );
  for (let i = 0; i < 99; i++)
    await f.db.add("newsFindings", key("inactive", i), row);
  await assert.rejects(f.read(), /100 indexed/);
  assert.equal((await f.view()).withheld, 1);
});
test("actuals retain units and ambiguous figures are withheld", () => {
  for (const input of [
    "30 familles",
    "30 families",
    "5 km",
    "0 MW",
    "12.25 MW",
    "100%",
    "5 hogares",
  ])
    assert.ok(measure("output", [input]), input);
  for (const input of [
    "over 30 families",
    "20-30 families",
    "5,000 households",
    "30 families planned",
    "101%",
    "4.5 people",
    "EUR 8",
    "100 mw",
    "1.234 km",
  ])
    assert.equal(measure("output", [input]), null, input);
  assert.equal(measure("beneficiaries", ["50 MW"]), null);
  assert.equal(measure("beneficiaries", ["30 panels"]), null);
  assert.equal(measure("output", ["5 km", "10 km"]), null);
});
test("corroborated quantities automatically become indicators and verified targets drive attributable scores", async () => {
  const f = await setup();
  assert.equal(f.c.reading.actual, 30);
  assert.equal(f.c.blocked, null);
  assert.equal(f.c.score, null);
  assert.equal((await f.view()).projects.length, 0);
  await f.act(f.verify);
  const v = await f.view();
  assert.equal(v.projects[0].score, 50);
  assert.equal(v.projects[0].metrics[0].sources.length, 2);
  assert.equal(v.institutions[0].id, f.org);
  assert.equal(v.institutions[0].score, 50);
  assert.equal(v.goals[0].id, 7);
  assert.equal(v.aspirations[0].id, 1);
  assert.equal((await f.read()).indicators[0].score, 50);
  for (const q of ["year=2026&country=SEN", "year=2025"])
    assert.equal((await f.view(q)).projects.length, 0);
  await f.db.patch("institutions", f.org, { state: "Suspended" });
  assert.equal((await f.view()).institutions.length, 0);
  assert.equal((await f.view()).goals.length, 1);
  assert.equal(await f.db.count("charges"), 2);
});
test("only reviewed current measurements can update a target and withdrawals retain history", async () => {
  const f = await setup();
  await assert.rejects(f.view("year=2026", { account: "x", permissions: [] }));
  await assert.rejects(f.view("year=*"));
  await assert.rejects(f.act(f.verify, f.staff));
  for (const invalid of [
    { registry: "wrong" },
    { goal: 20 },
    { target: 10 },
    { baseline: -1 },
    { target: 2.5 },
    { confirmed: false },
    { reference: "file:///foo" },
    { revision: "invalid" },
  ])
    await assert.rejects(f.act({ ...f.verify, ...invalid }));
  await f.act({ ...f.verify, target: 20, registry: "", score: 17 });
  assert.equal((await f.view()).projects[0].score, 100);
  assert.equal((await f.view()).institutions.length, 0);
  await assert.rejects(f.act(f.verify));
  await f.act({ ...f.verify, version: 1, withdraw: true });
  assert.equal((await f.view()).projects.length, 0);
  assert.equal(await f.db.count("newsCheckLog", { kind: "Impact-2026" }), 2);
});
test("new contradictions, missing primary support, source suspension and revised confidence policy withhold scores", async () => {
  for (const reason of ["conflict", "source", "document", "policy"]) {
    const f = await setup();
    await f.act(f.verify);
    const v = await f.read();
    if (reason === "conflict")
      await f.publish("three.example", {
        quantity: 45,
        extra: "disputed figure",
      });
    if (reason === "source")
      await f.db.patch("newsSources", (await f.db.list("newsSources"))[0].$id, {
        state: "Suspended",
      });
    if (reason === "document")
      for (const r of v.reports) await f.rate(r, { documented: ["stage"] });
    if (reason === "policy")
      await f.act({
        ...v.policy,
        action: "newsPolicy",
        note: "Reaffirm confidence methodology",
      });
    const result = await f.view();
    assert.equal(result.withheld, 1, reason);
    assert.equal(result.goals.length, 0);
    assert.equal(result.institutions.length, 0);
    await assert.rejects(f.act({ ...f.verify, version: 1 }));
  }
});
test("one vote per project in each exact period, regardless of number of indicators", () => {
  const base = {
    country: "GHA",
    period: "2026",
    institution: { id: "a", registry: "id", name: "Energy" },
    goal: { id: 7, aspiration: 1, title: "Climate" },
    caseId: "one",
    score: 100,
  };
  const v = summarizeProgress([
    base,
    { ...base, score: 50 },
    { ...base, caseId: "two", score: 0 },
    { ...base, period: "2026-Q1" },
  ]);
  for (const list of [v.institutions, v.aspirations, v.goals]) {
    assert.equal(list[0].projects, 2);
    assert.equal(list[0].score, 37.5);
    assert.equal(list[1].score, 100);
  }
});
