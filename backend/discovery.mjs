import { createHash } from "node:crypto";
import { key, iso } from "./spending.mjs";
export const digest = (data) => createHash("sha256").update(data).digest("hex");
function requireValid(ok) {
  if (!ok)
    throw Object.assign(Error("Invalid evidence or review"), {
      director: true,
    });
}
export function catalogueOrigin(env) {
  if (!env.ARD_DISCOVERY_ENABLED || env.ARD_DISCOVERY_ENABLED === "false")
    return null;
  const raw = env.ARD_CATALOGUE_ORIGIN;
  requireValid(
    env.ARD_DISCOVERY_ENABLED === "true" &&
      typeof raw === "string" &&
      raw.length <= 280 &&
      /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(raw) &&
      URL.canParse(raw),
  );
  return new URL(raw).origin;
}
const scopeOf = (cp) =>
  [cp.scope.country, cp.series?.code, cp.scope.year].join("/");
const slug = /^[A-Za-z0-9_-]{1,48}$/;
async function read(url, send, max) {
  const res = await send(url, {
    headers: { Accept: "application/json" },
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  requireValid(
    res.ok &&
      /^application\/json\b/i.test(res.headers.get("content-type") ?? ""),
  );
  const chunks = [];
  let size = 0;
  for await (const c of res.body) {
    size += c.length;
    requireValid(size <= max);
    chunks.push(c);
  }
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    Buffer.concat(chunks),
  );
}
import { cleanUrl } from "./feeds.mjs";
import { currentBinding } from "./bridge.mjs";
export function decode(row) {
  const x = JSON.parse(row.body);
  const linked =
    typeof x?.research === "string" &&
    /^[a-f0-9]{36}$/.test(x.research) &&
    /^[a-f0-9]{36}$/.test(row.mission);
  requireValid(
    digest(row.body) === row.digest &&
      (!row.$id || row.$id === key("lead", row.digest)) &&
      (linked
        ? !!row.url && cleanUrl(row.url) === row.url
        : /^https:\/\/[a-z0-9.-]+\/agenda\/v1\/records\/[a-zA-Z0-9_-]{1,48}\.json$/.test(
            row.url,
          )),
  );
  const fields = {
    ...(linked ? { research: 36 } : {}),
    publisher: 120,
    registry: 48,
    institution: 150,
    category: 60,
    projectId: 48,
    project: 180,
    stage: 32,
    role: 32,
    locator: 160,
    lineage: 48,
    country: 3,
    metric: 64,
    published: 10,
  };
  requireValid(
    Object.keys(x).length === Object.keys(fields).length + 1 &&
      Object.entries(fields).every(
        ([k, n]) =>
          typeof x[k] === "string" &&
          x[k].trim() === x[k] &&
          x[k].length > 0 &&
          x[k].length <= n &&
          !/[<>\p{Cc}\p{Cf}]/u.test(x[k]),
      ),
  );
  requireValid(
    [x.country, x.metric, x.year].join("/") === row.scope &&
      Number.isInteger(x.year) &&
      [x.registry, x.projectId, x.lineage].every((v) => slug.test(v)) &&
      ["Implements", "Funds", "Oversees"].includes(x.role) &&
      [
        "Announced",
        "Planned",
        "Funded",
        "Implementation",
        "Completed",
        "Suspended",
        ...(linked ? ["Commissioned", "Operational", "Abandoned"] : []),
      ].includes(x.stage),
  );
  requireValid(
    /^\d{4}-\d\d-\d\d$/.test(x.published) &&
      Number.isFinite(Date.parse(x.published)) &&
      iso(Date.parse(x.published)).slice(0, 10) === x.published &&
      x.published <= row.found.slice(0, 10),
  );
  return x;
}
export function intact(r) {
  try {
    decode(r);
    return true;
  } catch {
    return false;
  }
}
// The catalogue supplies opaque identifiers. Remote documents cannot redirect the worker or specify a host.
export async function discover(db, cp, origin, send, job, now) {
  if (!origin || !cp.scope.country || !cp.series)
    return {
      status: "Catalogue disabled or country and indicator required",
      leads: [],
      calls: 0,
    };
  const scope = scopeOf(cp);
  const index = JSON.parse(
    await read(origin + "/agenda/v1/" + scope + ".json", send, 32768),
  );
  requireValid(Array.isArray(index) && index.length <= 100);
  const leads = [],
    seen = new Set();
  const ids = [
    ...new Set(
      index
        .filter(
          (x) =>
            typeof x?.sha256 === "string" && /^[a-f0-9]{64}$/.test(x.sha256),
        )
        .map((x) => key("lead", x.sha256)),
    ),
  ];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    for (const r of await db.list("leads", { $id: batch }, batch.length))
      seen.add(r.$id);
  }
  let skipped = 0,
    invalid = 0,
    calls = 1;
  for (const item of index) {
    if (calls === 4) break;
    if (
      typeof item?.id !== "string" ||
      !slug.test(item.id) ||
      typeof item.sha256 !== "string" ||
      !/^([a-f0-9]{64})$/.test(item.sha256)
    ) {
      invalid++;
      continue;
    }
    const id = key("lead", item.sha256);
    if (seen.has(id)) {
      skipped++;
      continue;
    }
    const url = origin + "/agenda/v1/records/" + item.id + ".json";
    calls++;
    try {
      const body = await read(url, send, 3000);
      const data = {
        mission: job.$id,
        actor: job.actor,
        scope,
        state: "Pending",
        url,
        digest: item.sha256,
        body,
        reviewer: "-",
        note: "-",
        found: iso(now),
      };
      requireValid(!decode(data).research);
      leads.push({ id, data });
      seen.add(id);
    } catch {
      invalid++;
    }
  }
  return {
    leads,
    calls,
    status:
      leads.length +
      " new for review · " +
      skipped +
      " duplicates · " +
      invalid +
      " invalid or unavailable",
  };
}
export async function decide(t, actor, x, now = Date.now()) {
  const r = await t.get("leads", x.id);
  requireValid(
    actor.permissions.includes("review") &&
      r &&
      r.actor !== actor.account &&
      typeof x.note === "string" &&
      x.note.trim().length >= 8 &&
      x.note.length <= 400,
  );
  const state = x.decision;
  requireValid(
    (r.state === "Pending" && ["Verified", "Rejected"].includes(state)) ||
      (r.state === "Verified" && state === "Revoked"),
  );
  const a = decode(r);
  const org = key("institution", a.country, a.registry),
    project = key("project", org, a.projectId);
  if (state === "Verified") {
    requireValid(await currentBinding(t, r));
    const existing = await t.list(
      "institutions",
      { country: a.country, registry: a.registry },
      1,
    );
    requireValid(
      !existing.length ||
        (existing[0].$id === org &&
          existing[0].name === a.institution &&
          existing[0].category === a.category),
    );
    if (!existing.length)
      await t.add("institutions", org, {
        country: a.country,
        name: a.institution,
        category: a.category,
        registry: a.registry,
        state: "Indexed",
      });
    const prior = await t.get("projects", project);
    // Registration alone supplies no indicator. Bind the first reviewed
    // metric only when the matching registration is still approved.
    if (t.deskEnabled && prior?.sector === "Unclassified" && prior.org === org &&
        prior.title === a.project && prior.country === a.country) {
      const [institution] = await t.list("deskCases", {
        kind:"Institution", country:a.country, reference:a.registry, state:["Approved","Published"]
      }, 1);
      const registration = institution && await t.get("deskCases",
        key("desk", "Project", a.country, institution.$id, a.projectId));
      if (registration && ["Approved", "Published"].includes(registration.state) &&
          registration.title === prior.title && registration.parent === institution.$id) {
        await t.patch("projects", project, {sector:a.metric});
        prior.sector = a.metric;
      }
    }
    requireValid(
      !prior ||
        (prior.title === a.project &&
          prior.sector === a.metric &&
          prior.org === org),
    );
    if (!prior)
      await t.add("projects", project, {
        org,
        title: a.project,
        sector: a.metric,
        country: a.country,
        stage: "See evidence",
      });
    await t.add("sources", x.id, {
      url: r.url,
      publisher: a.publisher,
      digest: r.digest,
      state: "Allowed",
    });
    await t.add("evidence", x.id, {
      project,
      source: x.id,
      digest: r.digest,
      locator: a.locator,
      state,
    });
    await t.add("edges", x.id, {
      origin: org,
      target: project,
      relation: a.role,
      evidence: x.id,
    });
  } else if (state === "Revoked") {
    const release = await t.get("releases", x.id);
    if (release?.state === "Public")
      await t.patch("releases", x.id, {
        state: "Withdrawn",
        actor: actor.account,
        version: release.version + 1,
        at: iso(now),
      });
    await t.patch("sources", x.id, { state });
    await t.patch("evidence", x.id, { state });
  }
  await t.patch("leads", x.id, {
    state,
    note: x.note.trim(),
    reviewer: actor.account,
  });
  await t.add("events", key("decide", x.id, r.state), {
    actor: actor.account,
    subject: x.id,
    action: "Evidence " + state,
  });
}
export async function active(t, rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.$id);
  const [sources, evidence] = await Promise.all(
    ["sources", "evidence"].map((table) =>
      t.list(table, { $id: ids }, ids.length),
    ),
  );
  const eligible = rows.filter(
    (r) =>
      r.state === "Verified" &&
      intact(r) &&
      sources.some(
        (s) =>
          s.$id === r.$id &&
          s.state === "Allowed" &&
          s.digest === r.digest &&
          s.url === r.url,
      ) &&
      evidence.some(
        (e) =>
          e.$id === r.$id &&
          e.state === "Verified" &&
          e.digest === r.digest &&
          e.source === r.$id,
      ),
  );
  const current = [];
  for (const r of eligible) if (await currentBinding(t, r)) current.push(r);
  return current;
}
export async function intelligence(t, cp) {
  if (!cp.scope.country || !cp.series) return [];
  const rows = await t.list(
    "leads",
    { scope: scopeOf(cp), state: "Verified" },
    51,
  );
  if (rows.length > 50) throw Error("Evidence scope exceeds review window");
  return (await active(t, rows))
    .map((r) => ({ ...decode(r), id: r.$id, url: r.url, digest: r.digest }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
export function profiles(records) {
  const groups = new Map();
  for (const r of records) {
    const k = JSON.stringify([
      r.country,
      r.registry,
      r.projectId,
      r.year,
      r.metric,
    ]);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return [...groups.values()].map((items) => {
    const conflict = new Set(items.map((x) => x.stage + "/" + x.role)).size > 1;
    const multiple = items.some((x) =>
      items.some(
        (y) =>
          x.publisher.toLowerCase() !== y.publisher.toLowerCase() &&
          x.lineage !== y.lineage,
      ),
    );
    return {
      items,
      status: conflict
        ? "Conflicting accounts"
        : multiple
          ? "Multiple publishers and lineages"
          : "Single origin or repeated account",
    };
  });
}
