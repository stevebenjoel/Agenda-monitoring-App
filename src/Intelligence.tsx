import { useState } from "react";
import {
  Building2,
  Network,
  Radio,
  RotateCw,
  ChevronRight,
  FileText,
  Landmark,
  MapPin,
  Layers,
  Target,
  Search,
} from "lucide-react";
import "./intelligence.css";

type Vertex = { id: string; kind: string; label: string };
type Edge = {
  from: string;
  to: string;
  relation: string;
  date: string;
  state: string;
  hash: string;
  row: number;
};
type Source = {
  url: string;
  status: string;
  via: string;
  current?: string;
  checked?: number;
  error?: string;
};
type Org = {
  id: string;
  name: string;
  country: string;
  type: string;
  status: string;
  aliases: string[];
  members: string[];
  projects: string[];
  matches: string[];
};
type Doc = {
  url: string;
  hash: string;
  title: string;
  published: string;
  retrieved: number;
  entries: {
    name: string;
    project: string;
    role: string;
    stage: string;
    country: string;
    registry: string;
    projectId: string;
    topic: string;
    type: string;
  }[];
};
export type Intelligence = {
  leads: {
    url: string;
    title: string;
    provider: string;
    gaps: number;
    missions: { id: string; title: string }[];
  }[];
  nodes: Vertex[];
  edges: Edge[];
  institutions: Org[];
  sources: Source[];
  versions: Doc[];
  projects: {
    id: string;
    name: string;
    country: string;
    topic: string;
    stages: string[];
    conflict: boolean;
  }[];
  reviews: {
    id: string;
    op: string;
    at: number;
    other?: string;
    reason: string;
  }[];
  paused: boolean;
  next: number;
  last?: number;
  scans: number;
  error?: string;
  failures: number;
};
type Props = {
  data: Intelligence;
  page: number;
  open: (id: string) => void;
  send: (input: unknown) => Promise<void>;
};
const time = (t?: number) =>
  t ? new Date(t).toLocaleString("en-GB") : "Pending";
