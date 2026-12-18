import { indicators } from "../backend/studies.mjs";
import { registry } from "../backend/registry.mjs";
import test from "node:test";
import JSZip from "jszip";
import assert from "node:assert/strict";
import { publishing, draft } from "./publication-fixture.mjs";
import { exportData, snapshot, sha } from "../backend/editions.mjs";
import { slides } from "../backend/render-publication.mjs";
const decide = (r, action = "publish") => ({
  id: r.id,
  version: r.version,
  digest: r.digest,
  consent: true,
  action,
  reason: "Checked against the published series",
});
test("independent publication, private artifacts, consistent exports and immediate withdrawal", async () => {
  const f = publishing();
  await assert.rejects(f.act({ account: "m", permissions: [] }, draft));
  await assert.rejects(f.act(f.staff, { ...draft, place: "not-a-country" }));
  await f.act(f.staff, { ...draft, title: "PRIVATE UNTRUSTED INPUT" });
  await assert.rejects(f.act(f.staff, draft));
  const [queued] = (await f.read(f.admin)).items;
  await assert.rejects(f.act(f.admin, decide(queued)));
  await Promise.all([f.tick(), f.tick()]);
  const [review] = (await f.read(f.admin)).items;
  assert.equal(review.state, "Review");
  assert.equal(f.files.size, 2);
  assert.equal((await f.read(null)).items.length, 0);
  await assert.rejects(f.read(null, review.id, "pdf"));
  await assert.rejects(f.read({ ...f.staff, account: "other" }, review.id));
  await assert.rejects(
    f.act({ ...f.admin, account: f.staff.account }, decide(review)),
  );
  await assert.rejects(f.act(f.admin, { ...decide(review), consent: false }));
  await assert.rejects(f.act(f.admin, decide(queued)));
  await f.act(f.admin, decide(review));
  const view = await f.read(null, review.id);
  assert.doesNotMatch(
    JSON.stringify(view),
    /PRIVATE|reviewer|actor|Checked against|fileId/,
  );
  assert.equal(sha(await f.read(null, review.id, "json")), view.digest);
  const csv = (await f.read(null, review.id, "csv")).toString();
  assert.equal(csv.trim().split("\r\n").length, 31);
  assert.match(csv, /EG.ELC.ACCS.ZS/);
  const pdf = await f.read(null, review.id, "pdf"),
    pptx = await f.read(null, review.id, "pptx");
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.equal(pptx.subarray(0, 2).toString(), "PK");
  assert.match(pptx.toString("latin1"), /ppt\/charts\/chart1.xml/);
  const zip = await JSZip.loadAsync(pptx, { checkCRC32: true });
  assert.match(pdf.toString("latin1"), /\/Subtype \/Image/);
  assert.ok(zip.file(/^ppt\/media\/.+\.png$/i).length);
  const manifest = await zip.file("[Content_Types].xml").async("string");
  for (const [, path] of manifest.matchAll(/PartName="\/([^"]+)"/g))
    assert.ok(zip.file(path), path);
  const file = JSON.parse(
    (await f.db.get("publications", review.id)).files,
  ).pdf;
  f.files.get(file.fileId)[0] = 0;
  await assert.rejects(f.read(null, review.id, "pdf"), { status: 409 });
  const live = await f.read(f.admin, review.id);
  await f.act(f.admin, decide(live, "withdraw"));
  for (const ext of [undefined, "pdf", "pptx", "csv", "json"])
    await assert.rejects(f.read(null, review.id, ext), { status: 404 });
});
test("recurring draft stays private until reviewed and supersedes the old version", async () => {
  const f = publishing();
  await f.act(f.staff, { ...draft, cadence: "Monthly" });
  await f.tick();
  const [one] = (await f.read(f.admin)).items;
  await f.act(f.admin, decide(one));
  f.advance(32 * 86400000);
  await f.tick();
  await f.tick();
  const [two] = (await f.read(f.admin)).items;
  assert.equal(two.edition, 2);
  assert.equal(two.state, "Review");
  assert.equal((await f.read(null)).items[0].id, one.id);
  await f.act(f.admin, decide(two));
  await assert.rejects(f.read(null, one.id));
  assert.equal((await f.read(null)).items[0].id, two.id);
  await f.db.patch("publications", two.id, { body: "altered" });
  assert.equal((await f.read(null)).items.length, 0);
  await assert.rejects(f.read(null, two.id, "pptx"));
});
test("storage drift fails closed, bounded worker retries and editorial rejection", async () => {
  const f = publishing();
  const config = f.storage.getBucket;
  f.storage.getBucket = async () => ({
    ...(await config()),
    $permissions: ["public"],
  });
  await f.act(f.staff, draft);
  for (let i = 0; i < 3; i++) {
    await f.tick();
    f.advance(180000);
  }
  const [failed] = (await f.read(f.staff)).items;
  assert.equal(failed.state, "Failed");
  assert.equal(f.files.size, 0);
  await f.act(f.staff, decide(failed, "retry"));
  f.storage.getBucket = config;
  await f.tick();
  const [r] = (await f.read(f.admin)).items;
  await f.act(f.admin, decide(r, "reject"));
  assert.equal((await f.read(null)).items.length, 0);
});
test("CSV preserves missing values and quotes formula-like labels, sparse decks contain native slides", async () => {
  const d = snapshot({ ...draft, place: "BWA" }, 1, Date.now());
  assert.ok(d.indicators.some((r) => r.points.some((p) => p.level === null)));
  const deck = await slides(d);
  assert.match(deck.toString("latin1"), /ppt\/slides\/slide5.xml/);
  const csv = exportData({ ...d, geography: "=test" }, "csv").toString();
  assert.match(csv, /"'=test"/);
  assert.match(csv, /,20\d\d,,0,1,/);
});

