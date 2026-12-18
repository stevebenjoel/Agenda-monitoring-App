import { useResource, type Catalog } from "./registryClient";
import { StudyResult } from "./StudyPanel";
import type { Study } from "./study";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Download, LibraryBig, FileText } from "lucide-react";
import { api, Form, type Me, type Run } from "./Portal";
import { countries, regions, metrics, years, fmt, delta } from "./atlasData";
import "./publications.css";

type Staff = { me: Me; run: Run; revision: number };
type Indicator = {
  name: string;
  definition: string;
  code: string;
  publisher: string;
  updated: string;
  hash: string;
  url: string;
  total: number;
  count: number;
  level: number | null;
  change: number | null;
  paired: number;
  gap: number | null;
  points: { year: number; level: number | null; count: number }[];
};
type Edition = {
  id: string;
  title: string;
  place: string;
  geography: string;
  metric: string;
  additional?: string[];
  topic: string;
  year: number;
  base: number;
  edition: number;
  created: string;
  published: string;
  digest: string;
  finding: string;
  preview?: boolean;
  state?: string;
  version?: number;
  mine?: boolean;
  note?: string;
  cadence?: string;
  next?: string | null;
  ready?: boolean;
  report?: {
    registry?: boolean;
    snapshot: string;
    indicators: Indicator[];
    method: string;
    limitations: string;
  };
};
function Scope() {
  return (
    <>
      <option value="AFR">Africa</option>
      <optgroup label="Regions">
        {regions.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </optgroup>
      <optgroup label="Countries">
        {countries.map((c) => (
          <option value={c.code} key={c.code}>
            {c.name}
          </option>
        ))}
      </optgroup>
    </>
  );
}
function Draft({ run }: { run: Run }) {
  const catalog = useResource<Catalog>("/api/registry");
  const [topic, setTopic] = useState("all");
  const periods =
    topic === "all"
      ? years
      : Array.from(
          { length: new Date().getUTCFullYear() - 1999 },
          (_, i) => 2000 + i,
        );
  const [busy, wait] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    wait(true);
    await run({
      op: "publication",
      action: "draft",
      place: f.get("place"),
      metric: f.get("metric"),
      additional: f.getAll("additional").filter(Boolean),
      base: Number(f.get("base")),
      year: Number(f.get("year")),
      cadence: f.get("cadence"),
    });
    wait(false);
  }
  return (
    <section className="portalCard">
      <h2>Prepare an edition</h2>
      <p>
        The worker builds a PDF and an editable presentation from World Bank or
        UN indicators. Choose up to three distinct registry series with data for
        the end year. An independent editor must review every edition before
        release.
      </p>
      <form onSubmit={submit}>
        <div className="publicationFields">
          <label>
            Geography
            <select name="place">
              <Scope />
            </select>
          </label>
          <label>
            Indicator
            <select
              name="metric"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            >
              <option value="all">Access digest · three indicators</option>
              {(catalog?.series ?? metrics).map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name} · {m.code}
                </option>
              ))}
            </select>
          </label>
          {topic !== "all" &&
            [2, 3].map((n) => (
              <label key={topic + n}>
                Indicator {n} (optional)
                <select name="additional">
                  <option value="">None</option>
                  {catalog?.series
                    .filter((m) => m.code !== topic)
                    .map((m) => (
                      <option key={m.code} value={m.code}>
                        {m.name} · {m.code}
                      </option>
                    ))}
                </select>
              </label>
            ))}
          {["base", "year"].map((k, i) => (
            <label key={k}>
              {i ? "End year" : "Start year"}
              <select name={k} defaultValue={i ? years.at(-1) : years[0]}>
                {periods.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Next draft
            <select name="cadence">
              {["Off", "Daily", "Weekly", "Monthly", "Quarterly", "Annual"].map(
                (c) => (
                  <option key={c}>{c}</option>
                ),
              )}
            </select>
          </label>
        </div>
        <button className="solid" disabled={busy}>
          Generate draft
        </button>
      </form>
      <small>
        Reusing a geography, topic and period creates the next edition.
        Publishing it replaces the previous public edition. Recurring drafts
        keep this reporting period.
      </small>
    </section>
  );
}
function Decision({ staff, e }: { staff: Staff; e: Edition }) {
  const data = {
    op: "publication",
    id: e.id,
    version: e.version,
    digest: e.digest,
  };
  const review = staff.me.permissions.includes("review");
  const releasing = e.state === "Review" && review && !e.mine;
  return (
    <section className="portalCard">
      <h3>
        {e.state} · Edition {e.edition}
      </h3>
      <p>Draft frequency · {e.cadence}</p>
      {e.next && (
        <>
          <p>Next scheduled draft · {new Date(e.next).toLocaleString()}</p>
          <button
            className="plain"
            onClick={() => staff.run({ ...data, action: "stop" })}
          >
            Stop scheduled drafts
          </button>
        </>
      )}
      {e.note && e.note !== "-" && <p>Internal decision · {e.note}</p>}
      {e.state === "Failed" && (
        <button
          className="plain"
          onClick={() => staff.run({ ...data, action: "retry" })}
        >
          Retry generation
        </button>
      )}
      {e.mine && ["Queued", "Failed", "Review"].includes(e.state!) && (
        <button
          className="plain"
          onClick={() => staff.run({ ...data, action: "cancel" })}
        >
          Cancel draft
        </button>
      )}
      {e.state === "Review" && e.mine && (
        <p>Another editor must review your work.</p>
      )}
      {(releasing || (review && e.state === "Public")) && (
        <Form
          run={staff.run}
          op="publication"
          extra={data}
          label="Record publication decision"
        >
          <label>
            Decision
            <select name="action" required defaultValue="">
              <option disabled value="">
                Choose a decision
              </option>
              {releasing ? (
                <>
                  <option value="publish">Publish to library</option>
                  <option value="reject">Reject edition</option>
                </>
              ) : (
                <option value="withdraw">Withdraw from library</option>
              )}
            </select>
          </label>
          <label>
            Internal reason
            <input name="reason" required minLength={8} maxLength={400} />
          </label>
          <label>
            <input name="consent" type="checkbox" required /> I checked the
            figures, sources and downloads and authorize this decision.
          </label>
        </Form>
      )}
      {e.state === "Public" && (
        <a href={"/library/" + e.id}>View public edition →</a>
      )}
    </section>
  );
}
function Series({ r }: { r: Indicator }) {
  return (
    <section className="portalCard observation">
      <h3>{r.name}</h3>
      <p>{r.definition}</p>
      <p>
        <b>{fmt(r.level)}</b> · {delta(r.change)} change · {r.count}/{r.total}{" "}
        reporting · {r.paired} paired
      </p>
      <div className="editionPlot" aria-hidden="true">
        {r.points.map((p) => (
          <div key={p.year}>
            <small>{p.level === null ? "—" : p.level.toFixed(1)}</small>
            <svg viewBox="0 0 24 100" preserveAspectRatio="none">
              <rect
                x="1"
                width="22"
                y={100 - (p.level ?? 0)}
                height={p.level ?? 0}
                fill="currentColor"
              />
            </svg>
            <small>{p.year}</small>
          </div>
        ))}
      </div>
      <small>
        Annual levels (%) · 0–100 scale · Missing years have no bar.
      </small>
      <details>
        <summary>Data and coverage</summary>
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th>Level</th>
              <th>Reporting</th>
            </tr>
          </thead>
          <tbody>
            {r.points.map((p) => (
              <tr key={p.year}>
                <th>{p.year}</th>
                <td>{fmt(p.level)}</td>
                <td>
                  {p.count} / {r.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Gap to 100% · {r.gap === null ? "No data" : r.gap.toFixed(1) + " pp"}
        </p>
        <small>SHA-256 · {r.hash}</small>
      </details>
      <p>
        <a target="_blank" rel="noreferrer" href={r.url}>
          {r.publisher} ↗
        </a>
        <br />
        <small>
          {r.code} · Updated {r.updated}
        </small>
      </p>
    </section>
  );
}
function Reader({
  e,
  staff,
  back,
}: {
  e: Edition;
  staff?: Staff;
  back: () => void;
}) {
  const report = e.report!;
  return (
    <>
      {staff ? (
        <button className="plain" onClick={back}>
          ← All editions
        </button>
      ) : (
        <a href="/library">← Research library</a>
      )}
      <div className="editionHeader">
        <small>
          {e.preview ? "OFFLINE PREVIEW" : (e.state ?? "PUBLISHED")} · EDITION{" "}
          {e.edition} · {e.base}–{e.year}
        </small>
        <h2>{e.title}</h2>
        <p>{e.finding}</p>
        <div className="buttons">
          {!staff && !e.preview && (
            <a href={"/press/en/" + e.id}>Multilingual press release →</a>
          )}
          {(!staff || e.ready) &&
            ["pdf", "pptx", "csv", "json"].map((f) => (
              <a
                key={f}
                className="plain"
                href={
                  "/api/" +
                  (staff ? "publications" : "library") +
                  "/" +
                  e.id +
                  "/" +
                  f
                }
                download
              >
                <Download size={16} />
                {f.toUpperCase()}
              </a>
            ))}
        </div>
      </div>
      <div className="readerGrid">
        <div className="stack">
          {report.indicators.map((r) =>
            report.registry ? (
              <section className="portalCard" key={r.code}>
                <StudyResult row={r as unknown as Study} lang="en" />
              </section>
            ) : (
              <Series key={r.code} r={r} />
            ),
          )}
        </div>
        <div className="stack">
          {staff && <Decision staff={staff} e={e} />}
          <section className="portalCard">
            <h3>Methods and sources</h3>
            <p>{report.method}</p>
            <p>{report.limitations}</p>
            <p>Data edition · {report.snapshot}</p>
            {e.published !== "-" && <p>Published {e.published.slice(0, 10)}</p>}
            <details>
              <summary>Edition fingerprint</summary>
              <small>SHA-256 · {e.digest}</small>
            </details>
          </section>
          {!staff && (
            <a href="/account/notifications">
              Subscribe to intelligence reports →
            </a>
          )}
        </div>
      </div>
    </>
  );
}
export default function Publications({
  slug,
  staff,
}: {
  slug?: string;
  staff?: Staff;
}) {
  const catalog = useResource<Catalog>("/api/registry");
  const [selected, select] = useState(slug),
    [items, set] = useState<Edition[]>([]),
    [detail, show] = useState<Edition>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(true),
    [refresh, reload] = useState(0);
  const [q, search] = useState(""),
    [place, scope] = useState(""),
    [topic, pick] = useState(""),
    [limit, more] = useState(12);
  const internal = !!staff;
  useEffect(() => {
    let live = true;
    fail("");
    wait(true);
    const route = internal ? "publications" : "library";
    async function fetchEditions() {
      if (selected) {
        if (!/^[a-zA-Z0-9_-]{1,36}$/.test(selected))
          throw Error("Edition unavailable.");
        const result = await api(route + "/" + selected);
        if (live) show(result);
        return;
      }
      const all: Edition[] = [];
      let cursor = "";
      do {
        const data = await api(route + (cursor ? "?after=" + cursor : ""));
        if (!live) return;
        all.push(...data.items);
        if (data.next === cursor) throw Error("Library paging unavailable.");
        cursor = data.next;
      } while (cursor);
      if (live) set(all);
    }
    fetchEditions()
      .catch((e) => {
        if (live) fail(e.message);
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [selected, internal, staff?.revision, refresh]);
  const filtered = items.filter(
    (e) =>
      (!place || e.place === place) &&
      (!topic ||
        e.metric === topic ||
        e.additional?.includes(topic) ||
        (topic === "all" && e.additional?.length)) &&
      [e.title, e.base, e.year, e.state, e.finding]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const retry = () => reload((v) => v + 1);
  if (error)
    return (
      <div role="alert">
        {error}{" "}
        <button className="plain" onClick={retry}>
          Retry
        </button>{" "}
        {internal ? (
          <button className="plain" onClick={() => select(undefined)}>
            All editions
          </button>
        ) : (
          <a href="/library">Research library</a>
        )}
      </div>
    );
  if (busy) return <p role="status">Loading editions…</p>;
  if (selected && detail?.id === selected)
    return (
      <div className="editions">
        <Reader e={detail} staff={staff} back={() => select(undefined)} />
      </div>
    );
  return (
    <div className="editions">
      {staff ? (
        <Draft run={staff.run} />
      ) : (
        <div className="editionHeader">
          <LibraryBig size={29} />
          <h2>Development intelligence</h2>
          <p>
            Read the findings, check annual observations and download the
            underlying data.
          </p>
          {items[0]?.preview && (
            <small>
              OFFLINE PREVIEW · Illustrative edition using the bundled
              statistical snapshot.
            </small>
          )}
        </div>
      )}
      <section className="portalCard librarySearch">
        <div className="publicationFields">
          <label>
            Search editions
            <input
              value={q}
              onChange={(e) => search(e.target.value)}
              placeholder={
                internal ? "Title, year or status" : "Title, finding or year"
              }
            />
          </label>
          <label>
            Filter geography
            <select value={place} onChange={(e) => scope(e.target.value)}>
              <option value="">All geographies</option>
              <Scope />
            </select>
          </label>
          <label>
            Filter topic
            <select value={topic} onChange={(e) => pick(e.target.value)}>
              <option value="">Any topic</option>
              <option value="all">Multi-indicator</option>
              {(catalog?.series ?? metrics).map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="buttons">
          <b>{filtered.length} editions</b>
          {staff && (
            <button className="plain" onClick={retry}>
              Refresh editions
            </button>
          )}
        </div>
        {!filtered.length && (
          <p>
            {items.length
              ? "No matches. Try another geography or topic."
              : internal
                ? "No drafts yet."
                : "No editions have been released yet."}
          </p>
        )}
        {filtered.slice(0, limit).map((e) => (
          <div key={e.id} className="editionRow">
            <FileText size={23} />
            <div>
              <small>
                {e.state ?? (e.preview ? "Preview" : "Published")} · {e.base}–
                {e.year} · Edition {e.edition} ·{" "}
                {(e.published === "-" ? e.created : e.published).slice(0, 10)}
              </small>
              <h3>{e.title}</h3>
              <p>{e.finding}</p>
            </div>
            {staff ? (
              <button className="plain" onClick={() => select(e.id)}>
                Inspect edition
              </button>
            ) : (
              <a href={"/library/" + e.id}>
                Read report <ArrowRight size={16} />
              </a>
            )}
          </div>
        ))}
        {filtered.length > limit && (
          <button className="plain" onClick={() => more(limit + 12)}>
            Show more
          </button>
        )}
      </section>
    </div>
  );
}
