import {
  triggers,
  rulesFor,
  sourceLines,
} from "../backend/indicator-alerts.mjs";
import { languages } from "../research/briefing.mjs";
import { indicators, observe } from "../backend/studies.mjs";
import { sha } from "../backend/editions.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { lab } from "./impact-fixture.mjs";
import {
  emailChannel,
  notify,
  inbox,
  preference,
  notificationTick,
  nextEdition,
} from "../backend/notifications.mjs";
const member = {
  account: "reader",
  verified: true,
  profile: { role: "Member" },
};
const subscription = {
  op: "subscribe",
  version: 0,
  cadence: "Daily",
  watch: false,
  metric: "all",
  place: "NGA",
  mailAlerts: true,
  mailReports: true,
  consent: true,
};
async function setup(f = fixture()) {
  const registered = "2026-10-01T00:00:00Z",
    email = "reader@example.test";
  await f.db.add("profiles", "reader", {
    role: "Member",
    email,
    registered,
    locale: "French",
    updates: false,
    disabled: false,
    removal: false,
  });
  const user = {
    $id: "reader",
    status: true,
    emailVerification: true,
    targets: [
      {
        $id: "mail",
        providerType: "email",
        identifier: email,
        userId: "reader",
        expired: false,
      },
    ],
    email,
    registration: registered,
  };
  const sent = [];
  const sdk = {
    users: { get: async () => user },
    messaging: { createEmail: async (x) => sent.push(x) },
  };
  const channel = emailChannel(
    { AGENDA_EMAIL_ENABLED: "true", SITE_ORIGIN: "https://site.example" },
    sdk,
  );
  const save = (x) =>
    f.db.transaction((t) => preference(t, member, x, f.clock()));
  const alert = (ref = "one") =>
    notify(
      f.db,
      "reader",
      ref,
      "Profile",
      "Status",
      "Private test note",
      "/account",
      f.clock(),
    );
  const run = () => notificationTick(f.db, channel, f.clock);
  const view = () => inbox(f.db, member);
  return { ...f, channel, sent, user, save, run, view, alert };
}
test("consent is explicit, inbox ownership is enforced and offline alerts remain in-app", async () => {
  assert.equal(emailChannel({}, {}), null);
  assert.throws(() =>
    emailChannel(
      { AGENDA_EMAIL_ENABLED: "true", SITE_ORIGIN: "http://invalid.example" },
      {},
    ),
  );
  const f = await setup();
  for (const patch of [
    { consent: false },
    { place: "other" },
    { cadence: "Hour" },
    { metric: "invalid" },
    { watch: 1 },
    { version: 1 },
  ])
    await assert.rejects(f.save({ ...subscription, ...patch }));
  await f.alert();
  await f.alert();
  const data = await f.view();
  assert.equal(data.unread, 1);
  assert.equal(data.items[0].state, "Inbox");
  const read = { op: "readNotice", id: data.items[0].id };
  await assert.rejects(preference(f.db, { ...member, account: "other" }, read));
  await f.save(read);
  assert.equal((await f.view()).unread, 0);
  await assert.rejects(inbox(f.db, { ...member, verified: false }));
  await f.run();
  assert.equal(f.sent.length, 0);
});
test("UTC report calendar handles month boundaries, leap years and Monday cutoffs", () => {
  const next = (period, stamp) =>
    nextEdition(period, Date.parse(stamp)).slice(0, 16);
  assert.equal(next("Daily", "2028-02-28T08:00Z"), "2028-02-29T08:00");
  assert.equal(next("Weekly", "2026-12-21T07:59Z"), "2026-12-21T08:00");
  assert.equal(next("Weekly", "2026-12-21T08:00Z"), "2026-12-28T08:00");
  assert.equal(next("Monthly", "2027-01-31T15:00Z"), "2027-02-01T08:00");
  assert.equal(next("Quarterly", "2027-02-01T07:59Z"), "2027-04-01T08:00");
  assert.equal(next("Annual", "2027-01-01T08:00Z"), "2028-01-01T08:00");
});
test("scheduled indicator summaries carry current editions, source links and projections", async () => {
  const f = await setup();
  await f.save({ ...subscription, metric: "SP.POP.TOTL" });
  f.advance(2 * 86400000);
  await f.run();
  const [r] = (await f.view()).items;
  assert.match(r.body, /Projection linéaire/);
  assert.match(r.body, /SP.POP.TOTL/);
  assert.match(r.link, /series=SP.POP.TOTL/);
  assert.doesNotMatch(r.body, /%/);
});
test("scheduled reports coalesce missed editions, cite historical data and only target the verified mailbox", async () => {
  const f = await setup();
  await f.save(subscription);
  await f.run();
  assert.equal(f.sent.length, 0);
  f.advance(8 * 3600000 + 3 * 86400000);
  await Promise.all([f.run(), f.run()]);
  assert.equal(f.sent.length, 1);
  const [r] = (await f.view()).items;
  assert.equal(r.kind, "Report");
  assert.equal(r.state, "Accepted");
  assert.match(r.body, /Nigéria|Nigeria/);
  assert.match(r.body, /2024/);
  assert.match(r.body, /SHA-256/);
  assert.equal(f.sent[0].messageId, r.id);
  assert.deepEqual(f.sent[0].targets, ["mail"]);
  assert.equal(f.sent[0].html, false);
  assert.match(
    f.sent[0].content,
    /https:\/\/site.example\/account\/notifications/,
  );
  await f.run();
  assert.equal(f.sent.length, 1);
});
test("pending mail is suppressed after opt-out, account changes, locks or deletion requests", async () => {
  for (const action of [
    "stop",
    "changed",
    "disabled",
    "unverified",
    "locked",
    "removal",
    "expired",
  ]) {
    const f = await setup();
    await f.save({ ...subscription, cadence: "Off", mailReports: false });
    await f.alert();
    if (action === "stop") await f.save({ op: "unsubscribe" });
    if (action === "changed") f.user.email = "different@example.test";
    if (["disabled", "removal"].includes(action))
      await f.db.patch("profiles", "reader", { [action]: true });
    if (action === "unverified") f.user.emailVerification = false;
    if (action === "locked")
      await f.db.add("sessionLocks", "reader", { changeId: "change" });
    if (action === "expired") f.advance(86400001);
    await f.run();
    assert.equal(f.sent.length, 0);
    assert.equal((await f.view()).items[0].state, "Suppressed");
  }
});
test("provider failures back off, retries retain one message ID and private details stay out of reminders", async () => {
  const f = await setup();
  await f.save(subscription);
  await f.alert();
  const ids = [];
  f.channel.messaging.createEmail = async (x) => {
    ids.push(x.messageId);
    assert.doesNotMatch(x.content, /Private test note/);
    throw Error("timeout");
  };
  await f.run();
  await f.run();
  assert.equal(ids.length, 1);
  f.advance(60000);
  await f.run();
  f.advance(120000);
  await f.run();
  f.advance(60000);
  await f.run();
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 1);
  assert.equal((await f.view()).items[0].state, "Unconfirmed");
});
test("hourly evidence watch only announces newly released matching projects", async () => {
  const f = await setup(await lab());
  await f.save({
    ...subscription,
    watch: true,
    mailReports: false,
    mailAlerts: false,
    cadence: "Off",
  });
  f.advance(1000);
  await f.command(
    { action: "publishSource", id: f.anchor, consent: true },
    { account: "publisher", permissions: ["review"] },
  );
  f.advance(3600000);
  await f.run();
  f.advance(3600000);
  await f.run();
  const view = await f.view();
  assert.equal(view.unread, 1);
  assert.equal(view.items[0].kind, "Evidence");
  assert.doesNotMatch(view.items[0].body, /Sample Energy|reviewer/);
});
test("worker pause defers scheduled reports and consent is rechecked during dispatch", async () => {
  const f = await setup();
  await f.save(subscription);
  await f.db.add("controls", "director", {
    version: 1,
    paused: true,
    paid: false,
  });
  f.advance(8 * 3600000);
  const { director } = await import("../backend/director.mjs");
  const job = director(f.db, { clock: f.clock, email: f.channel });
  await job.tick();
  assert.equal((await f.view()).items.length, 0);
  await f.db.patch("controls", "director", { paused: false });
  f.channel.users.get = async () => {
    await f.save({ op: "unsubscribe" });
    return f.user;
  };
  await job.tick();
  assert.equal(f.sent.length, 0);
  assert.equal((await f.view()).items[0].state, "Suppressed");
});
test("worker suppresses delivery when the verified address has no matching Appwrite email target", async () => {
  const f = await setup();
  await f.save(subscription);
  f.user.targets[0].identifier = "another@example.test";
  await f.alert();
  await f.run();
  assert.equal(f.sent.length, 0);
  assert.equal((await f.view()).items[0].state, "Suppressed");
});

