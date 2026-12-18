import { randomUUID } from "node:crypto";
import { Failure } from "./administration.mjs";
import { validId } from "./config.mjs";
import { confirmed } from "./participation.mjs";
import { iso, key } from "./spending.mjs";
import { indicators } from "./studies.mjs";
import { registry } from "./registry.mjs";
import { study } from "../src/study.ts";
import { countries, regions } from "../src/atlasData.ts";
import { framework } from "../research/framework.mjs";
import { cell } from "./editions.mjs";

function check(
  ok,
  status = 403,
  message = "An eligible subscription or institutional licence is required.",
) {
  if (!ok) throw new Failure(status, message);
}
export const active = (m, now) =>
  m?.state === "Active" && Date.parse(m.until) > now;
const pool = (id) => key("institution-licence", id);
async function claims(t, account, org) {
  const p = await t.get("profiles", account);
  if (
    !p?.email ||
    p.disabled ||
    p.removal ||
    (await t.get("sessionLocks", account))
  )
    return [];
  const rows = await t.list(
    "requests",
    { account, ...(org ? { org } : {}), kind: "Claim", state: "Approved" },
    101,
  );
  check(
    rows.length <= 100,
    409,
    "Institutional claims require a capacity review.",
  );
  const result = [];
  for (const row of rows) {
    const detail = await t.get("participation", row.$id);
    if (detail?.target === row.org && confirmed(p, detail))
      result.push({ org: row.org, name: detail.targetName, claim: row.$id });
  }
  return result;
}
async function shared(t, account, r, now) {
  if (!r?.enabled) return null;
  const m = await t.get("memberships", r.member);
  if (
    !active(m, now) ||
    m.plan !== "Institution" ||
    pool(m.$id) !== r.$id ||
    m.lockKey !== "account-" + m.account
  )
    return null;
  const own = (await claims(t, m.account, r.org)).find(
    (c) => c.claim === r.claim,
  );
  if (!own || !(await claims(t, account, r.org)).length) return null;
  return {
    id: r.$id,
    goal: r.goal,
    name: own.name,
    download: m.download && r.download,
    plan: m.plan,
  };
}
export async function licences(t, account, m, now) {
  const verified = await claims(t, account),
    grants = [];
  for (const c of verified) {
    const rows = await t.list(
      "institutionLicences",
      { org: c.org, enabled: true },
      101,
    );
    check(rows.length <= 100, 409, "Licence capacity exceeded.");
    for (const r of rows) {
      if (r.member === m?.$id) continue;
      const grant = await shared(t, account, r, now);
      if (grant) grants.push(grant);
    }
  }
  const result = { grants };
  if (active(m, now) && m.plan === "Institution") {
    const previous = await t.get("institutionLicences", pool(m.$id));
    result.sharing = {
      organizations: verified
        .filter((c) => !previous || c.org === previous.org)
        .map(({ org, name }) => ({ org, name })),
      version: previous?.version ?? 0,
      enabled: previous?.enabled ?? false,
      current: !!(previous && (await shared(t, account, previous, now))),
      goal: previous?.goal ?? 0,
      download: previous?.download ?? false,
    };
  }
  return result;
}
export async function share(t, a, m, x, now) {
  check(
    active(m, now) &&
      m.plan === "Institution" &&
      m.account === a.account &&
      x.consent === true,
  );
  const id = pool(m.$id),
    old = await t.get("institutionLicences", id);
  check(
    (old?.version ?? 0) === x.version,
    409,
    "Refresh the licence before editing.",
  );
  const version = x.version + 1;
  await t.add("events", key("institution-licence", id, version), {
    actor: a.account,
    subject: id,
    action: x.enabled
      ? "Enabled institutional benchmarks"
      : "Revoked institutional benchmarks",
  });
  if (x.enabled === false) {
    check(old?.enabled);
    await t.patch("institutionLicences", id, { enabled: false, version });
  } else {
    check(
      x.enabled === true &&
        validId(x.org) &&
        (!old || old.org === x.org) &&
        Number.isInteger(x.goal) &&
        x.goal >= 0 &&
        x.goal <= 20 &&
        typeof x.download === "boolean" &&
        (!x.download || m.download),
    );
    const [claim] = await claims(t, a.account, x.org);
    check(claim);
    const data = {
      member: m.$id,
      org: x.org,
      claim: claim.claim,
      goal: x.goal,
      enabled: true,
      version,
      download: x.download,
    };
    if (old) await t.patch("institutionLicences", id, data);
    else await t.add("institutionLicences", id, data);
  }
  return {};
}

