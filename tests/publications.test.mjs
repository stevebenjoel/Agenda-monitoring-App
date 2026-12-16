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