const metric = "SP.POP.TOTL";
const selected = {
  ...subscription,
  metric,
  language: "fr",
  cadence: "Off",
  mailReports: false,
  rules: [{ code: metric, mode: "Above", threshold: 100 }],
};
async function refresh(f, value, year = 2024, series = metric) {
  const body = JSON.stringify({
    values: { NGA: { [year]: value } },
    unit: "people",
  });
  const job = {
    digest: sha(body),
    state: "Current",
    lease: "-",
    attempts: 0,
    wake: new Date(f.clock()).toISOString(),
    updated: new Date(f.clock()).toISOString(),
  };
  const op = (await f.db.get("indicatorJobs", series)) ? "patch" : "add";
  await f.db[op]("indicatorJobs", series, job);
  await f.db[op]("indicatorChunks", series, { series, part: 0, body });
}
test("all 827 codes support watches with bounded unique rules and validated thresholds", async () => {
  assert.equal(indicators.size, 827);
  for (const code of indicators.keys()) {
    const rules = [{ code, mode: "Change" }];
    assert.deepEqual(rulesFor({ rules }, code, assert.ok), rules);
  }
  const f = await setup();
  for (const patch of [
    { language: "xx" },
    { rules: [] },
    { rules: [{ code: metric, mode: "Unknown" }] },
    { rules: [...selected.rules, ...selected.rules] },
    { rules: [{ code: metric, mode: "Above", threshold: "100" }] },
    { rules: [...selected.rules, { code: "BAD", mode: "Rise" }] },
    {
      rules: [
        ...selected.rules,
        ...Array.from(indicators.keys())
          .slice(0, 3)
          .map((code) => ({ code, mode: "Rise" })),
      ],
    },
  ])
    await assert.rejects(f.save({ ...selected, ...patch }));
  assert.equal((await f.view()).subscription.version, 0);
});
test("thresholds cross strictly, missing values are distinct from zero, and older years cannot trigger", () => {
  const p = { year: 2024, level: 0, count: 1, unit: "kWh" };
  const fires = (mode, change) =>
    triggers({ mode, threshold: 0 }, p, { ...p, ...change });
  assert.ok(fires("Above", { level: 0.01 }));
  assert.ok(fires("Below", { level: -1 }));
  assert.ok(fires("Rise", { level: 1 }));
  assert.ok(fires("Fall", { level: -2 }));
  assert.ok(fires("Change", { year: 2025 }));
  assert.ok(fires("Change", { count: 2 }));
  for (const change of [
    { level: 0 },
    { year: 2023, level: 1 },
    { level: 1, unit: "Wh" },
    { level: null },
  ])
    assert.ok(!fires("Above", change));
  assert.ok(triggers({ mode: "Change" }, { ...p, level: null }, p));
});
test("hourly monitoring batches matching changes once, re-arms after reversal and suppresses mail on unsubscribe", async () => {
  const f = await setup(),
    second = "EG.ELC.ACCS.ZS";
  await refresh(f, 100);
  await refresh(f, 40, 2024, second);
  const rules = [...selected.rules, { code: second, mode: "Rise" }];
  await f.save({ ...selected, rules });
  assert.deepEqual((await f.view()).subscription.rules, rules);
  const hour = async () => {
    f.advance(3600000);
    await f.run();
  };
  await hour();
  assert.equal(f.sent.length, 0);
  await refresh(f, 110);
  await refresh(f, 45, 2024, second);
  f.advance(3600000);
  await Promise.all([f.run(), f.run()]);
  assert.equal(f.sent.length, 1);
  assert.match(f.sent[0].subject, /Alerte sur les indicateurs/);
  assert.match(f.sent[0].content, /Observation précédente/);
  assert.match(f.sent[0].content, /Seuil · 100/);
  assert.match(f.sent[0].content, /EG.ELC.ACCS.ZS/);
  assert.match(f.sent[0].content, /se désabonner/);
  await refresh(f, 120);
  await hour();
  await refresh(f, 90);
  await hour();
  assert.equal(f.sent.length, 1);
  await refresh(f, 101);
  f.advance(3600000);
  await notificationTick(f.db, null, f.clock);
  assert.equal((await f.view()).unread, 2);
  await f.save({ op: "unsubscribe" });
  await f.run();
  assert.equal(f.sent.length, 1);
  assert.deepEqual((await f.view()).subscription.rules, []);
});
test("all delivery languages render all selected series and preserve email opt-in", async () => {
  for (const [language, title] of Object.entries({
    en: "Intelligence report",
    fr: "Rapport d’analyse",
    pt: "Relatório de análise",
    sw: "Ripoti ya uchambuzi",
    ar: "تقرير تحليلي",
  })) {
    const f = await setup();
    const codes = [metric, "EG.ELC.ACCS.ZS", "SG_NHR_CMPLNC"];
    await f.save({
      ...subscription,
      metric,
      language,
      rules: codes.map((code) => ({ code, mode: "Off" })),
    });
    f.advance(86400000);
    await f.run();
    assert.ok(f.sent[0].subject.includes(title));
    for (const code of codes) assert.ok(f.sent[0].content.includes(code));
    assert.equal((f.sent[0].content.match(/SHA-256/g) ?? []).length, 3);
  }
});
test("all registry summaries retain provenance and fit a three-indicator notice in every delivery language", async () => {
  for (const code of indicators.keys()) {
    const row = await observe(null, code, "AFR");
    for (const lang of languages) {
      const text = sourceLines(row, lang).join("\n");
      assert.ok(
        text.includes(row.hash) &&
          text.includes(code) &&
          text.includes(row.url),
      );
      assert.doesNotMatch(text, /undefined|NaN/);
      assert.ok(text.length < 1600);
    }
  }
});
