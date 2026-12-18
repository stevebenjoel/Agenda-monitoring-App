import {
  saveWatches,
  settings,
  watching,
  digest,
  wording,
} from "./indicator-alerts.mjs";
import { indicators } from "./studies.mjs";
import { key, iso, controls } from "./spending.mjs";
import { validId } from "./config.mjs";
import { publicRecords } from "./public.mjs";
import { briefData, renderBrief } from "../research/briefing.mjs";
import { countries, regions, metrics, years } from "../src/atlasData.ts";

const never = "9999-12-31T23:59:59.999Z";
const labels = {
  English: "en",
  French: "fr",
  Portuguese: "pt",
  Swahili: "sw",
  Arabic: "ar",
};
const periods = ["Off", "Daily", "Weekly", "Monthly", "Quarterly", "Annual"];
const defaults = {
  version: 0,
  place: "AFR",
  metric: "all",
  cadence: "Off",
  watch: false,
  mailReports: false,
  mailAlerts: false,
  nextReport: never,
};
function requireValid(ok) {
  if (!ok)
    throw Object.assign(
      Error("Check preferences, consent or current notification status."),
      { notice: true },
    );
}
export function nextEdition(cadence, now) {
  if (cadence === "Off") return never;
  const date = new Date(now);
  date.setUTCHours(8, 0, 0, 0);
  if (date.getTime() <= now) date.setUTCDate(date.getUTCDate() + 1);
  if (cadence === "Weekly")
    date.setUTCDate(date.getUTCDate() + ((8 - date.getUTCDay()) % 7));
  const interval = { Monthly: 1, Quarterly: 3, Annual: 12 }[cadence];
  if (interval) {
    if (date.getUTCDate() !== 1) date.setUTCMonth(date.getUTCMonth() + 1, 1);
    date.setUTCMonth(Math.ceil(date.getUTCMonth() / interval) * interval, 1);
  }
  return date.toISOString();
}
const log = (t, id, actor, action, subject = "-") =>
  t.add("events", id, { actor, action, subject });
