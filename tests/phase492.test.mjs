import { admitted } from "./supervision-fixture.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { lab } from "./project-fixture.mjs";
import { purposes, decide } from "../backend/article-rights.mjs";
import {
  inspectStory,
  allowed,
  scope,
  readiness,
} from "../backend/preflight-news.mjs";
import { analysis } from "./news-analysis-fixture.mjs";
import { fullId } from "../backend/news-projects.mjs";
import { scheduleChecked, researchTick } from "../backend/full-research.mjs";
import { checkConflicts, observation, quoted } from "../backend/primary.mjs";
import { newsView } from "../backend/news.mjs";
import { createHash } from "node:crypto";
const host = "press.example",
  authority = "https://press.example/rights",
  cc = "https://creativecommons.org/licenses/by/4.0/";
const grant = {
  action: "newsPermission",
  coverage: "Article",
  attribution: "Credit author and publisher",
  exceptions: "Exclude third party material",
  consent: true,
  host,
  state: "Approved",
  authority,
  expires: "2030-01-01",
  revision: 0,
  purposes,
  basis: "CC BY 4.0",
};
const tag = (url) => '<link rel="license" href="' + url + '">';
const body =
  tag(cc) +
  "<article><p>During 2025 access reached 30% in Ghana. " +
  "Independent public observations. ".repeat(12) +
  "</p><p>More detail.</p></article>";
