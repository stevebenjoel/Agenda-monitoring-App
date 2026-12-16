import { createHash } from "node:crypto";
import { topics } from "./catalog.mjs";
import { countries, series } from "./connectors.mjs";
import { framework } from "./framework.mjs";
import { projectGraph } from "./graph.mjs";

// Offline reference chain. Only the directory is pre-authorized for discovery.
// All entries are fictional and use reserved example domains.
const ledger = "https://programmes.example/ledger";
const field = "https://updates.example/bulletin";
const directory = "https://directory.example/portfolio";
const rows = [
  [
    "NGA",
    "Riverlight Networks",
    "Enterprise",
    "Riverlink fibre pilot",
    "Implementation",
  ],
  [
    "KEN",
    "Sunridge Cooperative",
    "Cooperative",
    "Sunridge mini-grid",
    "Announced",
  ],
  [
    "GHA",
    "Harvest Loop Works",
    "Enterprise",
    "Harvest processing hub",
    "Funded",
  ],
  [
    "ZAF",
    "Cedar Health Trust",
    "Nonprofit",
    "Cedar outreach clinics",
    "Implementation",
  ],
  ["EGY", "Open Classroom Lab", "Nonprofit", "School network pilot", "Planned"],
  [
    "CMR",
    "Canopy Transit Agency",
    "Public agency",
    "Canopy road link",
    "Announced",
  ],
];
export const samples = [
  {
    url: directory,
    title: "Development portfolio directory",
    published: "2026-10-01",
    references: [ledger],
    entries: rows.map(([country, name, type, project, stage], i) => ({
      country,
      registry: "ORG-" + (i + 1),
      name,
      type,
      projectId: "PRJ-" + (i + 1),
      project,
      stage,
      topic: topics[i][0],
      role: "Implements",
    })),
  },
  {
    url: ledger,
    title: "Programme finance ledger",
    published: "2026-11-02",
    references: [field],
    entries: [
      {
        country: "NGA",
        registry: "ORG-7",
        name: "Riverlight Network",
        type: "Enterprise",
        projectId: "PRJ-1",
        project: rows[0][3],
        stage: "Implementation",
        topic: topics[0][0],
        role: "Finances",
      },
    ],
  },
  {
    url: field,
    title: "Field partner bulletin",
    published: "2026-11-18",
    references: [],
    entries: [
      {
        country: "NGA",
        registry: "ORG-1",
        name: "Riverlight Networks Ltd",
        type: "Enterprise",
        projectId: "PRJ-1",
        project: rows[0][3],
        stage: "Completed",
        topic: topics[0][0],
        role: "Implements",
      },
    ],
  },
];
const hash = (x) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
// Registry recommendations never authorize external retrieval.
function discoverReferences(list) {
  const leads = new Map();
  for (const m of list) {
    if (["Cancelled", "Failed"].includes(m.status) || m.successor) continue;
    const options = series.filter((x) => x.topic === m.topic);
    if (m.alignment.links.length)
      options.push({
        provider: "African Union",
        title: "Goal definitions",
        url: framework.goalsURL,
      });
    if (m.alignment.links.some((x) => x.moonshot))
      options.push({
        provider: "African Union",
        title: "Implementation plan",
        url: framework.planURL,
      });
    for (const { provider, title, url } of options) {
      const lead = leads.get(url) ?? {
        provider,
        title,
        url,
        missions: [],
        gaps: 0,
      };
      if (m.context?.url === url && m.context.state === "Validated") continue;
      lead.missions.push({ id: m.id, title: m.objective });
      if (["Insufficient", "Single origin", "Disputed"].includes(m.verdict))
        lead.gaps++;
      leads.set(url, lead);
    }
  }
  return [...leads.values()].sort(
    (a, b) => b.gaps - a.gaps || b.missions.length - a.missions.length,
  );
}
function ensure(ok) {
  if (!ok) throw Error("Invalid discovery input");
}
function label(s) {
  ensure(
    typeof s === "string" &&
      s.length <= 100 &&
      /^[\p{L}\p{N}][\p{L}\p{N} .,&'()-]+$/u.test(s),
  );
  return s.trim().replace(/ +/g, " ");
}
function locator(value) {
  ensure(typeof value === "string" && value.length <= 180);
  const u = new URL(value);
  ensure(
    u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.search &&
      /^[a-z0-9-]+\.example$/.test(u.hostname) &&
      /^\/[\w/-]*$/.test(u.pathname),
  );
  return u.origin + u.pathname.replace(/\/$/, "");
}
export function normalize(input) {
  const { url, title, published, references, entries } = input;
  ensure(
    typeof published === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(published) &&
      new Date(published).toISOString().startsWith(published) &&
      +published.slice(0, 4) >= 1900 &&
      +published.slice(0, 4) <= 2100,
  );
  ensure(
    Array.isArray(references) &&
      references.length <= 8 &&
      Array.isArray(entries) &&
      entries.length <= 20,
  );
  const records = entries.map(
    ({
      country,
      registry,
      name,
      type,
      projectId,
      project,
      stage,
      topic,
      role,
    }) => {
      ensure(
        countries.some((c) => c[0] === country) &&
          topics.some((t) => t[0] === topic),
      );
      ensure(
        ["Enterprise", "Nonprofit", "Public agency", "Cooperative"].includes(
          type,
        ) && ["Implements", "Finances", "Partners on"].includes(role),
      );
      ensure(
        [
          "Announced",
          "Planned",
          "Funded",
          "Implementation",
          "Completed",
          "Cancelled",
        ].includes(stage),
      );
      ensure(
        [registry, projectId].every(
          (x) => typeof x === "string" && /^[A-Z0-9-]{3,32}$/.test(x),
        ),
      );
      return {
        country,
        registry,
        name: label(name),
        type,
        projectId,
        project: label(project),
        stage,
        topic,
        role,
      };
    },
  );
  return {
    url: locator(url),
    title: label(title),
    published,
    references: [...new Set(references.map(locator))].sort(),
    entries: records,
  };
}
export function discoveryService(db, clock, tx, missions, create, feed) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS discovery(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)`,
  );
  const read = () =>
    JSON.parse(
      db.prepare("SELECT body FROM discovery WHERE id=1").get()?.body ?? "null",
    ) ?? {
      paused: false,
      next: 0,
      scans: 0,
      sources: [],
      versions: [],
      reviews: [],
      imports: [],
      failures: 0,
    };
  const write = (s) =>
    db
      .prepare("INSERT OR REPLACE INTO discovery VALUES(1,?)")
      .run(JSON.stringify(s));
  function add(s, url, via) {
    let source = s.sources.find((x) => x.url === url);
    if (!source) {
      ensure(s.sources.length < 100);
      source = {
        url,
        via,
        status: url === directory ? "Allowed" : "Pending",
        found: clock(),
      };
      s.sources.push(source);
    }
    return source;
  }
  function collect(s) {
    const now = clock();
    const incoming = feed().map(normalize);
    ensure(!incoming.some((x) => samples.some((y) => y.url === x.url)));
    const available = [...samples, ...incoming, ...s.imports].map(normalize);
    ensure(new Set(available.map((d) => d.url)).size === available.length);
    add(s, directory, "Local feed");
    for (const doc of [...incoming, ...s.imports])
      add(s, doc.url, "Local feed");
    for (const source of s.sources) {
      if (source.status !== "Allowed") continue;
      const doc = available.findLast((d) => d.url === source.url);
      if (!doc) {
        source.error = "Missing from feed";
        continue;
      }
      const digest = hash(doc);
      source.checked = now;
      source.error = null;
      if (source.current === digest) continue;
      const previous = s.versions.find((x) => x.hash === source.current);
      if (previous && doc.published <= previous.published) {
        source.error = "Older or undated revision held";
        continue;
      }
      if (s.versions.some((v) => v.hash === digest)) {
        source.error = "Replayed edition held";
        continue;
      }
      const version = { ...doc, hash: digest, retrieved: now, missions: [] };
      for (const ref of doc.references) add(s, ref, doc.url);
      const linked = new Map();
      for (const entry of doc.entries) {
        const region = countries.find((c) => c[0] === entry.country)[2];
        const year = Number(doc.published.slice(0, 4));
        const key = [entry.topic, region, year].join("|");
        if (!linked.has(key)) {
          const seed =
            doc.url === directory &&
            missions().find(
              (m) =>
                m.trigger === "catalog:" + entry.topic &&
                m.region === region &&
                m.year === year,
            );
          const m =
            seed ||
            create(
              { objective: entry.topic, region, year, cap: 20, depth: "Rapid" },
              "discovery:" + digest + ":" + key,
            );
          linked.set(key, m.id);
        }
        version.missions.push(linked.get(key));
      }
      s.versions.push(version);
      source.current = digest;
    }
    s.last = now;
    s.next = now + 3600000;
    s.scans++;
    s.failures = 0;
    s.error = null;
  }
  function scan() {
    return tx(() => {
      const s = read();
      if (s.paused || s.next > clock()) return;
      db.exec("SAVEPOINT discovery_batch");
      try {
        collect(s);
        write(s);
        db.exec("RELEASE discovery_batch");
      } catch {
        db.exec("ROLLBACK TO discovery_batch; RELEASE discovery_batch");
        const prev = read();
        prev.error = "Feed validation failed. Check the local file and retry.";
        prev.failures++;
        prev.next =
          clock() +
          Math.min(3600000, 60000 * 2 ** Math.min(6, prev.failures - 1));
        write(prev);
      }
    });
  }
  function command({ op, id, reason, other, document }) {
    return tx(() => {
      const s = read(),
        at = clock();
      if (op === "pause") s.paused = true;
      else if (op === "resume") {
        s.paused = false;
        s.next = 0;
      } else if (op === "scan") {
        ensure(!s.paused);
        s.next = 0;
      } else if (op === "import") {
        const d = normalize(document);
        ensure(
          !samples.some((x) => x.url === d.url) &&
            !feed()
              .map(normalize)
              .some((x) => x.url === d.url) &&
            s.imports.length < 100,
        );
        const src = add(s, d.url, "Operator submission");
        const old = s.imports.find((x) => x.url === d.url);
        ensure(!old || old.published < d.published);
        s.imports = s.imports.filter((x) => x.url !== src.url);
        s.imports.push(d);
        s.next = 0;
      } else {
        ensure(
          typeof reason === "string" &&
            reason.trim().length >= 5 &&
            reason.length <= 300,
        );
        if (["allow", "block"].includes(op)) {
          const src = s.sources.find((x) => x.url === id);
          ensure(
            src && src.status !== (op === "allow" ? "Allowed" : "Blocked"),
          );
          src.status = op === "allow" ? "Allowed" : "Blocked";
          s.next = 0;
        } else {
          const { institutions } = projectGraph(s, missions());
          const entity = institutions.find((i) => i.id === id);
          ensure(entity);
          if (op === "merge") {
            ensure(
              entity.matches.includes(other) &&
                !entity.members.length &&
                !institutions.find((i) => i.id === other)?.members.length,
            );
          } else if (op === "undo") ensure(entity.members.includes(other));
          else ensure(["review", "reject", "reopen"].includes(op));
        }
        s.reviews.push({
          op,
          id,
          other: op === "merge" || op === "undo" ? other : undefined,
          reason: reason.trim(),
          at,
        });
      }
      write(s);
    });
  }
  function view() {
    const s = read();
    const { imports, versions, ...publicState } = s;
    const list = missions();
    return {
      ...publicState,
      leads: discoverReferences(list),
      ...projectGraph(s, list),
    };
  }
  return {
    scan,
    view,
    command(input) {
      command(input);
      scan();
    },
  };
}