export async function usage(t, plan, code, channel, now) {
  await t.add("benchmarkUsage", randomUUID(), {
    month: iso(now).slice(0, 7),
    plan,
    code,
    channel,
  });
}
export async function activity(db, now) {
  const month = iso(now).slice(0, 7);
  const rows = await db.list("benchmarkUsage", { month }, 2001);
  const stats = new Map();
  for (const r of rows.slice(0, 2000)) {
    const id = r.plan + "/" + r.code;
    const g = stats.get(id) ?? {
      plan: r.plan,
      code: r.code,
      views: 0,
      exports: 0,
      api: 0,
      shared: 0,
    };
    if (r.channel === "API") g.api++;
    else if (r.channel.endsWith("CSV")) g.exports++;
    else g.views++;
    if (r.channel.startsWith("Shared")) g.shared++;
    stats.set(id, g);
  }
  return {
    month,
    limited: rows.length > 2000,
    rows: [...stats.values()].sort(
      (a, b) => b.views + b.exports + b.api - (a.views + a.exports + a.api),
    ),
  };
}
export async function compare(t, code, year) {
  const metric = indicators.get(code),
    data = await registry(t, code),
    base = Math.max(2000, year - 5);
  const groups = new Map(
    regions.map((region) => [
      region,
      study(
        metric,
        data,
        region,
        countries.filter((c) => c.region === region).map((c) => c.code),
        base,
        year,
      ),
    ]),
  );
  const rows = countries.map((c) => {
    const r = study(metric, data, c.code, [c.code], base, year),
      g = groups.get(c.region);
    return {
      country: c.name,
      iso: c.code,
      region: c.region,
      level: r.level,
      change: r.change,
      median: g.level,
      difference:
        r.level === null || g.level === null
          ? null
          : Number((r.level - g.level).toPrecision(14)),
      reporting: g.count,
      total: g.total,
    };
  });
  const meta = groups.values().next().value;
  return {
    rows,
    year,
    base,
    code,
    name: metric.name,
    goal: metric.goal,
    aspiration: framework.goals[metric.goal - 1].aspiration,
    context: metric.context,
    unit: meta.unit,
    suffix: meta.suffix,
    changeUnit: meta.changeUnit || meta.unit,
    blocked: meta.blocked,
    publisher: meta.publisher,
    source: meta.url,
    updated: meta.updated,
    revision: data.revision,
  };
}
function exportRows(d) {
  const { rows, ...metadata } = d;
  const records = rows.map((row) => ({ ...row, ...metadata }));
  return Buffer.from(
    [Object.keys(records[0]), ...records.map(Object.values)]
      .map((row) => row.map(cell).join(","))
      .join("\r\n") + "\r\n",
  );
}
export async function premiumRead(t, a, m, csv, query, now, legacy) {
  const q = new URLSearchParams(query);
  for (const k of q.keys())
    check(
      ["indicator", "year", "licence", "revision"].includes(k) &&
        q.getAll(k).length === 1,
      422,
      "Invalid benchmark filter.",
    );
  const licence = q.get("licence");
  check(licence === null || validId(licence), 422);
  const rights = licence
    ? await shared(
        t,
        a.account,
        await t.get("institutionLicences", licence),
        now,
      )
    : active(m, now)
      ? m
      : null;
  check(rights && (!csv || rights.download));
  let result;
  const code = q.get("indicator");
  if (!q.size) result = legacy(csv);
  else {
    const metric = indicators.get(code),
      year = q.get("year");
    check(
      metric &&
        /^20[0-9]{2}$/.test(year) &&
        Number(year) <= new Date(now).getUTCFullYear(),
      422,
      "Select a registry indicator and supported year.",
    );
    check(!rights.goal || rights.goal === metric.goal);
    const data = await compare(t, code, Number(year));
    check(
      !q.has("revision") || q.get("revision") === data.revision,
      409,
      "Source changed. Refresh the benchmark.",
    );
    result = csv ? exportRows(data) : data;
  }
  await usage(
    t,
    rights.plan,
    code ?? "all",
    (licence ? "Shared" : "Owner") + (csv ? "CSV" : "View"),
    now,
  );
  return result;
}