const symbols: Record<string, typeof Network> = {
  Institution: Building2,
  Project: Layers,
  Mission: Search,
  Source: FileText,
  Country: MapPin,
  Goal: Target,
};
const neighbor = (e: Edge, id: string) => (e.from === id ? e.to : e.from);
function path(data: Intelligence, from: string, to: string) {
  const queue = [from],
    paths = new Map<string, Edge[]>([[from, []]]);
  for (const id of queue) {
    if (id === to) return paths.get(id)!;
    for (const e of data.edges) {
      if (e.from !== id && e.to !== id) continue;
      const next = neighbor(e, id);
      if (!paths.has(next)) {
        paths.set(next, [...paths.get(id)!, e]);
        queue.push(next);
      }
    }
  }
  return [];
}
function Citation({ doc, row }: { doc: Doc; row?: number }) {
  return (
    <details className="citation">
      <summary>
        {doc.title} · {doc.published}
        {row ? " · Row " + row : ""}
      </summary>
      {doc.entries.map((e, i) =>
        row && row !== i + 1 ? null : (
          <p key={i}>
            {e.name} ({e.country} · {e.registry}) · {e.role} · {e.project} (
            {e.projectId}) · {e.stage}
            <small>
              {e.type} · {e.topic}
            </small>
          </p>
        ),
      )}
      <small>
        {doc.url} · Retrieved {time(doc.retrieved)}
        <br />
        SHA-256 {doc.hash}
      </small>
    </details>
  );
}
function History({ data, id }: { data: Intelligence; id: string }) {
  const rows = data.reviews
    .filter((x) => x.id === id || x.other === id)
    .reverse();
  return rows.length ? (
    <details>
      <summary>Decision history ({rows.length})</summary>
      {rows.map((r, i) => (
        <p key={i}>
          {r.op} · {r.reason}
          <small>
            {time(r.at)} {r.other}
          </small>
        </p>
      ))}
    </details>
  ) : null;
}
export function IntelligenceView({ data: d, page, open, send }: Props) {
  const [selected, select] = useState(""),
    [search, query] = useState(""),
    [filter, setFilter] = useState(""),
    [graph, explore] = useState(false),
    [destination, route] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [offset, move] = useState(0);
  const label = (id: string) => d.nodes.find((n) => n.id === id)?.label ?? id;
  const matches = (s: string) =>
    s.toLowerCase().includes(search.toLowerCase().trim());
  const mode = graph || page === 10;
  const nodes = d.nodes.filter(
    (n) => matches(n.label + " " + n.id) && (!filter || n.kind === filter),
  );
  const orgs = d.institutions.filter(
    (o) =>
      matches(
        [
          o.name,
          o.country,
          o.id,
          o.type,
          ...o.aliases,
          ...o.projects.map(label),
        ].join(" "),
      ) &&
      (!filter || o.status === filter),
  );
  const sources = d.sources.filter(
    (s) => matches(s.url + " " + s.via) && (!filter || s.status === filter),
  );
  const source = sources.find((s) => s.url === selected) ?? sources[0];
  const org = orgs.find((o) => o.id === selected) ?? orgs[0];
  const focus = nodes.find((n) => n.id === selected) ?? nodes[0];
  const incident = d.edges.filter(
    (e) => e.from === focus?.id || e.to === focus?.id,
  );
  const neighbors = [...new Set(incident.map((e) => neighbor(e, focus?.id)))];
  const around = neighbors.slice(offset, offset + 6);
  const edges =
    destination && focus ? path(d, focus.id, destination) : incident;
  const project = d.projects.find((p) => p.id === focus?.id);
  const kinds = mode
    ? [...new Set(d.nodes.map((n) => n.kind))]
    : page === 8
      ? ["Pending", "Allowed", "Blocked"]
      : ["Provisional", "Identity reviewed", "Rejected"];
  function pick(id: string) {
    select(id);
    route("");
    move(0);
    warn("");
  }
  function jump(id: string) {
    pick(id);
    query("");
    setFilter("");
    explore(true);
    requestAnimationFrame(() =>
      document.querySelector(".inspector")?.scrollIntoView({ block: "start" }),
    );
  }
  async function act(input: unknown) {
    wait(true);
    warn("");
    try {
      await send(input);
    } catch {
      warn(
        "Action unsuccessful. Check your input and the current review status.",
      );
    } finally {
      wait(false);
    }
  }
  function decision(id: string, options: [string, string, string?][]) {
    return (
      <form
        key={id}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            button = (e.nativeEvent as SubmitEvent)
              .submitter as HTMLButtonElement;
          const reason = new FormData(form).get("reason");
          if (button)
            void act({
              op: button.value,
              id,
              reason,
              other: button.dataset.other,
            }).then(() => form.reset());
        }}
      >
        <label>
          Decision reason
          <textarea
            name="reason"
            required
            minLength={5}
            maxLength={300}
            placeholder="Explain the evidence for this decision"
          />
        </label>
        <div className="decisions">
          {options.map(([op, title, other]) => (
            <button
              className={
                op === "allow" || op === "review" ? "primary" : "quiet"
              }
              key={op + other}
              value={op}
              data-other={other}
              disabled={busy}
            >
              {title}
            </button>
          ))}
        </div>
      </form>
    );
  }
  const stats: [typeof Network, number, string][] = mode
    ? [
        [Network, d.nodes.length, "Nodes"],
        [Layers, d.edges.length, "Relationships"],
        [FileText, d.versions.length, "Editions"],
      ]
    : page === 8
      ? [
          [Radio, d.sources.length, "Sources"],
          [
            Search,
            d.sources.filter((s) => s.status === "Pending").length,
            "Pending",
          ],
          [RotateCw, d.scans, "Scans"],
        ]
      : [
          [Landmark, d.institutions.length, "Institutions"],
          [Layers, d.projects.length, "Projects"],
          [
            MapPin,
            new Set(d.institutions.map((o) => o.country)).size,
            "Countries",
          ],
        ];
  const items = mode
    ? nodes.map((n) => [n.id, n.label, n.kind])
    : page === 8
      ? sources.map((s) => [s.url, s.url.replace("https://", ""), s.status])
      : orgs.map((o) => [o.id, o.name, o.country + " · " + o.status]);
  const chosen = mode ? focus?.id : page === 8 ? source?.url : org?.id;
  return (
    <div className="intel">
      {graph && page !== 10 && (
        <button
          className="link"
          onClick={() => {
            explore(false);
            pick("");
            query("");
            setFilter("");
          }}
        >
          ← Back to institutions
        </button>
      )}
      <div className="stats">
        {stats.map(([Icon, n, title]) => (
          <div className="metric" key={title}>
            <span className="tile">
              <Icon />
            </span>
            <span>
              {title}
              <b>{n}</b>
            </span>
          </div>
        ))}
      </div>
      {page === 8 && (
        <section className="panel schedule">
          <div>
            <strong>
              {d.paused ? "Scanning paused" : "Hourly discovery · Local feed"}
            </strong>
            <small>
              Last scan {time(d.last)} · Next{" "}
              {d.paused ? "Paused" : time(d.next)}
            </small>
            {d.error && (
              <p role="alert">
                {d.error} Failures · {d.failures}
              </p>
            )}
          </div>
          <div className="actions">
            <button
              disabled={busy}
              onClick={() => act({ op: d.paused ? "resume" : "pause" })}
            >
              {d.paused ? "Resume" : "Pause"}
            </button>
            <button
              disabled={busy || d.paused}
              onClick={() => act({ op: "scan" })}
            >
              <RotateCw size={15} />
              Scan now
            </button>
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="intelgrid">
        <section className="panel picker">
          <h2>
            {mode
              ? "Explore nodes"
              : page === 8
                ? "Source queue"
                : "Institution directory"}
          </h2>
          <div className="tools">
            <input
              type="search"
              aria-label="Search directory"
              value={search}
              placeholder="Search…"
              onChange={(e) => {
                query(e.target.value);
                pick("");
              }}
            />
            <select
              aria-label="Filter directory"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                pick("");
              }}
            >
              <option value="">All</option>
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          <div className="choices">
            {items.map(([id, name, detail]) => (
              <button
                className="row"
                key={id}
                aria-pressed={chosen === id}
                onClick={() => pick(id)}
              >
                <span className="name">
                  <strong>{name}</strong>
                  <small>{detail}</small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </div>
          {!items.length && <p>No matches.</p>}
          {page === 8 && (
            <details>
              <summary>Stage local JSON</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  try {
                    const document = JSON.parse(
                      String(new FormData(e.currentTarget).get("document")),
                    );
                    void act({ op: "import", document });
                  } catch {
                    warn("Invalid JSON");
                  }
                }}
              >
                <label>
                  Fictional .example sources only
                  <textarea
                    name="document"
                    required
                    maxLength={3400}
                    placeholder="Paste one bulletin object"
                  />
                </label>
                <button className="primary" disabled={busy}>
                  Stage bulletin
                </button>
              </form>
            </details>
          )}
        </section>
        <section className="panel inspector">
          {mode
            ? focus && (
                <>
                  <small>
                    {focus.kind} · {focus.id}
                  </small>
                  <h2>{focus.label}</h2>
                  {focus.kind === "Mission" && (
                    <button
                      className="link"
                      onClick={() => open(focus.id.slice(8))}
                    >
                      Inspect research mission ↗
                    </button>
                  )}
                  {project && (
                    <p>
                      {project.country} · {project.topic} ·{" "}
                      {project.conflict ? "Conflicting reports · " : ""}
                      {project.stages.join(" / ")}
                    </p>
                  )}
                  <div className="orbit">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                    >
                      {around.map((id, i) => {
                        const a = (2 * Math.PI * i) / around.length;
                        return (
                          <line
                            key={id}
                            x1={50}
                            y1={50}
                            x2={50 + 34 * Math.sin(a)}
                            y2={50 - 37 * Math.cos(a)}
                          />
                        );
                      })}
                    </svg>
                    <div className="hub">
                      <Network />
                      <strong>{focus.label}</strong>
                    </div>
                    {around.map((id, i) => {
                      const a = (2 * Math.PI * i) / around.length,
                        kind = d.nodes.find((n) => n.id === id)!.kind,
                        Icon = symbols[kind];
                      return (
                        <button
                          key={id}
                          title={label(id)}
                          style={{
                            left: 50 + 34 * Math.sin(a) + "%",
                            top: 50 - 37 * Math.cos(a) + "%",
                          }}
                          onClick={() => jump(id)}
                        >
                          <Icon size={17} />
                          <span>{label(id)}</span>
                        </button>
                      );
                    })}
                  </div>
                  {neighbors.length > 6 && (
                    <button
                      className="link"
                      onClick={() =>
                        move(offset + 6 >= neighbors.length ? 0 : offset + 6)
                      }
                    >
                      Next connections
                    </button>
                  )}
                  <label>
                    Trace a path
                    <select
                      value={destination}
                      onChange={(e) => route(e.target.value)}
                    >
                      <option value="">Direct connections</option>
                      {d.nodes
                        .filter((n) => n.id !== focus.id)
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.kind} · {n.label}
                          </option>
                        ))}
                    </select>
                  </label>
                  {destination && (
                    <small>
                      Shortest path in either direction. Arrows show reported
                      direction. Paths do not establish impact.
                    </small>
                  )}
                  {!edges.length && <p>No connection found.</p>}
                  {edges.map((e, i) => (
                    <div
                      key={e.hash + e.row + e.relation + i}
                      className="relation"
                    >
                      <button className="link" onClick={() => jump(e.from)}>
                        {label(e.from)}
                      </button>
                      <small>
                        → {e.relation} · {e.state}
                      </small>
                      <button className="link" onClick={() => jump(e.to)}>
                        {label(e.to)}
                      </button>
                      <Citation
                        doc={d.versions.find((v) => v.hash === e.hash)!}
                        row={e.row}
                      />
                    </div>
                  ))}
                </>
              )
            : page === 8
              ? source && (
                  <>
                    <small>Local source · {source.status}</small>
                    <h2>{source.url.replace("https://", "")}</h2>
                    <p>Discovered through {source.via}</p>
                    <small>Last check · {time(source.checked)}</small>
                    <p>
                      Allowing this fictional source processes its local records
                      and referenced leads. No web requests are made.
                    </p>
                    {source.error && <p role="alert">{source.error}</p>}
                    {decision(
                      source.url,
                      source.status === "Allowed"
                        ? [["block", "Block source"]]
                        : source.status === "Blocked"
                          ? [["allow", "Allow local source"]]
                          : [
                              ["allow", "Allow local source"],
                              ["block", "Block source"],
                            ],
                    )}
                    <History data={d} id={source.url} />
                    {d.versions
                      .filter((v) => v.url === source.url)
                      .reverse()
                      .map((v) => (
                        <Citation key={v.hash} doc={v} />
                      ))}
                  </>
                )
              : org && (
                  <>
                    <small>
                      {org.status} · {org.country}
                    </small>
                    <h2>{org.name}</h2>
                    <p>
                      {org.type} · {org.id.split(":").at(-1)}
                    </p>
                    {org.aliases.length > 0 && (
                      <p>Aliases · {org.aliases.join(", ")}</p>
                    )}
                    <button className="link" onClick={() => jump(org.id)}>
                      <Network size={16} />
                      Explore connections
                    </button>
                    <h3>Reported projects</h3>
                    {org.projects.map((id) => {
                      const p = d.projects.find((x) => x.id === id)!;
                      return (
                        <div key={id}>
                          <button className="link" onClick={() => jump(id)}>
                            {p.name} ↗
                          </button>
                          <small>
                            {p.topic} ·{" "}
                            {p.conflict ? "Conflicting reports · " : ""}
                            {p.stages.join(" / ")}
                          </small>
                          {d.edges
                            .filter((e) => e.from === org.id && e.to === id)
                            .map((e) => (
                              <Citation
                                key={e.hash + e.row}
                                doc={d.versions.find((v) => v.hash === e.hash)!}
                                row={e.row}
                              />
                            ))}
                        </div>
                      );
                    })}
                    <h3>Identity review</h3>
                    <small>
                      Identity decisions do not verify project results.
                    </small>
                    {org.matches.map((id) => (
                      <p key={id}>
                        Possible duplicate · {label(id)} ({id})
                      </p>
                    ))}
                    {decision(org.id, [
                      ...((org.status === "Provisional"
                        ? [
                            ["review", "Confirm identity"],
                            ["reject", "Reject"],
                          ]
                        : [["reopen", "Reopen review"]]) as [string, string][]),
                      ...org.matches
                        .filter(
                          (id) =>
                            !org.members.length &&
                            !d.institutions.find((o) => o.id === id)?.members
                              .length,
                        )
                        .map(
                          (id) =>
                            ["merge", "Merge " + label(id), id] as [
                              string,
                              string,
                              string,
                            ],
                        ),
                      ...org.members.map(
                        (id) =>
                          ["undo", "Separate " + id, id] as [
                            string,
                            string,
                            string,
                          ],
                      ),
                    ])}
                    <History data={d} id={org.id} />
                  </>
                )}
          {!chosen && <p>Choose a record to inspect its evidence.</p>}
        </section>
      </div>
      {page === 8 && (
        <section className="panel leads">
          <h2>Reference leads</h2>
          <p>
            Matched from the local framework and indicator registries. Ordered
            by missions with unresolved evidence. These references provide
            context only.
          </p>
          {d.leads.map((l) => (
            <details key={l.url}>
              <summary>
                {l.provider} · {l.title} · {l.gaps} unresolved of{" "}
                {l.missions.length} missions
              </summary>
              <p>{l.url}</p>
              {l.missions.map((m) => (
                <button className="link" key={m.id} onClick={() => open(m.id)}>
                  {m.title} ↗
                </button>
              ))}
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
