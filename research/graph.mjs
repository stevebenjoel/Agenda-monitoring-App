import { countries } from "./connectors.mjs";
import { framework } from "./framework.mjs";
function similar(a, b) {
  const tokens = (name) =>
    name
      .toLowerCase()
      .replace(/\b(ltd|limited|inc)\b/g, "")
      .replace(/s\b/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "");
  const x = tokens(a),
    y = tokens(b);
  return x.length > 3 && x === y;
}
export function projectGraph(s, missions) {
  const allowed = new Set(
    s.sources.filter((x) => x.status === "Allowed").map((x) => x.url),
  );
  const versions = s.versions.filter((v) => allowed.has(v.url));
  const current = new Set(
    s.sources.filter((x) => allowed.has(x.url)).map((x) => x.current),
  );
  const redirects = new Map(),
    decisions = new Map();
  for (const { op, id, other } of s.reviews) {
    if (op === "merge") redirects.set(other, id);
    if (op === "undo") redirects.delete(other);
    if (["review", "reject", "reopen"].includes(op)) decisions.set(id, op);
  }
  const active = versions.filter((v) => current.has(v.hash));
  const identity = (e) => "org:" + e.country + ":" + e.registry;
  const ids = new Set(active.flatMap((v) => v.entries.map(identity)));
  const nodes = new Map(),
    edges = [],
    orgs = new Map(),
    projects = new Map();
  function node(id, label, kind) {
    if (!nodes.has(id)) nodes.set(id, { id, label, kind });
    return id;
  }
  for (const v of active) {
    const src = node("src:" + v.hash, v.title, "Source");
    v.entries.forEach((e, index) => {
      const country = countries.find((c) => c[0] === e.country);
      const original = identity(e),
        id = ids.has(redirects.get(original))
          ? redirects.get(original)
          : original;
      const p = "project:" + e.country + ":" + e.projectId;
      const ref = { hash: v.hash, row: index + 1, date: v.published };
      const edge = (from, relation, to, state = "Reported") => {
        edges.push({ from, relation, to, ...ref, state });
      };
      if (!orgs.has(id))
        orgs.set(id, {
          id,
          country: e.country,
          name: e.name,
          type: e.type,
          aliases: [],
          members: [],
          projects: [],
          matches: [],
          status:
            { review: "Identity reviewed", reject: "Rejected" }[
              decisions.get(id)
            ] ?? "Provisional",
        });
      const org = orgs.get(id);
      if (original !== id && !org.members.includes(original))
        org.members.push(original);
      if (
        original === id &&
        !org.aliases.some((n) => n === org.name) &&
        org.name !== e.name
      )
        org.aliases.push(org.name);
      if (original === id) {
        org.name = e.name;
        org.type = e.type;
      }
      if (!org.aliases.includes(e.name)) org.aliases.push(e.name);
      if (!org.projects.includes(p)) org.projects.push(p);
      if (!projects.has(p))
        projects.set(p, {
          id: p,
          name: e.project,
          country: e.country,
          topic: e.topic,
          stages: [],
          conflict: false,
        });
      const project = projects.get(p);
      if (!project.stages.includes(e.stage)) project.stages.push(e.stage);
      if (
        project.stages.length > 1 ||
        project.name !== e.project ||
        project.topic !== e.topic
      )
        project.conflict = true;
      node(id, org.name, "Institution");
      nodes.get(id).label = org.name;
      node(p, project.name, "Project");
      edge(id, e.role, p);
      edge(
        id,
        "Operates in",
        node("country:" + e.country, country[1], "Country"),
      );
      edge(p, "Reported by", src);
      edge(id, "Listed by", src);
      const mission = missions.find((m) => m.id === v.missions[index]);
      if (!mission) return;
      const mid = node("mission:" + mission.id, mission.objective, "Mission");
      edge(mid, "Researches topic of", p, "Topic only");
      for (const link of mission.alignment.links) {
        const accepted = mission.alignment.decision?.goal;
        if (accepted !== undefined && accepted !== link.goal) continue;
        const goal = framework.goals.find((g) => g.id === link.goal);
        if (goal)
          edge(
            mid,
            "Maps to",
            node(
              "goal:" + goal.id,
              "Goal " + goal.id + " · " + goal.title,
              "Goal",
            ),
            accepted ? "Operator selected" : "Proposed",
          );
      }
    });
  }
  const institutions = [...orgs.values()];
  for (const a of institutions) {
    a.aliases = a.aliases.filter((n) => n !== a.name);
    for (const b of institutions)
      if (
        a !== b &&
        a.country === b.country &&
        a.type === b.type &&
        [a.name, ...a.aliases].some((x) =>
          [b.name, ...b.aliases].some((y) => similar(x, y)),
        )
      )
        a.matches.push(b.id);
  }
  return {
    institutions,
    projects: [...projects.values()],
    nodes: [...nodes.values()],
    edges,
    versions,
  };
}