async function setup() {
  const f = await lab();
  await f.publish(host);
  const [s] = await f.db.list("newsStories");
  const cfg = {
    ...analysis,
    mode: "preview",
    hosts: new Set([host]),
    articleHosts: new Set([host]),
    read: async () => ({ body }),
  };
  return {
    ...f,
    s,
    cfg,
    id: fullId(s),
    inspect: () => inspectStory(f.db, cfg, s, f.clock()),
  };
}
test("article licence metadata requires the approved basis and rejects ambiguous or restricted pages", () => {
  const check = (html, basis = grant.basis) =>
    decide(html, { basis, purposes: purposes.join(",") }, grant).reason;
  for (const [basis, url] of [
    ["CC BY 4.0", cc],
    ["CC BY-SA 4.0", cc.replace("by/", "by-sa/")],
    ["CC0", "https://creativecommons.org/publicdomain/zero/1.0/"],
    [
      "Public Domain Mark",
      "https://creativecommons.org/publicdomain/mark/1.0/",
    ],
    [
      "OGL v3",
      "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    ],
  ])
    assert.equal(check(tag(url), basis), "Eligible");
  assert.equal(
    check(
      '<script type="application/ld+json">' +
        JSON.stringify({ "@type": "NewsArticle", license: cc }) +
        "</script>",
    ),
    "Eligible",
  );
  assert.equal(check('<meta name="license" content="' + cc + '">'), "Eligible");
  assert.equal(check(""), "Missing licence");
  assert.equal(check("", "Agreement"), "Eligible");
  for (const item of [
    tag(cc + "?x"),
    tag(cc.replace("by/", "by-nc/")),
    tag(cc.replace("by/", "by-nd/")),
    tag(cc) + tag("https://other.example/"),
    tag(cc) + '<meta name="robots" content="noai">',
    body + "Republished from another site",
    body + "All rights reserved",
    '<footer><a rel="license" href="' + cc + '">CC</a></footer>',
  ])
    assert.notEqual(check(item), "Eligible");
});
test("requests, partial purposes and exceptions never authorize storage or paid processing", async () => {
  const f = await setup();
  let hits = 0;
  f.cfg.read = async () => {
    hits++;
    return { body };
  };
  for (const bad of [
    { purposes: undefined },
    { purposes: ["all"] },
    { basis: "auto" },
    { authority: authority + "?key=secret" },
  ])
    await assert.rejects(f.act({ ...grant, ...bad }));
  let revision = 0;
  for (const state of ["Requested", "Restricted"]) {
    await f.act({ ...grant, state, revision: revision++ });
    assert.match(await f.inspect(), /Permission/);
  }
  for (const purpose of purposes) {
    await f.act({
      ...grant,
      revision: revision++,
      purposes: purposes.filter((v) => v !== purpose),
    });
    assert.match(await f.inspect(), /restricted/);
  }
  assert.equal(hits, 5);
  await f.act({ ...grant, revision });
  f.cfg.read = async () => ({ body: body + "Syndicated" });
  assert.equal(await f.inspect(), "Third-party exception");
  assert.equal(await f.db.count("researchCache"), 0);
  const view = await newsView(
    f.db,
    f.admin,
    new URLSearchParams("view=full"),
    f.clock(),
  );
  assert.equal(view.pilot.decisions[0].reason, "Third-party exception");
  assert.equal(view.pilot.grants[0].basis, grant.basis);
});
test("original screening excludes irrelevant text after checking permission, with no cache or new charge", async () => {
  const f = await setup();
  const before = await f.db.count("charges");
  let reads = 0;
  f.cfg.read = async () => {
    reads++;
    return {
      body:
        tag(cc) +
        "<article><p>" +
        "A commentary about a movie premiere. ".repeat(14) +
        "</p><p>End.</p></article>",
    };
  };
  assert.equal(await f.inspect(), "Permission missing or expired");
  assert.equal(reads, 0);
  await f.act(grant);
  assert.equal(await f.inspect(), "Local review");
  assert.equal(reads, 1);
  assert.equal(await f.db.count("researchCache"), 0);
  assert.equal(await f.db.count("charges"), before);
});
test("revisions and missing article decisions block selection and dispatch, including concurrent withdrawal", async () => {
  const f = await setup();
  await f.act(grant);
  assert.equal(await f.inspect(), "Eligible");
  const eligible = async () =>
    (
      await readiness(
        f.db,
        scope(f.cfg),
        f.clock(),
        await f.db.list("publisherRights"),
      )
    ).ready.length;
  assert.equal(await eligible(), 1);
  await f.db.remove("articleRights", f.id);
  assert.equal(await eligible(), 0);
  await f.inspect();
  await scheduleChecked(f.db, f.cfg, f.s, "Pilot", f.clock());
  const job = await f.db.get("fullResearch", f.id);
  assert.ok(await allowed(f.db, job, f.clock()));
  await f.act({ ...grant, revision: 1, state: "Restricted" });
  assert.equal(await allowed(f.db, job, f.clock()), false);
  await researchTick(
    f.db,
    { ...f.cfg, mode: "pilot" },
    () => assert.fail("dispatch"),
    f.clock,
  );
  assert.equal(await f.db.get("charges", f.id), undefined);
  const g = await setup();
  await g.act(grant);
  g.cfg.read = async () => {
    await g.act({ ...grant, revision: 1, state: "Revoked" });
    return { body };
  };
  await g.inspect();
  assert.equal(await g.db.count("researchCache"), 0);
  assert.equal(await eligible(), 0);
});
const source = {
  action: "newsPrimary",
  country: "GHA",
  metric: "EG.ELC.ACCS.ZS",
  agency: "AU",
  unit: "%",
  year: 2025,
  name: "Official table 3",
  authority: "https://au.int/terms",
  url: "https://au.int/data",
  expires: "2030-01-01",
  amount: "30",
  consent: true,
};
test("reviewed sources require official hosts and exact worker revisions, no snapshot fallback", async () => {
  const f = await setup();
  await assert.rejects(f.act(source, f.staff));
  for (const patch of [
    { country: "AAA" },
    { amount: "1e6" },
    { agency: "UN" },
    { url: "https://au.int.evil.example/table" },
    { expires: "2025-01-01" },
  ])
    await assert.rejects(f.act({ ...source, ...patch }));
  const x = {
    ...source,
    agency: "WDI",
    url: "https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS",
  };
  await f.act(x);
  assert.equal(await observation(f.db, x), null);
  const content = JSON.stringify({ values: { GHA: { 2025: 30 } }, unit: "%" });
  const digest = createHash("sha256").update(content).digest("hex");
  const db = {
    get: async () => ({ updated: "2030-01-01", state: "Current", digest }),
    list: async () => [{ part: 1, body: content }],
  };
  assert.deepEqual(await observation(db, x), {
    observed: "30",
    snapshot: digest,
  });
  assert.equal(await observation(db, { ...x, unit: "MW" }), null);
});
test("country, period, unit, goal, independent reviewer and conflicts are checked before using a numeric comparison", async () => {
  const f = await setup();
  await f.act(grant);
  await f.inspect();
  await scheduleChecked(f.db, f.cfg, f.s, "Pilot", f.clock());
  const doc = {
    periodEvidence: { value: "2025", status: "Explicit" },
    citations: [{ quote: "During 2025 access reached 30% in Ghana." }],
    goals: [{ id: 10, quote: "access" }],
  };
  assert.equal(quoted(doc, source, "30"), true);
  for (const patch of [{ unit: "MW" }, { year: 2024 }])
    assert.equal(quoted(doc, { ...source, ...patch }, "30"), false);
  await f.db.patch("fullResearch", f.id, {
    state: "Draft",
    body: JSON.stringify(doc),
  });
  const job = await f.db.get("fullResearch", f.id);
  for (const [amount, result] of [
    ["30", "Numeric match"],
    ["31", "Conflict"],
  ]) {
    await f.act({ ...source, amount, url: source.url + amount });
    const [official] = await f.db.list("primarySources", { amount });
    const view = await newsView(
      f.db,
      f.staff,
      new URLSearchParams("view=full"),
      f.clock(),
    );
    assert.deepEqual(
      view.items[0].suggestions.find((v) => v.source === official.$id),
      { source: official.$id, claims: ["30"], observed: amount },
    );
    const x = {
      action: "newsCompare",
      id: f.id,
      revision: 1,
      source: official.$id,
      claim: "30",
      consent: true,
    };
    await assert.rejects(f.act(x));
    await assert.rejects(f.act({ ...x, claim: "0" }, f.staff));
    await f.act(x, f.staff);
    await assert.rejects(f.act(x, f.staff));
    const [c] = await f.db.list("primaryChecks", { source: official.$id });
    assert.equal(c.result, result);
    if (amount === "30") await checkConflicts(f.db, job, f.clock());
    else {
      await assert.rejects(checkConflicts(f.db, job, f.clock()));
      await f.act({
        action: "newsRetire",
        id: official.$id,
        revision: 1,
        consent: true,
      });
      await assert.rejects(f.act(x, f.staff));
    }
  }
  assert.equal((await f.db.get("fullResearch", f.id)).lead, "-");
});
test("corrected URL must be screened again even if a prior cache entry exists", async () => {
  const f = await setup();
  await f.act(grant);
  await f.inspect();
  await scheduleChecked(f.db, f.cfg, f.s, "Pilot", f.clock());
  await f.db.patch("fullResearch", f.id, { state: "Held" });
  await f.act({
    action: "newsOriginalURL",
    consent: true,
    id: f.id,
    url: f.s.url,
  });
  let reads = 0;
  const cfg = {
    ...f.cfg,
    mode: "pilot",
    read: async () => {
      reads++;
      return { body: body + "Republished from another publisher" };
    },
  };
  await admitted(f, cfg);
  await researchTick(f.db, cfg, () => assert.fail("paid generation"), f.clock);
  assert.equal(reads, 1);
  assert.equal((await f.db.get("fullResearch", f.id)).state, "Unavailable");
  assert.equal(
    (await f.db.get("articleRights", f.id)).reason,
    "Third-party exception",
  );
  assert.equal(await f.db.get("charges", f.id), undefined);
});
test("legacy grants, expiry and renewal invalidate original research even after a successful check", async () => {
  const f = await setup();
  await f.act({ ...grant, expires: "2026-12-21" });
  await f.inspect();
  const j = { $id: f.id, url: f.s.url, digest: f.s.digest };
  assert.ok(await allowed(f.db, j, f.clock()));
  f.advance(86400000);
  assert.equal(await allowed(f.db, j, f.clock()), false);
  await f.act({ ...grant, revision: 1 });
  assert.equal(await allowed(f.db, j, f.clock()), false);
  await f.inspect();
  assert.ok(await allowed(f.db, j, f.clock()));
  const [g] = await f.db.list("publisherRights");
  await f.db.patch("publisherRights", g.$id, { state: "Approved" });
  assert.equal(await allowed(f.db, j, f.clock()), false);
  assert.equal(await f.db.count("rightsPolicies"), 2);
});