test("scheduled registry bundles freeze each source and render every indicator into the public downloads", async () => {
  const f = publishing();
  const x = {
    ...draft,
    metric: "SP.POP.TOTL",
    additional: ["SG_NHR_CMPLNC", "EG.ELC.ACCS.ZS"],
    cadence: "Weekly",
    base: 2000,
  };
  for (const additional of [
    ["unknown"],
    [x.metric],
    ["SG_NHR_CMPLNC", "SG_NHR_CMPLNC"],
    [...x.additional, "IT.NET.USER.ZS"],
    "all",
  ])
    await assert.rejects(f.act(f.staff, { ...x, additional }), { status: 422 });
  await f.act(f.staff, x);
  await f.tick();
  const [r] = (await f.read(f.admin)).items;
  assert.equal(r.state, "Review");
  await f.act(f.admin, decide(r));
  const read = (fmt) => f.read(null, r.id, fmt);
  const bytes = await read("json");
  assert.equal(sha(bytes), r.digest);
  const d = JSON.parse(bytes);
  assert.deepEqual(
    d.indicators.map((i) => i.code),
    [x.metric, ...x.additional],
  );
  assert.equal(d.indicators[1].provider, "UN");
  const csv = (await read("csv")).toString();
  assert.equal(csv.trim().split("\r\n").length, 76);
  assert.match(csv, /aspiration/);
  for (const i of d.indicators)
    assert.ok(csv.includes(i.code) && csv.includes(i.hash));
  const pdf = await read("pdf");
  assert.equal(pdf.toString("latin1").match(/\/Type \/Page\b/g).length, 6);
  const slides = await JSZip.loadAsync(await read("pptx"));
  assert.equal(slides.file(/^ppt\/slides\/slide\d+.xml$/).length, 5);
  f.advance(8 * 86400000);
  await f.tick();
  await f.tick();
  const [next] = (await f.read(f.admin)).items;
  assert.equal(next.edition, 2);
  assert.equal(next.state, "Review");
  assert.deepEqual(next.additional, x.additional);
  assert.deepEqual(await read("json"), bytes);
});
test("temporary data gaps defer a scheduled bundle without replacing the approved report", async () => {
  const f = publishing(),
    metric = "SP.POP.TOTL";
  await f.act(f.staff, {
    ...draft,
    metric,
    additional: ["SG_NHR_CMPLNC"],
    cadence: "Weekly",
  });
  await f.tick();
  const [r] = (await f.read(f.admin)).items;
  await f.act(f.admin, decide(r));
  const body = JSON.stringify({ values: { NGA: { 2023: 100 } } });
  await f.db.add("indicatorJobs", metric, {
    digest: sha(body),
    state: "Current",
    lease: "-",
    attempts: 0,
    wake: new Date(f.clock()).toISOString(),
    updated: new Date(f.clock()).toISOString(),
  });
  await f.db.add("indicatorChunks", "new", { series: metric, part: 0, body });
  f.advance(8 * 86400000);
  await f.tick();
  const next = await f.db.get("publications", r.id);
  assert.equal(next.state, "Public");
  assert.ok(
    Date.parse(next.wake) > f.clock() &&
      Date.parse(next.wake) < f.clock() + 9 * 86400000,
  );
  assert.equal((await f.read(null, r.id)).digest, r.digest);
});
test("series without a bundled snapshot can publish after an observed worker update", async () => {
  for (const metric of indicators.keys()) {
    if ((await registry(null, metric)).origin !== "No snapshot") continue;
    const f = publishing();
    await assert.rejects(f.act(f.staff, { ...draft, metric }), { status: 422 });
    const body = JSON.stringify({
      unit: "fixture units",
      values: { NGA: { 2024: 0 } },
    });
    await f.db.add("indicatorJobs", metric, {
      digest: sha(body),
      state: "Current",
      lease: "-",
      attempts: 0,
      wake: new Date(f.clock()).toISOString(),
      updated: new Date(f.clock()).toISOString(),
    });
    await f.db.add("indicatorChunks", "fixture", {
      series: metric,
      part: 0,
      body,
    });
    await f.act(f.staff, { ...draft, metric });
    await f.tick();
    const [r] = (await f.read(f.admin)).items;
    assert.equal(r.state, "Review");
    const [i] = JSON.parse(await f.read(f.admin, r.id, "json")).indicators;
    assert.equal(i.level, 0);
    assert.equal(i.origin, "Worker");
    assert.equal(i.points[0].level, null);
    assert.ok((await f.read(f.admin, r.id, "csv")).toString().includes(metric));
    assert.equal(
      (await f.read(f.admin, r.id, "pdf")).subarray(0, 5).toString(),
      "%PDF-",
    );
  }
});
