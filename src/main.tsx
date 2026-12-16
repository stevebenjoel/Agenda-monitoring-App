import { createRoot } from "react-dom/client";
import { IntelligenceView, type Intelligence } from "./Intelligence";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
const Atlas = lazy(() => import("./Atlas"));
const Studio = lazy(() => import("./Studio"));
const Impact = lazy(() => import("./Impact"));
const Awards = lazy(() => import("./Awards"));
const routes = ["#atlas", "#reports", "#ask", "#impact", "#awards"];
function routePage() {
  const index = routes.indexOf(location.hash);
  return index < 0 ? 0 : index + 11;
}
import {
  Activity,
  Scale,
  Trophy,
  Newspaper,
  MessagesSquare,
  Globe2,
  Radio,
  Building2,
  ArrowUpRight,
  BookOpenCheck,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Database,
  FileSearch,
  FlaskConical,
  GraduationCap,
  HeartPulse,
  Layers,
  LayoutDashboard,
  Menu,
  Network,
  Plus,
  RadioTower,
  Search,
  ShieldCheck,
  Sun,
  Tractor,
  Truck,
  X,
} from "lucide-react";
import { Globe } from "./Globe";
import {
  Alignment,
  FrameworkView,
  type Framework,
  type Mapping,
} from "./Framework";
import "./style.css";

type Source = {
  id: string;
  title: string;
  origin: string;
  approved: boolean;
  stage: string;
};
type Evidence = Source & {
  passage: string;
  hash: string;
  duplicate: boolean;
  locator: string;
  edition: string;
};
type Task = {
  id: string;
  role: string;
  q: number;
  deps: string[];
  state: string;
  attempts: number;
};
type Mission = {
  alignment: Mapping;
  brief?: {
    refs: string[];
    priority: number;
    questions: string[];
    question?: string;
  };
  analysis?: { state: string };
  context?: {
    state: string;
    provider: string;
    title: string;
    request: string;
    country: string;
    value?: number | null;
    unit: string;
    hash?: string;
    locator?: string;
    fetched?: number;
  };
  id: string;
  objective: string;
  region: string;
  year: number;
  depth: string;
  status: string;
  topic: string;
  created: number;
  cap: number;
  used: number;
  records: Evidence[];
  tasks: Task[];
  questions: string[];
  history: unknown[];
  inference?: { model: string; state: string };
  events: { text: string; at: number }[];
  verdict?: string;
  limit?: string;
  recheck?: number;
  reason?: string;
  findings?: { claim: string; source: string; locator: string }[];
};
type State = {
  intelligence: Intelligence;
  missions: Mission[];
  sources: Source[];
  framework: Framework;
  countries: string[][];
  model: boolean;
  remaining: number;
  providers: string[];
  series: {
    title: string;
    provider: string;
    code: string;
    url: string;
    unit: string;
  }[];
};
const pages = [
  "Overview",
  "Missions",
  "Evidence library",
  "Review queue",
  "Source registry",
  "Activity log",
  "Usage & limits",
  "Agenda framework",
  "Source discovery",
  "Institutions",
  "Knowledge graph",
  "Africa atlas",
  "Intelligence reports",
  "Ask Agenda 2063 AI",
  "Impact & participation",
  "Annual awards",
];
const icons = [
  LayoutDashboard,
  Layers,
  BookOpenCheck,
  ClipboardCheck,
  Database,
  Activity,
  CircleDollarSign,
  GraduationCap,
  Radio,
  Building2,
  Network,
  Globe2,
  Newspaper,
  MessagesSquare,
  Scale,
  Trophy,
];
const subjects = [RadioTower, Sun, Tractor, HeartPulse, GraduationCap, Truck];
const names = [
  "Rural broadband rollout",
  "Solar energy access",
  "Agricultural processing",
  "Primary healthcare access",
  "School connectivity",
  "Regional trade corridors",
];
const review = ["Review required", "Partial", "Inconclusive"];
const active = ["Running", "Queued"];
const date = (n: number) =>
  new Date(n).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
