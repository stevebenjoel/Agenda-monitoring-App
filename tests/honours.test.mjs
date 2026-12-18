import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { server } from "../backend/server.mjs";
import { ceremony } from "./honours-fixture.mjs";
import { credential, announcements, honours } from "../backend/honours.mjs";
import { trustee, note } from "./awards-fixture.mjs";
test("announcement waits for ceremony, publishes once and suppresses stale or altered credentials", async () => {
  const { go, db, tick, hall, round, f } = await ceremony();
  await tick();
  assert.deepEqual((await hall()).winners, []);
  go("ceremony");
  await Promise.all([tick(), tick()]);
  await tick();
  const [award] = (await hall()).winners;
  assert.equal(award.name, "Énergie Ltd");
  assert.equal(award.score, 65);
  assert.equal((await hall(award.citation)).winners[0].results[0].votes, 1);
  assert.equal(await db.count("notifications", { account: "rep" }), 1);
  assert.doesNotMatch(
    JSON.stringify(await hall(award.citation)),
    /supporter|trustee|rep@example|Private claim|juror-one|EN-01/,
  );
  const aggregate = await db.get("awardResults", round);
  await db.patch("awardResults", round, { body: "[]" });
  assert.deepEqual((await hall()).winners, []);
  await db.patch("awardResults", round, { body: aggregate.body });
  await f.act({ ...f.release, version: 2, withdraw: true }, f.publisher);
  assert.deepEqual((await hall(award.citation)).winners, []);
});
test("a suspended approver stops scheduled publication and no unconfigured deployment exposes records", async () => {
  const { go, db, tick, hall } = await ceremony();
  go("ceremony");
  await db.patch("profiles", trustee.account, { disabled: true });
  await assert.rejects(tick());
  assert.deepEqual((await hall()).winners, []);
  assert.equal(await db.count("notifications", { account: "rep" }), 0);
  assert.equal((await honours(db, "")).enabled, false);
});
test("public verification and downloads fail closed on revocation and encode untrusted labels", async () => {
  const { go, tick, hall, manager, act } = await ceremony();
  go("ceremony");
  await tick();
  const [w] = (await hall()).winners;
  const unsafe = { ...w, name: "<script>alert(1)</script> & Co" };
  for (const body of [
    credential(unsafe, "https://example.test"),
    credential(unsafe, "https://example.test", true),
    announcements([unsafe], "https://example.test"),
  ]) {
    assert.doesNotMatch(body, /<script>/);
    assert.match(body, /&lt;script/);
  }
  const c = { origin: "http://127.0.0.1" };
  const http = server(c, { honours: hall });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  try {
    c.origin += ":" + http.address().port;
    const url = c.origin + "/api/honours/" + w.citation;
    for (const file of ["/badge.svg", "/certificate.svg"]) {
      const res = await fetch(url + file);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.match(res.headers.get("content-type"), /image\/svg/);
      const body = await res.text();
      assert.ok(body.includes(c.origin + "/hall-of-fame/" + w.citation));
      assert.match(body, /Énergie Ltd/);
      assert.match(body, /<image [^>]+href="data:image\/png;base64,/);
    }
    const rss = () =>
      fetch(c.origin + "/api/award-announcements.xml").then((r) => r.text());
    assert.match(await rss(), /Énergie Ltd/);
    assert.equal((await fetch(url)).status, 200);
    await act(manager, { action: "cancel", note });
    for (const file of ["", "/badge.svg", "/certificate.svg"])
      assert.equal((await fetch(url + file)).status, 404);
    assert.doesNotMatch(await rss(), /Énergie Ltd/);
  } finally {
    http.close();
  }
});
