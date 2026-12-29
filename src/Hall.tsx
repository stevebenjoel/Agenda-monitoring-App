import { useState, useEffect } from "react";
import { Award, Download, ShieldCheck, Printer } from "lucide-react";
import { api } from "../packages/shared/src/Portal";
import "./hall.css";

type Winner = {
  citation: string;
  year: number;
  period: number;
  category: string;
  area: string;
  org: string;
  name: string;
  country: string;
  title: string;
  annual: boolean;
  score: number;
  published: string;
  weights: number[];
  results: {
    winner: boolean;
    name: string;
    country: string;
    impact: number;
    jury: number;
    votes: number;
    popularity: number;
    total: number;
  }[];
};
type Archive = { enabled: boolean; winners: Winner[] };
const url = (w: Winner) => "/hall-of-fame/" + w.citation;
const file = (w: Winner, name: string) =>
  "/api/honours/" + w.citation + "/" + name + ".svg";
function useArchive(id?: string) {
  const [data, set] = useState<Archive>(),
    [error, fail] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        if (id !== undefined && !/^[a-f0-9]{64}$/.test(id))
          throw Error("Check the 64-character award citation.");
        const value = await api(
          "honours" + (id ? "/" + id : ""),
          undefined,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          set(value);
          fail("");
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          set(undefined);
          fail((e as Error).message);
        }
      }
    }
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    window.addEventListener("pageshow", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("pageshow", refresh);
    };
  }, [id]);
  return { data, error };
}
export function Recognition({ org }: { org: string }) {
  const { data } = useArchive();
  return (
    <>
      {data?.winners
        .filter((w) => w.org === org)
        .map((w) => (
          <a className="honourMark" href={url(w)} key={w.citation}>
            <Award aria-hidden="true" />
            {w.year} winner · {w.category} · {w.area} ↗
          </a>
        ))}
    </>
  );
}
function RecordView({ w }: { w: Winner }) {
  return (
    <>
      <section className="honourHero">
        <div>
          <small>
            <ShieldCheck size={18} /> Verified award · {w.year}
          </small>
          <h2>{w.name}</h2>
          <p>
            {w.category} · {w.area} · {w.country}
          </p>
          {!w.annual && <p>{w.title}</p>}
          <p>
            Published {w.published.slice(0, 10)} · Final score{" "}
            {w.score.toFixed(2)} / 100
          </p>
          {w.annual && (
            <a href={"/institutions/" + w.org}>View institutional profile →</a>
          )}
        </div>
        <img
          src={file(w, "badge")}
          alt={w.year + " institutional recognition badge"}
        />
      </section>
      <section className="portalCard">
        <h2>Certified results</h2>
        <p>
          {w.period}{" "}
          {w.annual ? "development performance" : "impact assessment"} ·{" "}
          {w.weights[0]}% impact, {w.weights[1]}% independent jury and{" "}
          {w.weights[2]}% public support. Support is relative to the largest
          valid vote count.
        </p>
        <div
          className="honourTable"
          role="region"
          aria-label="Final results"
          tabIndex={0}
        >
          <table>
            <thead>
              <tr>
                {[
                  "Institution",
                  "Impact",
                  "Jury",
                  "Votes",
                  "Support",
                  "Final",
                ].map((t) => (
                  <th scope="col" key={t}>
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {w.results.map((r, i) => (
                <tr key={i}>
                  <th scope="row">
                    {r.winner ? "Winner · " : ""}
                    {r.name} · {r.country}
                  </th>
                  <td>{r.impact}</td>
                  <td>{r.jury.toFixed(2)}</td>
                  <td>{r.votes}</td>
                  <td>{r.popularity.toFixed(2)}</td>
                  <td>{r.total.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="portalCard credential">
        <h2>Digital certificate</h2>
        <p>
          Compare the recipient, year and category with this live record. A
          downloaded copy can outlast a withdrawal.
        </p>
        <code>{w.citation}</code>
        <div className="buttons">
          <a className="solid" href={file(w, "certificate")} download>
            <Download size={16} /> Certificate SVG
          </a>
          <a className="plain" href={file(w, "badge")} download>
            <Download size={16} /> Badge SVG
          </a>
          <button className="plain" onClick={() => window.print()}>
            <Printer size={16} /> Print or save PDF
          </button>
        </div>
        <img
          className="certificateArt"
          src={file(w, "certificate")}
          alt={"Certificate of recognition for " + w.name}
        />
      </section>
    </>
  );
}
export default function Hall({ citation }: { citation?: string }) {
  const { data, error } = useArchive(citation);
  const [q, query] = useState(""),
    [year, choose] = useState("");
  const list = data?.winners ?? [];
  const filtered = list.filter(
    (w) =>
      (!year || String(w.year) === year) &&
      [w.name, w.area, w.country, w.category, w.title]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <div className="honours">
      <div className="buttons">
        {citation && <a href="/hall-of-fame">All winners</a>}
        {data?.winners[0] && (
          <a href={citation ? "/press/en/" + citation : "/press"}>Press room</a>
        )}
        <a href="/awards">Awards desk</a>
        <a href="/api/award-announcements.xml">Announcement feed · RSS</a>
      </div>
      <p>
        Independent recognition by Agenda 2063 Monitor. No official African
        Union mandate.
      </p>
      {error ? (
        <p role="alert">
          {error} <a href={location.pathname}>Check again</a>
        </p>
      ) : !data ? (
        <p>Checking certified results…</p>
      ) : citation ? (
        list[0] ? (
          <RecordView w={list[0]} />
        ) : (
          <p>No current certified award matches this citation.</p>
        )
      ) : (
        <>
          {list[0] && (
            <section className="honourHero">
              <div>
                <small>
                  Latest announcement · {list[0].published.slice(0, 10)}
                </small>
                <h2>{list[0].name}</h2>
                <p>
                  {list[0].year} winner · {list[0].category} · {list[0].area}
                </p>
                <a href={url(list[0])}>View certified results →</a>
              </div>
              <img src={file(list[0], "badge")} alt="Winner badge" />
            </section>
          )}
          <form
            className="buttons"
            onSubmit={(e) => {
              e.preventDefault();
              const id = String(new FormData(e.currentTarget).get("citation"))
                .trim()
                .toLowerCase();
              if (/^[a-f0-9]{64}$/.test(id))
                location.assign("/hall-of-fame/" + id);
            }}
          >
            <label>
              Award citation
              <input
                required
                name="citation"
                pattern="[a-fA-F0-9]{64}"
                placeholder="64-character code"
              />
            </label>
            <button className="plain">Verify certificate</button>
          </form>
          {list.length ? (
            <>
              <div className="buttons">
                <label>
                  Search winners
                  <input
                    type="search"
                    value={q}
                    onChange={(e) => query(e.target.value)}
                    placeholder="Institution, category or area"
                  />
                </label>
                <label>
                  Award year
                  <select value={year} onChange={(e) => choose(e.target.value)}>
                    <option value="">All years</option>
                    {[...new Set(list.map((w) => w.year))]
                      .sort((a, b) => b - a)
                      .map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                  </select>
                </label>
              </div>
              <p role="status">{filtered.length} matching awards</p>
              <div className="cards">
                {filtered.map((w) => (
                  <a key={w.citation} className="portalCard" href={url(w)}>
                    <small>
                      {w.year} · {w.country} · {w.area}
                    </small>
                    <h3>{w.name}</h3>
                    <p>{w.category}</p>
                    <strong>{w.score.toFixed(2)} / 100 · View award →</strong>
                  </a>
                ))}
              </div>
            </>
          ) : (
            <p>
              {data.enabled
                ? "No certified winners have been published yet."
                : "Award verification is currently offline."}
            </p>
          )}
        </>
      )}
    </div>
  );
}