async function api(path: string, body?: unknown) {
  const response = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (
    !response.ok ||
    !response.headers.get("content-type")?.includes("application/json")
  )
    throw Error("Service unavailable");
  return response.json();
}
function Badge({ status }: { status: string }) {
  return (
    <span className={"badge " + (status.split(" ")[0] ?? "")}>
      <i />
      {status}
    </span>
  );
}
function Modal({
  close,
  title,
  children,
}: {
  close: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="bar">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Plan({ m }: { m: Mission }) {
  return (
    <>
      <h3>Research plan · revision {(m.history?.length ?? 0) + 1}</h3>
      {m.tasks.map((t, i) => (
        <div className="task" key={t.id}>
          <b>{i + 1}</b>
          <div>
            <strong>
              {t.role} · {t.id}
            </strong>
            <p>{m.questions[t.q]}</p>
            <small>
              {t.deps.length
                ? "After " + t.deps.join(", ")
                : "Independent branch"}{" "}
              · {t.state}
              {t.attempts ? " · " + t.attempts + " attempts" : ""}
            </small>
          </div>
        </div>
      ))}
    </>
  );
}
function EvidenceRow({ r }: { r: Evidence }) {
  return (
    <details>
      <summary>
        {r.title} · {r.stage}
        {r.duplicate ? " · Repeat origin" : ""}
      </summary>
      <p>{r.passage}</p>
      <small>
        {r.edition} · {r.locator} · Origin {r.origin}
        <br />
        SHA-256 {r.hash}
      </small>
    </details>
  );
}
function App() {
  const [data, set] = useState<State>(),
    [error, fail] = useState(false),
    [page, go] = useState(routePage),
    [menu, toggle] = useState(false);
  const [selected, select] = useState(""),
    [search, query] = useState(""),
    [filter, choose] = useState(""),
    [draft, preview] = useState<Mission>(),
    [busy, wait] = useState(false),
    [warning, warn] = useState("");
  const [form, edit] = useState({
    objective: "",
    country: "",
    region: "West Africa",
    year: 2026,
    depth: "Rapid",
    cap: 20,
  });
  async function refresh() {
    try {
      set(await api("state"));
      fail(false);
    } catch {
      fail(true);
    }
  }
  useEffect(() => {
    refresh();
    const route = () => go(routePage());
    window.addEventListener("hashchange", route);
    const timer = setInterval(refresh, 3000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", route);
    };
  }, []);
  const missions = data?.missions ?? [],
    current = missions.find((m) => m.id === selected);
  const pending = missions.filter((m) => review.includes(m.status));
  const events = missions
    .flatMap((m) => [...m.events].reverse().map((e) => ({ ...e, m })))
    .sort((a, b) => b.at - a.at);
  const records = missions.flatMap((m) => m.records.map((r) => ({ m, r })));
  function navigate(n: number) {
    if (n >= 11 || routes.includes(location.hash))
      history.replaceState(
        null,
        "",
        location.pathname + location.search + (routes[n - 11] ?? ""),
      );
    go(n);
    toggle(false);
    query("");
    choose("");
    window.scrollTo(0, 0);
  }
  function open(id: string) {
    select(id);
    warn("");
    preview(undefined);
  }
  async function perform(path: string, body: unknown) {
    wait(true);
    warn("");
    try {
      const result = await api(path, body);
      if (path === "plan") preview(result);
      else {
        await refresh();
        if (path === "create") {
          open(result.id);
          edit({ ...form, objective: "" });
        }
      }
    } catch {
      warn(
        "Unable to complete this action. Check the fields and current mission status.",
      );
    } finally {
      wait(false);
    }
  }
  const filtered = (page === 3 ? pending : missions).filter(
    (m) =>
      (!filter || filter === m.status) &&
      (m.objective + " " + m.region)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const newButton = (
    <button
      className="primary"
      disabled={!data || error}
      onClick={() => open("new")}
    >
      <Plus size={18} />
      New mission
    </button>
  );
  const feed = (
    <section className="panel feed">
      <div className="bar">
        <h2>Recent activity</h2>
        <Activity size={18} />
      </div>
      {events
        .slice(0, page === 0 ? 5 : events.length)
        .map(({ text, at, m }, i) => (
          <button className="event" key={i} onClick={() => open(m.id)}>
            <span className="dot">
              {text.startsWith("Report") ? <Check /> : <FileSearch />}
            </span>
            <span>
              <strong>{text}</strong>
              <small>{m.objective}</small>
              <small>{date(at)}</small>
            </span>
          </button>
        ))}
      {page === 0 && (
        <button className="link" onClick={() => navigate(5)}>
          View activity log <ArrowUpRight />
        </button>
      )}
    </section>
  );
  return (
    <div className={menu ? "show" : ""}>
      {menu && (
        <button
          className="scrim"
          aria-label="Close menu"
          onClick={() => toggle(false)}
        />
      )}
      <aside>
        <div className="brand">
          <div className="mark">
            <Network />
          </div>
          <div>
            Agenda 2063<small>MONITOR</small>
          </div>
        </div>
        <nav>
          {[0, 11, 12, 13, 14, 15, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => {
            const p = pages[i];
            const Icon = icons[i];
            return (
              <div key={p}>
                {[0, 4, 8].includes(i) && (
                  <label>
                    {i === 8 ? "Intelligence" : i ? "Operations" : "Research"}
                  </label>
                )}
                <button
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => navigate(i)}
                >
                  <Icon />
                  {p}
                  {i === 3 && !!pending.length && <b>{pending.length}</b>}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="profile">
          <span>LO</span>
          <div>
            Local operator<small>Research workspace</small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label="Open menu"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <span>Workspace</span>
          <ChevronRight size={15} />
          <strong>{pages[page]}</strong>
          <em>
            <FlaskConical size={15} />
            Local sandbox
          </em>
        </header>
        <article>
          {page === 0 ? (
            <div className="hero">
              <Globe />
              <div>
                <label>Agenda 2063 Monitor</label>
                <h1>Research Director</h1>
                <p>
                  Plan investigations, inspect evidence and review findings.
                </p>
                {newButton}
              </div>
            </div>
          ) : (
            <div className="bar">
              <h1>{pages[page]}</h1>
              {newButton}
            </div>
          )}
          {page === 11 ? (
            <Suspense fallback={<p>Loading atlas…</p>}>
              <Atlas data={error ? undefined : data?.intelligence} />
            </Suspense>
          ) : error ? (
            <section className="panel">
              <h2>Research service unavailable</h2>
              <p>
                This console requires the local worker. Live integrations are
                disabled.
              </p>
              <button onClick={refresh}>Retry</button>
            </section>
          ) : !data ? (
            <p>Opening workspace…</p>
          ) : (
            <>
              {page === 15 ? (
                <Suspense fallback={<p>Opening awards…</p>}>
                  <Awards impact={() => navigate(14)} />
                </Suspense>
              ) : page === 14 ? (
                <Suspense fallback={<p>Opening impact desk…</p>}>
                  <Impact
                    graph={data.intelligence}
                    model={data.model}
                    remaining={data.remaining}
                    identity={() => navigate(9)}
                    refresh={refresh}
                  />
                </Suspense>
              ) : page >= 12 ? (
                <Suspense fallback={<p>Loading research tools…</p>}>
                  <Studio
                    api={api}
                    page={page}
                    model={data.model}
                    remaining={data.remaining}
                    refresh={refresh}
                  />
                </Suspense>
              ) : (
                <p className="notice">
                  <ShieldCheck size={16} />
                  Synthetic project evidence ·{" "}
                  {data.model ? "Local model enabled" : "Offline classifier"} ·
                  Paid AI disabled
                </p>
              )}
              {page === 0 && (
                <div className="stats">
                  {[
                    "Missions",
                    "Evidence records",
                    "Awaiting review",
                    "AI spend",
                  ].map((s, i) => {
                    const Icon = [
                      Layers,
                      BookOpenCheck,
                      ClipboardCheck,
                      ChartNoAxesColumn,
                    ][i];
                    return (
                      <button key={s} onClick={() => navigate([1, 2, 3, 6][i])}>
                        <span className={"tile c" + i}>
                          <Icon />
                        </span>
                        <span>
                          {s}
                          <b>
                            {
                              [
                                missions.length,
                                records.length,
                                pending.length,
                                "$0.00",
                              ][i]
                            }
                          </b>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className={page === 0 ? "grid" : ""}>
                {[0, 1, 3].includes(page) && (
                  <section className="panel list">
                    <div className="bar">
                      <h2>
                        {page === 0
                          ? "Research missions"
                          : page === 1
                            ? "All missions"
                            : "Findings to review"}
                      </h2>
                      {!page && (
                        <button className="link" onClick={() => navigate(1)}>
                          View all <ArrowUpRight />
                        </button>
                      )}
                    </div>
                    <div className="tools">
                      <div>
                        <Search size={16} />
                        <input
                          aria-label="Search missions"
                          placeholder="Search missions…"
                          value={search}
                          onChange={(e) => query(e.target.value)}
                        />
                      </div>
                      <select
                        aria-label="Filter by status"
                        value={filter}
                        onChange={(e) => choose(e.target.value)}
                      >
                        <option value="">All statuses</option>
                        {[
                          ...new Set(
                            (page === 3 ? pending : missions).map(
                              (m) => m.status,
                            ),
                          ),
                        ].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    {filtered.slice(0, page === 0 ? 6 : undefined).map((m) => {
                      const idx = names.indexOf(m.topic),
                        Icon = subjects[idx] ?? FileSearch;
                      return (
                        <button
                          className="row"
                          key={m.id}
                          onClick={() => open(m.id)}
                        >
                          <span className={"tile c" + idx}>
                            <Icon />
                          </span>
                          <span className="name">
                            <strong>{m.objective}</strong>
                            <small>
                              {m.region} · {m.year} · {m.records.length} records
                            </small>
                          </span>
                          <Badge status={m.status} />
                          <ChevronRight size={16} />
                        </button>
                      );
                    })}
                    {!filtered.length && <p>No matching missions.</p>}
                  </section>
                )}
                {[0, 5].includes(page) && feed}
                {page >= 8 && page <= 10 && (
                  <IntelligenceView
                    key={page}
                    data={data.intelligence}
                    page={page}
                    open={open}
                    send={async (body) => {
                      await api("intelligence", body);
                      await refresh();
                    }}
                  />
                )}
                {page === 2 && (
                  <section className="panel">
                    {missions.map((m) => (
                      <div key={m.id}>
                        <button className="link" onClick={() => open(m.id)}>
                          {m.objective} · {m.region} · {m.year}
                          <ArrowUpRight />
                        </button>
                        {m.records.map((r) => (
                          <EvidenceRow key={r.id} r={r} />
                        ))}
                        {!m.records.length && <p>No matches yet.</p>}
                      </div>
                    ))}
                  </section>
                )}
                {page === 4 && (
                  <section className="panel">
                    <h2>National context</h2>
                    <p>
                      Contextual indicators only. These cannot verify a project
                      or measure progress against a continental target.
                    </p>
                    {data.series
                      .filter(
                        (s, i) =>
                          data.series.findIndex((x) => x.code === s.code) === i,
                      )
                      .map((s) => (
                        <div key={s.code} className="row">
                          <Database />
                          <span className="name">
                            <a href={s.url} target="_blank" rel="noreferrer">
                              {s.provider} · {s.title}
                            </a>
                            <small>
                              {s.code} · {s.unit}
                            </small>
                          </span>
                          {data.providers.includes(s.provider)
                            ? "Enabled"
                            : "Disabled"}
                        </div>
                      ))}
                    <br />
                    <h2>Local catalog</h2>
                    <p>
                      Fictional English-language tables · synthetic-v1 · No
                      external requests
                    </p>
                    {data.sources.map((s) => (
                      <div className="row" key={s.id}>
                        <Database />
                        <span className="name">
                          {s.title}
                          <small>
                            {s.origin || "No access"} · {s.stage}
                          </small>
                        </span>
                        {s.approved ? "Allowed" : "Blocked"}
                      </div>
                    ))}
                  </section>
                )}
                {page === 7 && <FrameworkView framework={data.framework} />}
                {page === 6 && (
                  <section className="panel">
                    <h2>Provider budget · $0.00</h2>
                    <p>
                      Local model {data.model ? "enabled" : "disabled"} ·{" "}
                      {data.remaining} of 10 daily calls remaining · Resets at
                      midnight UTC
                    </p>
                    <p>
                      Paid tools and external models are disabled. Local
                      retrieval attempts include retries. Each mission expires
                      after 24 hours.
                    </p>
                    {missions.map((m) => (
                      <button
                        className="row"
                        key={m.id}
                        onClick={() => open(m.id)}
                      >
                        <span className="name">{m.objective}</span>
                        {m.used} / {m.cap} retrievals
                        <ChevronRight />
                      </button>
                    ))}
                  </section>
                )}
              </div>
            </>
          )}
        </article>
      </main>
      {selected === "new" && (
        <Modal title="New mission" close={() => open("")}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              perform(draft ? "create" : "plan", form);
            }}
            onChange={() => preview(undefined)}
          >
            <label>
              Research objective
              <textarea
                required
                minLength={4}
                maxLength={180}
                placeholder="Investigate rural broadband rollout"
                value={form.objective}
                onChange={(e) => edit({ ...form, objective: e.target.value })}
              />
            </label>
            <div className="pair">
              <label>
                Region
                <select
                  value={form.region}
                  onChange={(e) =>
                    edit({ ...form, region: e.target.value, country: "" })
                  }
                >
                  {["West", "East", "North", "Southern", "Central"].map((x) => (
                    <option key={x}>{x} Africa</option>
                  ))}
                </select>
              </label>
              <label>
                Year
                <input
                  type="number"
                  required
                  min={1900}
                  max={2100}
                  value={form.year}
                  onChange={(e) => edit({ ...form, year: +e.target.value })}
                />
              </label>
              <label>
                Limit profile
                <select
                  value={form.depth}
                  onChange={(e) =>
                    edit({
                      ...form,
                      depth: e.target.value,
                      cap: [20, 80, 200][e.target.selectedIndex],
                    })
                  }
                >
                  <option>Rapid</option>
                  <option>Comprehensive</option>
                  <option>Institutional</option>
                </select>
              </label>
              <label>
                Retrieval cap
                <input
                  type="number"
                  required
                  min={1}
                  max={
                    form.depth === "Rapid"
                      ? 20
                      : form.depth === "Comprehensive"
                        ? 80
                        : 200
                  }
                  value={form.cap}
                  onChange={(e) => edit({ ...form, cap: +e.target.value })}
                />
              </label>
            </div>
            <label>
              National context (optional)
              <select
                value={form.country}
                onChange={(e) => edit({ ...form, country: e.target.value })}
              >
                <option value="">No country selected</option>
                {data?.countries
                  .filter((c) => c[2] === form.region)
                  .map((c) => (
                    <option value={c[0]} key={c[0]}>
                      {c[1]}
                    </option>
                  ))}
              </select>
            </label>
            <p>
              Local exercise with synthetic 2026 records. Use fictional,
              non-sensitive objectives only.
            </p>
            {draft && (
              <>
                <strong>
                  {draft.topic
                    ? "Catalog match · " + draft.topic
                    : "No catalog match. Expect an inconclusive report."}
                </strong>
                {data && (
                  <Alignment
                    mapping={draft.alignment}
                    framework={data.framework}
                  />
                )}
                {form.country && (
                  <p>
                    {draft.context
                      ? draft.context.title +
                        " · " +
                        (data?.providers.includes(draft.context.provider)
                          ? "One retrieval if budget permits"
                          : "Connector disabled")
                      : "No matching national series"}
                  </p>
                )}
                <Plan m={draft} />
              </>
            )}
            {warning && <p role="alert">{warning}</p>}
            <button className="primary" disabled={busy}>
              {draft ? "Launch mission" : "Preview plan"}
            </button>
          </form>
        </Modal>
      )}
      {current && (
        <Modal title={current.objective} close={() => open("")}>
          <Badge status={current.status} />
          <p>
            {current.region} · {current.year} · {current.used}/{current.cap}{" "}
            retrievals
          </p>
          {warning && <p role="alert">{warning}</p>}
          {[...active, "Paused"].includes(current.status) && (
            <div className="actions">
              {[current.status === "Paused" ? "resume" : "pause", "cancel"].map(
                (op) => (
                  <button
                    key={op}
                    disabled={busy}
                    onClick={() => perform("action", { id: selected, op })}
                  >
                    {op}
                  </button>
                ),
              )}
            </div>
          )}
          {current.verdict && <h3>{current.verdict} · Internal only</h3>}
          {current.findings?.map((f) => (
            <p key={f.source}>
              {f.claim} — {f.source}, {f.locator}
            </p>
          ))}
          <p>{current.limit}</p>
          {data && (
            <Alignment mapping={current.alignment} framework={data.framework} />
          )}
          {current.context && (
            <details>
              <summary>
                National context · {current.context.country} ·{" "}
                {current.context.state}
              </summary>
              <p>
                {current.context.provider} · {current.context.title} ·{" "}
                {current.context.value ?? "Unavailable"} {current.context.unit}
              </p>
              <small>Separate from synthetic project evidence.</small>
              {current.context.hash && (
                <small>
                  <a
                    href={current.context.request}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Source query
                  </a>{" "}
                  · {current.context.locator} · {date(current.context.fetched!)}
                  <br />
                  SHA-256 {current.context.hash}
                </small>
              )}
            </details>
          )}
          {current.brief && (
            <>
              <h3>Research follow-up</h3>
              <p>{current.brief.questions[current.brief.priority]}</p>
              <small>
                Operational sources · {current.brief.refs.join(", ") || "None"}{" "}
                ·{" "}
                {current.analysis?.state ??
                  (data?.model
                    ? "Model review available"
                    : "Local model disabled")}
              </small>
              {current.brief.question && (
                <p>Model suggestion · {current.brief.question}</p>
              )}
              {data?.model &&
                !current.analysis &&
                current.status !== "Reviewed" && (
                  <button
                    className="link"
                    disabled={busy || !data.remaining}
                    onClick={() => perform("research", { id: selected })}
                  >
                    Request model review · 1 call
                  </button>
                )}
            </>
          )}
          {current.recheck && (
            <small>
              Recheck scheduled for{" "}
              {new Date(current.recheck).toLocaleDateString()}
            </small>
          )}
          {current.reason && <p>Review note · {current.reason}</p>}
          {review.includes(current.status) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                perform("action", {
                  id: selected,
                  op: "review",
                  goal: new FormData(e.currentTarget).get("goal")
                    ? Number(new FormData(e.currentTarget).get("goal"))
                    : null,
                  reason: new FormData(e.currentTarget).get("reason"),
                });
              }}
            >
              {!!current.alignment.links.length && (
                <label>
                  Mapping decision
                  <select name="goal">
                    <option value="">Leave open</option>
                    {current.alignment.links.map((l) => (
                      <option key={l.goal} value={l.goal}>
                        Select goal {l.goal}
                      </option>
                    ))}
                    <option value="0">Reject suggestions</option>
                  </select>
                </label>
              )}
              <label>
                Internal review note
                <textarea
                  name="reason"
                  required
                  minLength={5}
                  maxLength={400}
                />
              </label>
              <button className="primary" disabled={busy}>
                Mark reviewed
              </button>
            </form>
          )}
          <h3>Synthetic evidence</h3>
          {current.records.map((r) => (
            <EvidenceRow key={r.id} r={r} />
          ))}
          {!current.records.length && <p>No evidence retrieved.</p>}
          {current.inference && (
            <p>
              Model · {current.inference.model} · {current.inference.state}
            </p>
          )}
          <Plan m={current} />
          <h3>Activity log</h3>
          {current.events.map((e, i) => (
            <p key={i}>
              {date(e.at)} · {e.text}
            </p>
          ))}
        </Modal>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
