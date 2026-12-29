import { publicRecords } from "./public.mjs";
import { publicDesk } from "./dispatches.mjs";
import { key } from "./spending.mjs";
import { rows } from "./news-projects.mjs";
import { cleanUrl } from "./feeds.mjs";
import { Failure } from "./administration.mjs";

// Use published case IDs for navigation. Never copy private notes or ownership.
export async function appendRegistrations(db, records) {
  const published = [];
  let after;
  do {
    const page = await db.list(
      "deskCases",
      { state: "Published", kind: ["Institution", "Project", "Milestone"] },
      100,
      "$createdAt",
      after,
    );
    published.push(...page);
    after = page.length === 100 ? page.at(-1).$id : undefined;
  } while (after);
  const children = new Map();
  for (const row of published) {
    if (!children.has(row.parent)) children.set(row.parent, []);
    children.get(row.parent).push(row);
  }
  const entry = (r) => ({
    id: r.$id,
    title: r.title,
    source: r.source,
    summary: r.summary,
    stage: r.stage,
    date: r.occurred,
  });
  for (const org of published.filter((r) => r.kind === "Institution")) {
    const id = org.$id;
    const base = {
      id,
      alias: key("public-org", id),
      name: org.title,
      country: org.country,
      type: org.stage,
      registry: org.reference,
      bulletins: [],
      registration: entry(org),
    };
    const projects = (children.get(id) || []).filter(
      (r) => r.kind === "Project" && r.country === org.country,
    );
    if (!projects.length)
      records.push({
        ...base,
        bulletinOnly: true,
        topic: "Institution",
        project: "Institution registered",
        stage: org.occurred,
      });
    for (const project of projects) {
      const timeline = [
        project,
        ...(children.get(project.$id) || []).filter(
          (r) => r.kind === "Milestone" && r.country === org.country,
        ),
      ]
        .map(entry)
        .sort((a, b) => b.date.localeCompare(a.date));
      records.push({
        ...base,
        projectId: project.$id,
        project: project.title,
        stage: timeline[0].stage,
        topic: "Registered project",
        timeline,
      });
    }
  }
}
export async function directory(db) {
  const records = await publicRecords(db);
  const groups = new Map();
  for (const r of records) {
    r.alias = key("public-org", r.id);
    if (!groups.has(r.alias)) groups.set(r.alias, []);
    r.bulletins = groups.get(r.alias);
  }
  if (db.deskEnabled) await appendRegistrations(db, records);
  for (const r of records)
    if (r.registration) {
      if (!groups.has(r.alias)) groups.set(r.alias, []);
      r.bulletins = groups.get(r.alias);
    }
  for (const b of (await publicDesk(db)).items) {
    if (!b.institution) continue;
    const { id, name } = b.institution;
    if (!groups.has(id)) {
      const bulletins = [];
      groups.set(id, bulletins);
      records.push({
        id,
        alias: id,
        name,
        country: b.country,
        type: "Implementer",
        registry: "Published bulletin",
        bulletinOnly: true,
        bulletins,
        project: b.title,
        topic: "Goal " + b.goal,
        stage: b.period,
      });
    }
    groups.get(id).push({
      id: b.id,
      title: b.title,
      period: b.period,
      text: b.text,
      reference: b.reference,
    });
  }
  return records;
}
export function targetName(records, org, target) {
  for (const r of records.filter((r) => r.id === org || r.alias === org)) {
    if (target === org) return r.name;
    if (!r.bulletinOnly && target === r.projectId) return r.project;
    const b = r.bulletins.find((b) => b.id === target);
    if (b) return b.title + " · " + b.period;
  }
  throw new Failure(
    422,
    "Choose a currently published institution, project or bulletin.",
  );
}
export function details(records, actor, x, kind) {
  const claim = kind === "Claim",
    official =
      kind === "Profile" ||
      (kind === "Evidence" && x.capacity === "Institution");
  const target = claim || kind === "Profile" ? x.org : x.target;
  const name = targetName(records, x.org, target);
  const reference = cleanUrl(x.reference);
  if (
    (x.reference && !reference) ||
    (claim && !reference) ||
    (kind === "Evidence" && !reference && !x.attachment)
  )
    throw new Failure(
      422,
      "Provide a public HTTPS source or, for evidence, a private text file.",
    );
  if (kind !== "Profile" && x.consent !== true)
    throw new Failure(422, "Confirm your submission.");
  const category = claim
    ? typeof x.officialRole === "string"
      ? x.officialRole.trim()
      : ""
    : kind === "Profile"
      ? "Profile revision"
      : x.category;
  if (
    claim
      ? !category ||
        category.length < 2 ||
        category.length > 80 ||
        /[<>\r\n]/.test(category)
      : kind !== "Profile" &&
        !["Identity", "Delivery", "Outcomes", "Attribution", "Other"].includes(
          category,
        )
  )
    throw new Failure(422, "Check the role or subject.");
  if (
    actor.profile.removal ||
    actor.profile.email.toLowerCase() !== actor.user.email.toLowerCase()
  )
    throw new Failure(403, "Check your account and verified email.");
  return {
    target,
    targetName: name.slice(0, 300),
    category,
    reference: reference || "-",
    capacity: claim ? "Applicant" : official ? "Institution" : "Citizen",
    method: "-",
    emailHash: key(actor.user.email.toLowerCase()),
  };
}
export function confirmed(p, d) {
  return (
    p &&
    !p.disabled &&
    !p.removal &&
    d?.capacity === "Applicant" &&
    [
      "Official register",
      "Independent callback",
      "Authorization letter",
    ].includes(d.method) &&
    d.emailHash === key(p.email.toLowerCase())
  );
}
export async function verifiedOrgs(db) {
  const claims = await db.list("requests", {
    kind: "Claim",
    state: "Approved",
  });
  const ids = claims.map((c) => c.account);
  const people = await rows(db, "profiles", ids),
    locks = await rows(db, "sessionLocks", ids),
    meta = await rows(
      db,
      "participation",
      claims.map((c) => c.$id),
    );
  return new Set(
    claims
      .filter(
        (c) =>
          !locks.has(c.account) &&
          confirmed(people.get(c.account), meta.get(c.$id)),
      )
      .map((c) => c.org),
  );
}
export async function descriptions(db, requests) {
  const meta = await rows(
    db,
    "participation",
    requests.map((r) => r.$id),
  );
  return (r) => {
    const d = meta.get(r.$id);
    if (!d) return {};
    const { target, targetName, capacity, reference, category, method } = d;
    return {
      target,
      targetName,
      capacity,
      category,
      reference: reference === "-" ? undefined : reference,
      method: method === "-" ? undefined : method,
    };
  };
}
