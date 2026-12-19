import { Failure } from "./administration.mjs";
import { key, iso, controls } from "./spending.mjs";
import { rows, storyDigest } from "./news-projects.mjs";
import { verifiedItems } from "./progress.mjs";
import { cleanUrl } from "./feeds.mjs";
import { members } from "../data/members.mjs";

const never = "9999-12-31T23:59:59.999Z";
const cap = 300;
const valid = (id) => typeof id === "string" && /^[a-f0-9]{36}$/.test(id);
function check(
  ok,
  message = "Review release rights and refresh the source or indicator.",
) {
  if (!ok) throw new Failure(422, message);
}
function headline(s, src) {
  if (
    !s ||
    src?.state !== "Active" ||
    src.country !== s.country ||
    s.digest !== storyDigest(s) ||
    cleanUrl(s.url) !== s.url
  )
    return;
  const data = {
    title: s.title,
    url: s.url,
    publisher: src.name,
    country: s.country,
    published: s.published,
  };
  return {
    data,
    binding: key("headline", s.digest, s.source, src.rights, data),
  };
}
async function measures(db, selections) {
  const saved = await rows(
    db,
    "newsChecks",
    selections.map((r) => r.$id),
  );
  const benchmarks = [];
  for (const r of selections) {
    const record = saved.get(r.$id);
    if (!record?.kind.startsWith("Impact-") || record.actor === r.actor)
      continue;
    const b = JSON.parse(record.body);
    if (!b.withdrawn && cleanUrl(b.reference) === b.reference)
      benchmarks.push({ ...b, id: r.$id, version: record.version });
  }
  const result = new Map();
  for (const b of await verifiedItems(db, { permissions: [] }, benchmarks)) {
    const place = members.find((m) => m.code === b.country);
    if (!place) continue;
    // Only explicitly reviewed fields may cross the public boundary.
    const data = {
      id: key("bulletin", b.id, b.version),
      caseId: key("public-project", b.caseId),
      country: b.country,
      period: b.period,
      goal: b.goal.id,
      ...(b.link ? { series: b.link.code } : {}),
      score: b.score,
      institution: b.institution
        ? { id: key("public-org", b.institution.id), name: b.institution.name }
        : null,
      title: place.name + " · " + b.goal.title,
      text:
        "The recorded " +
        (b.field === "beneficiaries" ? "reach" : "output") +
        " was " +
        b.reading.actual +
        " " +
        b.reading.unit +
        " against a target of " +
        b.target +
        " and a baseline of " +
        b.baseline +
        ". This represents " +
        b.score +
        " out of 100 points toward the project target.",
      reference: b.reference,
      ...(b.correction
        ? { correction: [b.correction.primary, b.correction.secondary] }
        : {}),
    };
    result.set(b.id, {
      // Internal provenance for independent award review. Never serialize this object.
      institutionId: b.institution?.id,
      benchmarkActor: saved.get(b.id).actor,
      correctionRequest: b.correction?.request,
      data,
      binding: key(
        "bulletin",
        b.revision,
        b.version,
        b.institution?.registry,
        data,
      ),
      revision: b.revision,
      version: b.version,
    });
  }
  return result;
}
export async function releaseSelection(t, actor, x, now) {
  if (!actor.permissions.includes("review"))
    throw new Failure(403, "Publication review required.");
  check(
    valid(x.id) &&
      ["Headline", "Indicator"].includes(x.kind) &&
      x.consent === true,
  );
  const prior = await t.get("publicSelections", x.id);
  check(
    (prior?.version ?? 0) === x.version && (!prior || prior.kind === x.kind),
  );
  const version = x.version + 1;
  const row = {
    kind: x.kind,
    version,
    actor: actor.account,
    state: "Withdrawn",
    updated: iso(now),
    wake: never,
    binding: "-",
    body: "-",
  };
  if (x.withdraw === true) {
    check(["Public", "Queued", "Stale"].includes(prior?.state));
  } else {
    check(!prior || ["Withdrawn", "Stale"].includes(prior.state));
    check(
      (await t.count("publicSelections", { kind: x.kind, state: "Public" })) +
        (await t.count("publicSelections", { kind: x.kind, state: "Queued" })) <
        cap,
      "Withdraw older selections before publishing more.",
    );
    if (x.kind === "Headline") {
      const s = await t.get("newsStories", x.id);
      check(s && s.digest === x.digest);
      const item = headline(s, await t.get("newsSources", s.source));
      check(item);
      row.state = "Public";
      row.body = JSON.stringify({
        title: item.data.title,
        country: item.data.country,
      });
      row.binding = item.binding;
    } else {
      const item = (
        await measures(t, [{ $id: x.id, actor: actor.account }])
      ).get(x.id);
      check(
        item && item.version === x.benchmark && item.revision === x.revision,
        "An independent reviewer must approve a current verified benchmark.",
      );
      row.binding = item.binding;
      row.state = "Queued";
      row.body = JSON.stringify({
        title: item.data.title,
        period: item.data.period,
        country: item.data.country,
      });
      row.wake = iso(now);
    }
  }
  await t.add("events", key("public-selection", x.id, version), {
    actor: actor.account,
    action: x.kind + " " + row.state,
    subject: x.id,
  });
  if (prior) await t.patch("publicSelections", x.id, row);
  else await t.add("publicSelections", x.id, row);
}
export async function dispatchTick(db, now) {
  const jobs = await db.due("publicSelections", "wake", iso(now), 5);
  for (const job of jobs) {
    if (job.state !== "Queued" || job.kind !== "Indicator") continue;
    await db.transaction(async (t) => {
      const row = await t.get("publicSelections", job.$id);
      if (
        row?.version !== job.version ||
        row.state !== "Queued" ||
        (await controls(t)).paused
      )
        return;
      // Re-evaluate independence, conflicts, identity and reviewer separation at release.
      const item = (await measures(t, [row])).get(row.$id);
      const version = row.version + 1;
      const ok = item?.binding === row.binding;
      await t.add("events", key("public-selection", job.$id, version), {
        actor: "worker",
        subject: job.$id,
        action: ok ? "Published research bulletin" : "Skipped stale bulletin",
      });
      await t.patch("publicSelections", job.$id, {
        version,
        state: ok ? "Public" : "Stale",
        body: ok ? JSON.stringify(item.data) : "-",
        updated: iso(now),
        wake: never,
      });
    });
  }
}
export async function selectionList(db, actor) {
  if (!actor.permissions.includes("review"))
    throw new Failure(403, "Publication review required.");
  const list = await db.list(
    "publicSelections",
    { state: ["Public", "Queued"] },
    cap * 2,
  );
  return list
    .map((r) => {
      const { title, period, country } = JSON.parse(r.body);
      return {
        id: r.$id,
        title,
        period,
        country,
        state: r.state,
        kind: r.kind,
        version: r.version,
        updated: r.updated,
      };
    })
    .sort((a, b) => b.updated.localeCompare(a.updated));
}
export async function releasedMeasures(db, approved) {
  const eligible = await measures(db, approved);
  const out = [];
  for (const r of approved) {
    const item = eligible.get(r.$id);
    if (
      r.state === "Public" &&
      r.kind === "Indicator" &&
      item?.binding === r.binding &&
      JSON.stringify(item.data) === r.body
    )
      out.push({ ...item, released: r.updated, publisher: r.actor });
  }
  return out;
}
export async function publicDesk(db) {
  const releases = await db.list(
    "publicSelections",
    { state: "Public" },
    cap * 2 + 1,
  );
  if (releases.length > cap * 2)
    throw new Failure(503, "Publication capacity exceeded.");
  const articles = releases.filter((r) => r.kind === "Headline");
  const stories = await rows(
    db,
    "newsStories",
    articles.map((r) => r.$id),
  );
  const sources = await rows(
    db,
    "newsSources",
    [...stories.values()].map((s) => s.source),
  );
  const news = [];
  for (const r of articles) {
    const s = stories.get(r.$id),
      item = headline(s, sources.get(s?.source));
    if (item?.binding === r.binding)
      news.push({ ...item.data, released: r.updated });
  }
  const approved = releases.filter((r) => r.kind === "Indicator");
  const items = (await releasedMeasures(db, approved)).map(
    ({ data, released }) => ({ ...data, released }),
  );
  const recent = (a, b) => b.released.localeCompare(a.released);
  return {
    news: news.sort(recent),
    items: items.sort(recent),
    checked: iso(Date.now()),
  };
}
const escape = (s) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
// Accept the revalidated public desk only. Never query private drafts from a public feed.
export function bulletinRss(items, origin) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Agenda 2063 Monitor · Verified intelligence</title><link>' +
    escape(origin) +
    "/intelligence</link><description>Independently reviewed project measurements</description>" +
    items
      .map(
        (r) =>
          "<item><title>" +
          escape(r.title + " · " + r.period) +
          '</title><guid isPermaLink="false">' +
          escape(r.id) +
          "</guid><link>" +
          escape(r.reference) +
          "</link><category>" +
          escape(r.country) +
          "</category><description>" +
          escape(
            (r.correction ? "Corrected after independent review. " : "") +
              r.text,
          ) +
          "</description><pubDate>" +
          new Date(r.released).toUTCString() +
          "</pubDate></item>",
      )
      .join("") +
    "</channel></rss>"
  );
}
export function rss(news, origin) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Agenda 2063 Monitor</title><link>' +
    escape(origin) +
    "/intelligence</link><description>Reviewed headline links to external reporting</description>" +
    news
      .map(
        (n) =>
          "<item><title>" +
          escape(n.title) +
          "</title><link>" +
          escape(n.url) +
          "</link><guid>" +
          escape(n.url) +
          "</guid><category>" +
          escape(n.country) +
          "</category><pubDate>" +
          new Date(n.released).toUTCString() +
          "</pubDate></item>",
      )
      .join("") +
    "</channel></rss>"
  );
}
