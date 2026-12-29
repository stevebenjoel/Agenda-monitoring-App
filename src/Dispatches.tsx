import IndicatorField, { IndicatorLabel } from "./IndicatorField";
import { useEffect, useState } from "react";
import { ArrowUpRight, Newspaper, RefreshCw, Rss } from "lucide-react";
import { api } from "../packages/shared/src/Portal";
import { countries, nameOf } from "./atlasData";
import { AfricaMap } from "./AfricaMap";
import { analyze, type Entry } from "./continentalData";
import framework from "./publicFramework.json" with { type: "json" };
import "./dispatches.css";

type Headline = {
  title: string;
  publisher: string;
  country: string;
  published: string;
  released: string;
  url: string;
};
type Bulletin = Entry & {
  id: string;
  released: string;
  title: string;
  text: string;
  reference: string;
  correction?: string[];
};
type Feed = {
  offline?: boolean;
  checked: string;
  news: Headline[];
  items: Bulletin[];
};
const date = (s: string) =>
  new Date(s).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const params = new URLSearchParams(location.search);
function Headlines({ news }: { news: Headline[] }) {
  const [limit, more] = useState(5);
  return (
    <section className="stream">
      <div className="deskLine">
        <h2>
          <Newspaper size={20} /> Latest news
        </h2>
        <a href="/api/headlines.xml">
          <Rss size={15} /> RSS
        </a>
      </div>
      <p>External reporting. Headlines do not contribute to scores.</p>
      {!news.length && <p>No headlines released for this selection.</p>}
      {news.slice(0, limit).map((n) => (
        <article key={n.url}>
          <small>
            {n.publisher} ·{" "}
            {n.country === "GLOBAL" ? "Global" : nameOf(n.country)} ·{" "}
            {date(n.published === "-" ? n.released : n.published)}
          </small>
          <a href={n.url} target="_blank" rel="noreferrer nofollow" dir="auto">
            {n.title} <ArrowUpRight size={16} />
          </a>
        </article>
      ))}
      {news.length > limit && (
        <button className="plain" onClick={() => more((n) => n + 5)}>
          More news
        </button>
      )}
    </section>
  );
}
export default function Dispatches({ profile }: { profile?: string }) {
  const [data, set] = useState<Feed>(),
    [failed, fail] = useState(false),
    [rev, bump] = useState(0),
    [auto, toggle] = useState(true);
  const [country, place] = useState(
    profile ||
      countries.find((c) => c.code === params.get("country"))?.code ||
      "",
  );
  const [chosen, choose] = useState(
      /^(19|20)\d{2}(-Q[1-4]|-(0[1-9]|1[0-2]))?$/.test(
        params.get("period") || "",
      )
        ? params.get("period")!
        : "",
    ),
    [goal, filter] = useState(0),
    [series, pick] = useState(""),
    [limit, more] = useState(6);
  useEffect(() => {
    let active = true,
      timer: number | undefined,
      request: AbortController | undefined;
    async function load() {
      window.clearTimeout(timer);
      if (!active || request || document.hidden) return;
      request = new AbortController();
      const signal = AbortSignal.any([
        request.signal,
        AbortSignal.timeout(30000),
      ]);
      try {
        const result: Feed = await api("dispatches", undefined, signal);
        if (active) {
          set(result);
          fail(false);
        }
      } catch {
        if (active) {
          set(undefined);
          fail(true);
        }
      } finally {
        request = undefined;
        if (active && auto && !document.hidden)
          timer = window.setTimeout(load, 60000);
      }
    }
    void load();
    if (auto) document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      window.clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", load);
    };
  }, [auto, rev]);
  const selected = countries.find((c) => c.code === country);
  const items = (data?.items || []).filter(
    (i) => !series || i.series === series,
  );
  const periods = [...new Set(items.map((i) => i.period))].sort().reverse();
  const period =
    chosen ||
    items.find((i) => !profile || i.country === profile)?.period ||
    items[0]?.period ||
    "";
  const model = analyze(
    {
      items,
      year: period.slice(0, 4),
      framework: framework.version,
      checked: data?.checked || "",
      withheld: 0,
    },
    period,
    goal,
    country,
  );
  const news = (data?.news || []).filter(
    (n) => !country || n.country === country,
  );
  const articles = items.filter(
    (i) =>
      i.period === period &&
      (!country || i.country === country) &&
      (!goal || goal === i.goal),
  );
  const scores = new Map(model.countries.map((c) => [c.id, c.score]));
  const home = profile ? "/intelligence" : "/countries/" + country;
  if (data?.offline || failed)
    return (
      <div className="portalCard">
        <p>
          {failed
            ? "Public updates are temporarily unavailable."
            : "Live releases are offline in this preview."}{" "}
          Historical statistics are available below.
        </p>
        <button className="plain" onClick={() => bump((n) => n + 1)}>
          Retry public updates
        </button>
      </div>
    );
  if (!data) return <p role="status">Checking public releases…</p>;
  return (
    <section className="dispatches">
      <div className="dispatchHero">
        <div>
          <small>
            {selected
              ? selected.region + " · " + selected.code
              : "African Union · 55 member states"}
          </small>
          <h2>{selected ? selected.name : "Africa at a glance"}</h2>
          {selected && <p>Joined the OAU / AU on {selected.joined}</p>}
          <p>Verified project delivery{period ? " · " + period : ""}</p>
          {selected && (
            <a
              href={
                home + (period ? "?period=" + encodeURIComponent(period) : "")
              }
            >
              {profile ? "Compare across Africa" : "Open country profile"} →
            </a>
          )}
        </div>
        <div className="coverageTiles">
          {[
            [
              model.focus.score === null ? "—" : model.focus.score + "/100",
              "Target attainment",
            ],
            [model.focus.projects, "Projects"],
            [model.institutions.length, "Institutions"],
          ].map(([n, label]) => (
            <div key={label}>
              <strong>{n}</strong>
              {label}
            </div>
          ))}
        </div>
      </div>
      <div className="deskLine">
        <small role="status">
          Checked {new Date(data.checked).toLocaleString()}
        </small>
        <label>
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          Refresh every minute
        </label>
        <button className="plain" onClick={() => bump((n) => n + 1)}>
          <RefreshCw size={15} /> Refresh releases
        </button>
      </div>
      <div className="releaseFilters">
        <IndicatorField
          label="Institutional performance indicator"
          value={series}
          onChange={(s) => {
            pick(s);
            choose("");
            filter(0);
          }}
        />
        {!profile && (
          <label>
            Explore country
            <select value={country} onChange={(e) => place(e.target.value)}>
              <option value="">All Africa</option>
              {countries.map((c) => (
                <option value={c.code} key={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Research period
          <select value={chosen} onChange={(e) => choose(e.target.value)}>
            <option value="">Latest release</option>
            {[...new Set([...periods, ...(chosen ? [chosen] : [])])].map(
              (p) => (
                <option key={p}>{p}</option>
              ),
            )}
          </select>
        </label>
        <label>
          Agenda 2063 goal
          <select value={goal} onChange={(e) => filter(Number(e.target.value))}>
            <option value={0}>All goals</option>
            {framework.goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.id} · {g.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="publicGrid">
        {!profile ? (
          <div className="atlas">
            <AfricaMap
              focused={!!selected}
              selected={
                selected ||
                countries.find((c) => scores.has(c.code)) ||
                countries[0]
              }
              choose={place}
              visible={countries}
              points
              period={period || "No releases"}
              read={(id) => scores.get(id) ?? null}
              projects={[]}
            />
            {selected && (
              <a href={"/indicators?country=" + selected.code}>
                All development indicators for {selected.name} →
              </a>
            )}
          </div>
        ) : (
          <section className="stream">
            <h2>Country progress</h2>
            {!articles.length && (
              <p>No public measurements in this selection.</p>
            )}
            {model.goals
              .filter((g) => g.score !== null)
              .map((g) => (
                <article key={g.id}>
                  Goal {g.id} · {g.title}
                  <div className="delivery">
                    <progress max={100} value={g.score!} aria-label={g.title} />
                    <b>{g.score}/100</b>
                  </div>
                </article>
              ))}
            <a href="#history">Historical country statistics ↓</a>
          </section>
        )}
        <Headlines key={country} news={news} />
      </div>
      <section className="stream">
        <h2>Institutional rankings</h2>
        <p>
          Only publicly released measurements count. Each project carries equal
          weight. Ties share a rank. Compare project counts and scope before
          interpreting differences. Scores describe progress against project
          targets.
        </p>
        {!model.institutions.length && (
          <p>No eligible institutions in this selection.</p>
        )}
        {model.institutions.map((r) => (
          <article className="league" key={r.id}>
            <b>#{r.rank}</b>
            <div>
              <strong>
                <a href={"/institutions/" + r.id}>{r.name}</a>
              </strong>
              <small>
                <a href={"/countries/" + r.country + "?period=" + period}>
                  {nameOf(r.country)}
                </a>{" "}
                · {r.projects} project{r.projects === 1 ? "" : "s"} ·{" "}
                {r.indicators} indicator{r.indicators === 1 ? "" : "s"}
              </small>
            </div>
            <div className="delivery">
              <progress aria-label={r.name} max={100} value={r.score!} />
              <b>{r.score}/100</b>
            </div>
          </article>
        ))}
      </section>
      <div className="deskLine">
        <h2>Research bulletins</h2>
        <a href="/api/intelligence.xml">Verified intelligence RSS</a>
        <a href="/library">Research library →</a>
      </div>
      {!articles.length && <p>No bulletins released for this scope.</p>}
      <div className="bulletinList">
        {articles.slice(0, limit).map((r) => (
          <article className="stream" key={r.id}>
            <small>
              Goal {r.goal} · {r.period} · Published {date(r.released)}
            </small>
            <h3>{r.title}</h3>
            {r.series && <IndicatorLabel code={r.series} />}
            {r.institution && <b>{r.institution.name}</b>}
            <p>{r.text}</p>
            <small>
              {r.correction
                ? "Corrected after independent review"
                : "Generated from a reviewed measurement"}
            </small>
            {r.correction?.map((href, i) => (
              <a key={href} target="_blank" rel="noreferrer" href={href}>
                Correction source {i + 1} ↗
              </a>
            ))}
            <a target="_blank" rel="noreferrer" href={r.reference}>
              View target record ↗
            </a>
          </article>
        ))}
      </div>
      {articles.length > limit && (
        <button className="plain" onClick={() => more((n) => n + 6)}>
          More bulletins
        </button>
      )}
      <h2 id="history">Historical statistics</h2>
    </section>
  );
}
