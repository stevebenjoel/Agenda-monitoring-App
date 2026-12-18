import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import { publishing, draft } from "./publication-fixture.mjs";
import { ceremony } from "./honours-fixture.mjs";
import { secret } from "./awards-fixture.mjs";
import { nominationTick } from "../backend/awards.mjs";
import { publicationAction } from "../backend/publications.mjs";
import { server } from "../backend/server.mjs";
import { pressRoom, currentRelease, pressFeed } from "../backend/press.mjs";
import {
  channels,
  distributionTick,
  distributionStatus,
  cancelDelivery,
} from "../backend/distribution.mjs";

const origin = "https://site.example",
  env = {
    SITE_ORIGIN: origin,
    PRESS_AUTO_PUBLISH: "true",
    PRESS_LANGUAGES: "en,ar",
    PRESS_MASTODON_URL: "https://social.example",
    PRESS_MASTODON_SECRET: "x".repeat(48),
    PRESS_MEDIA_URL: "https://media.example/releases",
    PRESS_MEDIA_SECRET: "y".repeat(48),
  };
const settings = channels(env, true, []),
  c = { origin, awardKey: secret };
const tick = (f, send, config = settings) =>
  distributionTick(
    f.db,
    config,
    (j) => currentRelease(f.db, c, j),
    f.clock,
    send,
  );
