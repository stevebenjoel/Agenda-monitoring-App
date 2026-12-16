import { active, decode } from "./discovery.mjs";
import { key, iso } from "./spending.mjs";
import { metrics } from "./intelligence.mjs";

export async function release(t, actor, x, now) {
  const r = await t.get("leads", x.id);
  const previous = await t.get("releases", x.id);
  const publishing = x.action === "publishSource";
  if (
    !actor.permissions.includes("review") ||
    !r ||
    !["publishSource", "withdrawSource"].includes(x.action) ||
    (publishing
      ? previous?.state === "Public" ||
        x.consent !== true ||
        r.actor === actor.account ||
        r.reviewer === actor.account ||
        !(await active(t, [r])).length
      : previous?.state !== "Public")
  )
    throw Object.assign(Error("Independent publication decision required"), {
      director: true,
    });
  if (publishing && (await t.count("releases", { state: "Public" })) >= 500)
    throw Object.assign(Error("Review public catalogue capacity"), {
      director: true,
    });
  const version = (previous?.version ?? 0) + 1;
  const data = {
    actor: actor.account,
    digest: r.digest,
    state: publishing ? "Public" : "Withdrawn",
    version,
    at: iso(now),
  };
  await t.add("events", key("release", x.id, version), {
    actor: actor.account,
    action: x.action,
    subject: x.id,
  });
  if (previous) await t.patch("releases", x.id, data);
  else await t.add("releases", x.id, data);
}
export async function publicRecords(db) {
  const releases = await db.list("releases", { state: "Public" });
  const byId = new Map(releases.map((r) => [r.$id, r]));
  const projects = new Map();
  for (let i = 0; i < releases.length; i += 50) {
    const ids = releases.slice(i, i + 50).map((r) => r.$id);
    const rows = await active(
      db,
      await db.list("leads", { $id: ids }, ids.length),
    );
    for (const row of rows) {
      const permission = byId.get(row.$id);
      if (
        permission?.digest !== row.digest ||
        [row.actor, row.reviewer].includes(permission.actor)
      )
        continue;
      const a = decode(row);
      const id = key("institution", a.country, a.registry),
        projectId = key("project", id, a.projectId);
      const topic = metrics.find((m) => m.code === a.metric)?.title;
      if (!topic) continue;
      if (!projects.has(projectId))
        projects.set(projectId, {
          id,
          projectId,
          name: a.institution,
          registry: a.registry,
          country: a.country,
          type: a.category,
          project: a.project,
          topic,
          metric: a.metric,
          evidence: [],
        });
      projects
        .get(projectId)
        .evidence.push({
          publisher: a.publisher,
          url: row.url,
          locator: a.locator,
          digest: row.digest,
          year: a.year,
          published: a.published,
          stage: a.stage,
          role: a.role,
          released: permission.at,
        });
    }
  }
  return [...projects.values()]
    .map((project) => {
      const evidence = project.evidence.sort(
        (a, b) =>
          b.year - a.year ||
          b.published.localeCompare(a.published) ||
          a.digest.localeCompare(b.digest),
      );
      const latest = evidence.filter((e) => e.year === evidence[0].year);
      const conflict =
        new Set(latest.map((e) => e.stage + "/" + e.role)).size > 1;
      return {
        ...project,
        year: latest[0].year,
        role: conflict ? "Role under review" : latest[0].role,
        stage: conflict ? "Conflicting accounts" : latest[0].stage,
      };
    })
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name) || a.project.localeCompare(b.project),
    );
}