export async function preference(t, actor, x, now = Date.now()) {
  const id = actor.account;
  requireValid(actor.verified);
  if (x.op === "readNotice") {
    requireValid(validId(x.id));
    const n = await t.get("notifications", x.id);
    requireValid(n?.account === id);
    if (n.unread) await t.patch("notifications", x.id, { unread: false });
    return {};
  }
  const old = await t.get("subscriptions", id);
  const previous = old ?? defaults;
  const stop = x.op === "unsubscribe";
  requireValid(
    stop || (x.op === "subscribe" && x.version === previous.version),
  );
  const { place, metric, cadence, watch, mailReports, mailAlerts } = stop
    ? defaults
    : x;
  requireValid(
    periods.includes(cadence) &&
      [watch, mailReports, mailAlerts].every((v) => typeof v === "boolean") &&
      (place === "AFR" ||
        regions.includes(place) ||
        countries.some((c) => c.code === place)) &&
      (metric === "all" || indicators.has(metric)) &&
      (!mailReports || cadence !== "Off") &&
      (!(mailAlerts || mailReports) || x.consent === true) &&
      (!actor.profile.removal || stop),
  );
  const version = previous.version + 1,
    nextReport = nextEdition(cadence, now);
  const monitor = await saveWatches(
    t,
    id,
    { version, metric, place },
    stop ? {} : x,
    requireValid,
  );
  const row = {
    version,
    place,
    metric,
    cadence,
    watch,
    mailReports,
    mailAlerts,
    changed: iso(now),
    reportSince: iso(now),
    checked: iso(now),
    nextReport,
    wake:
      (monitor || watch) && iso(now + 3600000) < nextReport
        ? iso(now + 3600000)
        : nextReport,
  };
  await log(
    t,
    key("subscription", id, version),
    id,
    stop
      ? "Unsubscribed"
      : "Preferences · " +
          cadence +
          " · watch " +
          Number(watch) +
          " · email alerts " +
          Number(mailAlerts) +
          " reports " +
          Number(mailReports),
    String(version),
  );
  if (old) await t.patch("subscriptions", id, row);
  else await t.add("subscriptions", id, row);
  await t.patch("profiles", id, { updates: mailAlerts || mailReports });
  return {};
}
export async function inbox(db, actor, after) {
  requireValid(actor.verified && (!after || validId(after)));
  const account = actor.account;
  const [sub, rows, unread, workers, config] = await Promise.all([
    db.get("subscriptions", account),
    db.list("notifications", { account }, 16, "$createdAt", after),
    db.count("notifications", { account, unread: true }),
    db.list("workers", {}, 20, "seen"),
    db.get("indicatorWatches", account),
  ]);
  const active = workers.filter(
    (w) =>
      ["Idle", "Processing"].includes(w.status) &&
      Date.parse(w.seen) > Date.now() - 90000,
  );
  return {
    subscription: {
      ...(sub ?? defaults),
      ...settings(sub ?? defaults, config),
    },
    unread,
    periods,
    worker: !!active.length,
    email: active.some((w) => JSON.parse(w.limits).email === true),
    next: rows.length > 15 ? rows[14].$id : null,
    items: rows.slice(0, 15).map((r) => ({
      id: r.$id,
      kind: r.kind,
      title: r.title,
      body: r.body,
      link: r.link,
      at: r.at,
      unread: r.unread,
      state:
        r.state === "Queued" && sub?.version !== r.version
          ? "Suppressed"
          : r.state,
    })),
  };
}
function wants(s, kind) {
  return kind === "Report" ? s?.mailReports : s?.mailAlerts;
}
export async function notify(
  t,
  account,
  ref,
  kind,
  title,
  body,
  link,
  now = Date.now(),
  subscription,
) {
  const id = key("notice", account, kind, ref);
  if (await t.get("notifications", id)) return;
  const s = subscription ?? (await t.get("subscriptions", account));
  const mail = wants(s, kind);
  await t.add("notifications", id, {
    account,
    kind,
    title,
    body,
    link,
    at: iso(now),
    unread: true,
    state: mail ? "Queued" : "Inbox",
    wake: mail ? iso(now) : never,
    attempts: 0,
    version: s?.version ?? 0,
  });
}
export function report(
  s,
  locale,
  now,
  projects,
  lang = labels[locale] ?? "en",
) {
  const w = wording(lang);
  const year = years.at(-1);
  const data = briefData({
    places: [s.place],
    metrics:
      s.metric === "all"
        ? [0, 1, 2]
        : [metrics.findIndex((m) => m.code === s.metric)],
    lang,
    year,
    base: years.at(-6),
  });
  const b = renderBrief(data);
  const body = [
    b.title,
    b.intro,
    ...b.sections.map((v) =>
      [
        v.title,
        ...v.lines,
        v.publisher + " · " + v.code + " · " + v.updated,
        v.url,
        "SHA-256 " + v.hash,
      ].join("\n"),
    ),
    b.note,
    w.publicProjects +
      " · " +
      projects.length +
      " · " +
      iso(now).slice(0, 10) +
      "\n" +
      w.projects +
      " · " +
      s.reportSince.slice(0, 10) +
      " – " +
      iso(now).slice(0, 10) +
      " · " +
      projects.filter((r) =>
        r.evidence.some(
          (e) => e.released > s.reportSince && e.released <= iso(now),
        ),
      ).length,
  ].join("\n\n");
  return {
    title:
      (lang === "en" ? s.cadence + " intelligence report" : w.report) +
      " · " +
      iso(now).slice(0, 10),
    body,
  };
}
function matching(records, s, rules) {
  return records.filter(
    (r) =>
      (s.metric === "all" || rules.some((rule) => rule.code === r.metric)) &&
      (s.place === "AFR" ||
        s.place === r.country ||
        countries.some((c) => c.code === r.country && c.region === s.place)),
  );
}
async function scheduled(db, s, now, records) {
  await db.transaction(async (t) => {
    const row = await t.get("subscriptions", s.$id);
    if (
      !row ||
      row.version !== s.version ||
      row.wake !== s.wake ||
      row.wake > iso(now)
    )
      return;
    const p = await t.get("profiles", s.$id);
    const config = await t.get("indicatorWatches", s.$id);
    const { rules, language } = settings(s, config);
    const projects = matching(records, s, rules);
    const due = s.nextReport <= iso(now);
    const nextReport = due ? nextEdition(s.cadence, now) : s.nextReport;
    const wake =
      (s.watch || watching(rules)) && iso(now + 3600000) < nextReport
        ? iso(now + 3600000)
        : nextReport;
    await t.patch("subscriptions", s.$id, {
      wake,
      checked: iso(now),
      reportSince: due ? iso(now) : s.reportSince,
      nextReport,
    });
    if (!p || p.disabled || p.removal || (await t.get("sessionLocks", s.$id)))
      return;
    const lang = language || labels[p.locale] || "en",
      w = wording(lang);
    const result = await digest(t, s, config, rules, lang, due);
    if (result.matched.length) {
      await notify(
        t,
        s.$id,
        key("indicator", s.version, s.checked),
        "Indicator",
        w.alert + " · " + result.place,
        [result.place, ...result.alerts].join("\n\n"),
        "/intelligence?country=" +
          encodeURIComponent(s.place) +
          "&series=" +
          result.matched[0],
        now,
        s,
      );
    }
    if (due) {
      const edition =
        s.metric === "all"
          ? report(s, p.locale, now, projects, lang)
          : {
              title:
                w.report + " · " + result.place + " · " + iso(now).slice(0, 10),
              body: [
                result.place,
                ...result.reports,
                w.publicProjects + " · " + projects.length,
              ].join("\n\n"),
            };
      await notify(
        t,
        s.$id,
        s.nextReport,
        "Report",
        edition.title,
        edition.body,
        "/intelligence?country=" +
          encodeURIComponent(s.place) +
          (s.metric === "all" ? "" : "&series=" + encodeURIComponent(s.metric)),
        now,
        s,
      );
    }
    if (s.watch) {
      const n = projects.filter((r) =>
        r.evidence.some(
          (e) => e.released > s.checked && e.released <= iso(now),
        ),
      ).length;
      if (n)
        await notify(
          t,
          s.$id,
          s.checked,
          "Evidence",
          w.evidence,
          w.projects + " · " + n,
          "/institutions",
          now,
          s,
        );
    }
  });
}
export function emailChannel(env, sdk) {
  if (!env.AGENDA_EMAIL_ENABLED || env.AGENDA_EMAIL_ENABLED === "false")
    return null;
  const origin = env.SITE_ORIGIN?.replace(/\/$/, "");
  if (
    env.AGENDA_EMAIL_ENABLED !== "true" ||
    !origin ||
    !origin.startsWith("https://") ||
    new URL(origin).origin !== origin
  )
    throw Error("Invalid hosted email configuration");
  return { origin, users: sdk.users, messaging: sdk.messaging };
}
async function allowed(db, n, now) {
  const [p, s, lock] = await Promise.all([
    db.get("profiles", n.account),
    db.get("subscriptions", n.account),
    db.get("sessionLocks", n.account),
  ]);
  if (
    !p ||
    p.disabled ||
    p.removal ||
    lock ||
    !p.updates ||
    !wants(s, n.kind) ||
    s.version !== n.version ||
    Date.parse(n.at) < now - 86400000
  )
    return null;
  return p;
}
async function dispatch(db, id, channel, clock) {
  const now = clock();
  const task = await db.transaction(async (t) => {
    const n = await t.get("notifications", id);
    if (!n || n.wake > iso(now) || !["Queued", "Sending"].includes(n.state))
      return;
    if (n.attempts >= 3) {
      await t.patch("notifications", id, { state: "Unconfirmed", wake: never });
      return;
    }
    const attempts = n.attempts + 1;
    await log(t, key("delivery", id, attempts), "worker", "Email attempt", id);
    await t.patch("notifications", id, {
      state: "Sending",
      wake: iso(now + 120000),
      attempts,
    });
    return { ...n, attempts };
  });
  if (!task) return;
  let state = "Suppressed",
    wake = never;
  try {
    const p = await allowed(db, task, clock());
    if (p) {
      const u = await channel.users.get({ userId: task.account });
      const target = u.targets?.find(
        (t) =>
          t.providerType === "email" &&
          t.userId === u.$id &&
          t.identifier === u.email &&
          t.expired === false,
      );
      const config = await db.get("indicatorWatches", task.account);
      const lang =
        (config?.version === task.version && config.language) ||
        labels[p.locale] ||
        "en";
      const w = wording(lang);
      const fresh = await db.get("notifications", id);
      if (
        target?.$id &&
        u.$id === task.account &&
        u.status &&
        u.emailVerification &&
        u.registration === p.registered &&
        u.email === p.email &&
        fresh.state === "Sending" &&
        fresh.attempts === task.attempts &&
        fresh.wake > iso(clock()) &&
        (await allowed(db, task, clock())) &&
        !(await controls(db)).paused
      ) {
        const link = channel.origin + "/account/notifications";
        const publicDigest =
          task.kind === "Report" || task.kind === "Indicator";
        const body = publicDigest
          ? task.body + "\n" + channel.origin + task.link
          : w.privateUpdate;
        await channel.messaging.createEmail({
          messageId: id,
          targets: [target.$id],
          subject:
            "Agenda 2063 Monitor · " + (publicDigest ? task.title : w.account),
          content: body + "\n\n" + w.manage + "\n" + link,
          html: false,
        });
        state = "Accepted";
      }
    }
  } catch (e) {
    if (e.code === 409) state = "Unconfirmed";
    else if (task.attempts < 3) {
      state = "Queued";
      wake = iso(clock() + 60000 * task.attempts);
    } else state = e.code >= 400 && e.code < 500 ? "Failed" : "Unconfirmed";
  }
  await db.transaction(async (t) => {
    const n = await t.get("notifications", id);
    if (n.state !== "Sending" || n.attempts !== task.attempts) return;
    await t.patch("notifications", id, { state, wake });
    await log(
      t,
      key("delivery-result", id, task.attempts),
      "worker",
      "Email " + state,
      id,
    );
  });
}
export async function notificationTick(db, channel, clock = Date.now) {
  const now = clock();
  const due = await db.due("subscriptions", "wake", iso(now), 10);
  if (due.length) {
    const records = await publicRecords(db);
    for (const s of due) await scheduled(db, s, now, records);
  }
  if (channel)
    for (const n of await db.due("notifications", "wake", iso(clock()), 3))
      await dispatch(db, n.$id, channel, clock);
}