async function edition(input = draft) {
  const f = publishing();
  await f.act(f.staff, input);
  await f.tick();
  const [review] = (await f.read(f.admin)).items;
  const data = {
    id: review.id,
    digest: review.digest,
    version: review.version,
    consent: true,
    reason: "Private reviewer notes",
  };
  assert.deepEqual(await pressRoom(f.db, c, "en"), []);
  await f.db.transaction((t) =>
    publicationAction(
      t,
      f.admin,
      { ...data, action: "publish" },
      f.clock(),
      settings,
    ),
  );
  return {
    ...f,
    id: review.id,
    withdraw: () =>
      f.act(f.admin, {
        ...data,
        action: "withdraw",
        version: data.version + 1,
      }),
  };
}
test("external publication requires explicit activation, valid languages and distinct web-only secrets", () => {
  assert.equal(channels({}, true, []), undefined);
  assert.equal(
    channels({ ...env, PRESS_AUTO_PUBLISH: "false" }, true, []),
    undefined,
  );
  assert.throws(() => channels(env, false, []));
  assert.throws(() => channels(env, true, [env.PRESS_MEDIA_SECRET]));
  for (const patch of [
    { PRESS_MEDIA_URL: "http://media.example" },
    { PRESS_LANGUAGES: "en,en" },
    { PRESS_LANGUAGES: "zz" },
    { PRESS_MASTODON_SECRET: "" },
  ])
    assert.throws(() => channels({ ...env, ...patch }, true, []));
});
test("five localized report releases, signed distribution and idempotent provider requests", async () => {
  const f = await edition();
  for (const lang of ["en", "fr", "pt", "sw", "ar"]) {
    const [r] = await pressRoom(f.db, c, lang);
    assert.equal(r.lang, lang);
    assert.match(
      r.body,
      new RegExp((62.5).toLocaleString(lang).replace(".", "\\.")),
    );
    assert.doesNotMatch(JSON.stringify(r), /Private reviewer|fileId|token/);
    assert.ok(r.social.includes("/press/" + lang + "/" + f.id));
  }
  const calls = [];
  const send = async (url, options) => {
    calls.push({ url, ...options });
    return new Response(null, { status: 202 });
  };
  await Promise.all([tick(f, send), tick(f, send)]);
  for (let i = 0; i < 5; i++) await tick(f, send);
  assert.equal(calls.length, 4);
  assert.equal(new Set(calls.map((c) => c.headers["Idempotency-Key"])).size, 4);
  for (const call of calls) {
    assert.equal(call.redirect, "error");
    if (call.url.includes("social.")) {
      assert.equal(
        call.headers.Authorization,
        "Bearer " + env.PRESS_MASTODON_SECRET,
      );
      assert.equal(JSON.parse(call.body).visibility, "public");
      assert.equal(call.url, "https://social.example/api/v1/statuses");
    } else {
      assert.equal(call.headers.Authorization, undefined);
      assert.equal(
        call.headers["X-Agenda-Signature"],
        "sha256=" +
          createHmac("sha256", env.PRESS_MEDIA_SECRET)
            .update(call.headers["X-Agenda-Timestamp"] + "." + call.body)
            .digest("hex"),
      );
    }
  }
  const status = await distributionStatus(f.db, settings);
  assert.ok(status.jobs.every((j) => j.state === "Accepted"));
  assert.doesNotMatch(JSON.stringify(status), /https|SECRET|xxxxx/);
});
test("withdrawals, administrative cancellation, throttling and ambiguous delivery fail safely", async () => {
  const f = await edition();
  const [job] = await f.db.list("pressDeliveries");
  await assert.rejects(cancelDelivery(f.db, f.staff, job.$id, f.clock()));
  await cancelDelivery(f.db, f.admin, job.$id, f.clock());
  await tick(f, async () => new Response(null, { status: 429 }));
  await tick(f, async () => {
    throw Error("provider timeout");
  });
  assert.equal(await f.db.count("pressDeliveries", { state: "Retry" }), 1);
  assert.equal(
    await f.db.count("pressDeliveries", { state: "Unconfirmed" }),
    1,
  );
  await f.withdraw();
  f.advance(65000);
  let sent = 0;
  for (let i = 0; i < 5; i++)
    await tick(f, async () => {
      sent++;
    });
  assert.equal(sent, 0);
  assert.equal(await f.db.count("pressDeliveries", { state: "Cancelled" }), 3);
  assert.deepEqual(await pressRoom(f.db, c, "ar"), []);
});
test("ceremony fans out certified releases and revocation suppresses unsent jobs", async () => {
  const f = await ceremony();
  assert.equal((await pressRoom(f.db, c, "fr")).length, 0);
  f.go("ceremony");
  await nominationTick(f.db, secret, f.f.clock, settings);
  const [release] = await pressRoom(f.db, c, "fr");
  assert.match(release.title, /Lauréat/);
  assert.match(release.body, /65,00/);
  assert.equal(await f.db.count("pressDeliveries"), 4);
  await f.act(f.manager, { action: "cancel", note: "Withdraw the citation" });
  let sent = false;
  await tick(f.f, async () => {
    sent = true;
  });
  assert.equal(sent, false);
  assert.deepEqual(await pressRoom(f.db, c, "fr"), []);
});
test("anonymous Arabic feed and release link stay synchronized with the publication", async () => {
  const f = await edition(),
    cfg = { origin: "http://127.0.0.1" };
  const http = server(cfg, {
    pressRoom: (lang, id) => pressRoom(f.db, cfg, lang, id),
  });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  try {
    cfg.origin += ":" + http.address().port;
    const url = cfg.origin + "/api/press/ar";
    const res = await fetch(url + ".xml");
    assert.match(res.headers.get("content-type"), /rss/);
    assert.match(await res.text(), /بيان صحفي/);
    const record = await (await fetch(url + "/" + f.id)).json();
    assert.equal(record.items[0].id, f.id);
    assert.match(
      pressFeed([{ ...record.items[0], title: "<script>" }], cfg.origin, "ar"),
      /&lt;script&gt;/,
    );
    await f.withdraw();
    assert.doesNotMatch(await (await fetch(url + ".xml")).text(), /<item>/);
  } finally {
    http.close();
  }
});
test("localized releases disseminate every frozen registry series in the approved bundle", async () => {
  const codes = ["SP.POP.TOTL", "SG_NHR_CMPLNC", "EG.ELC.ACCS.ZS"];
  const f = await edition({
    ...draft,
    metric: codes[0],
    additional: codes.slice(1),
  });
  for (const lang of ["en", "fr", "pt", "sw", "ar"]) {
    const [r] = await pressRoom(f.db, c, lang);
    for (const code of codes) assert.ok(r.body.includes(code));
    assert.equal(r.body.match(/SHA-256/g).length, 3);
    assert.match(r.body, /unstats.un.org/);
    assert.ok(pressFeed([r], origin, lang).includes(codes[2]));
  }
  await f.withdraw();
  assert.deepEqual(await pressRoom(f.db, c, "ar"), []);
});
