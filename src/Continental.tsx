import IndicatorField from "./IndicatorField";
import { useEffect, useState } from "react";
import { api } from "../packages/shared/src/Portal";
import { countries, regions, nameOf } from "./atlasData";
import framework from "./publicFramework.json" with { type: "json" };
import IndicatorAtlas from "./IndicatorAtlas";
import { AfricaMap } from "./AfricaMap";
import { analyze, summary, periods, type Snapshot } from "./continentalData";
import "./continental.css";

type Model = ReturnType<typeof analyze>;
const points = (score: number | null) =>
  score === null ? "No data" : score + "/100";
function coverage({
  projects,
  indicators,
}: {
  projects: number;
  indicators: number;
}) {
  return (
    projects +
    " project" +
    (projects === 1 ? "" : "s") +
    " · " +
    indicators +
    " indicator" +
    (indicators === 1 ? "" : "s")
  );
}
function Bar({ score, label }: { score: number | null; label: string }) {
  return (
    <div className="scoreBar">
      {score === null ? (
        <span />
      ) : (
        <progress value={score} max={100} aria-label={label} />
      )}
      <b>{points(score)}</b>
    </div>
  );
}
function Institutions({ rows }: { rows: Model["institutions"] }) {
  const [ids, pick] = useState<string[]>([]);
  const selected = rows.filter((r) => ids.includes(r.id));
  if (!rows.length)
    return <p>No verified institutional attribution in this selection.</p>;
  return (
    <>
      <p>
        Choose up to three indexed implementers. Only projects with verified
        registry attribution contribute.
      </p>
      <div
        className="rankList"
        tabIndex={0}
        role="region"
        aria-label="Indexed implementers"
      >
        {rows.map((r) => (
          <label key={r.id}>
            <input
              type="checkbox"
              checked={ids.includes(r.id)}
              disabled={selected.length === 3 && !ids.includes(r.id)}
              onChange={(e) =>
                pick(
                  e.target.checked
                    ? [...selected.map((v) => v.id), r.id]
                    : ids.filter((id) => id !== r.id),
                )
              }
            />
            <span>
              {r.name} · {r.country} · {r.registry}
            </span>
            <b>{r.score}/100</b>
          </label>
        ))}
      </div>
      <div className="compareGrid">
        {(selected.length ? selected : rows.slice(0, 3)).map((r) => (
          <section key={r.id}>
            <small>
              {nameOf(r.country)} · {r.registry}
            </small>
            <h4>{r.name}</h4>
            <Bar score={r.score} label={r.name} />
            <p>{coverage(r)}</p>
            {framework.goals.map((g) => {
              const metric = summary(r.entries.filter((m) => m.goal === g.id));
              return metric.projects ? (
                <div key={g.id}>
                  <small>
                    Goal {g.id} · {g.title}
                  </small>
                  <Bar score={metric.score} label={g.title} />
                </div>
              ) : null;
            })}
          </section>
        ))}
      </div>
    </>
  );
}
function Overview({
  data,
  region,
  period,
  goal,
  chooseGoal,
}: {
  data: Snapshot;
  region: string;
  period: string;
  goal: number;
  chooseGoal: (id: number) => void;
}) {
  const [statistics, setStatistics] = useState(false);
  const [code, select] = useState(""),
    [mode, setMode] = useState("Goals");
  const visible = countries.filter((c) => !region || c.region === region);
  const [indicator, pick] = useState("");
  const model = analyze(
    {
      ...data,
      items: data.items.filter((i) => !indicator || i.series === indicator),
    },
    period,
    goal,
    code,
  );
  const lookup = new Map(model.countries.map((c) => [c.id, c]));
  const selected =
    visible.find((c) => c.code === (code || model.countries[0]?.id)) ||
    visible[0];
  const focus = code ? nameOf(code) : region || "Africa";
  const series = mode === "Goals" ? model.goals : model.aspirations;
  return (
    <>
      <button
        className="plain"
        aria-pressed={statistics}
        onClick={() => setStatistics(!statistics)}
      >
        {statistics
          ? "Return to project scores"
          : "Explore national indicators and rankings"}
      </button>
      {statistics ? (
        <IndicatorAtlas initial={selected.code} />
      ) : (
        <>
          <IndicatorField
            label="Institutional performance indicator"
            value={indicator}
            onChange={pick}
          />
          <div className="liveFigures">
            <div>
              <span>Target attainment</span>
              <strong>{points(model.scope.score)}</strong>
            </div>
            <div>
              <span>Ranked states</span>
              <strong>
                {model.countries.length} / {visible.length}
              </strong>
            </div>
            <div>
              <span>Projects</span>
              <strong>{model.scope.projects}</strong>
            </div>
            <div>
              <span>Indicators</span>
              <strong>{model.scope.indicators}</strong>
            </div>
          </div>
          {!model.countries.length && (
            <p role="status">
              No verified project scores for this selection. Missing evidence
              stays unranked.
            </p>
          )}
          <div className="geoGrid">
            <div className="atlas">
              <AfricaMap
                focused={!!code}
                selected={selected}
                choose={select}
                visible={visible}
                period={period}
                points
                read={(key) => lookup.get(key)?.score ?? null}
                projects={[]}
              />
              {code && (
                <a href={"/indicators?country=" + selected.code}>
                  All development indicators for {selected.name} →
                </a>
              )}
            </div>
            <section className="countryRanks">
              <h3>Country rankings</h3>
              <p>Score · project count</p>
              <div className="rankList">
                {model.countries.map((r) => (
                  <button
                    key={r.id}
                    aria-pressed={r.id === code}
                    onClick={() => select(r.id)}
                  >
                    <b>#{r.rank}</b>
                    <span>{nameOf(r.id)}</span>
                    <strong>
                      {r.score} · {r.projects}
                    </strong>
                  </button>
                ))}
              </div>
              <details>
                <summary>
                  Unranked ({visible.length - model.countries.length})
                </summary>
                {visible
                  .filter((c) => !lookup.has(c.code))
                  .map((c) => (
                    <button
                      className="plain"
                      key={c.code}
                      onClick={() => select(c.code)}
                    >
                      {c.name}
                    </button>
                  ))}
              </details>
            </section>
          </div>
          <p className="liveNote">
            Scores measure delivery against project targets. Each project has
            equal weight. Ties share rank. Coverage varies, so these rankings
            cannot establish national development levels.
          </p>
        </>
      )}
      <div className="drill">
        <label>
          Explore a member state
          <select value={code} onChange={(e) => select(e.target.value)}>
            <option value="">All states in view</option>
            {visible.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {code && (
          <button className="plain" onClick={() => select("")}>
            Clear country
          </button>
        )}
      </div>
      <div className="liveFocus" aria-live="polite">
        <h3>
          {focus} · {period}
        </h3>
        <strong>
          {code &&
            (lookup.has(code)
              ? "Rank " + lookup.get(code)!.rank + " · "
              : "Unranked · ")}
          {points(model.focus.score)}
        </strong>
        <p>{coverage(model.focus)}</p>
      </div>
      {model.trend.length > 1 && (
        <>
          <h3>Within-year progress</h3>
          <div className="trendRows">
            {model.trend.map((t) => (
              <div key={t.period}>
                <span>{t.period}</span>
                <Bar score={t.score} label={t.period} />
              </div>
            ))}
          </div>
        </>
      )}
      <h3>Agenda 2063 progress</h3>
      <div className="buttons">
        {["Goals", "Aspirations"].map((s) => (
          <button
            key={s}
            aria-pressed={mode === s}
            className={mode === s ? "solid" : "plain"}
            onClick={() => setMode(s)}
          >
            {s}
          </button>
        ))}
        {goal > 0 && (
          <button className="plain" onClick={() => chooseGoal(0)}>
            Clear goal filter
          </button>
        )}
      </div>
      <div
        className="goalRows"
        key={mode + period + code + goal}
        role="region"
        aria-label="Goal and aspiration scores"
        tabIndex={0}
      >
        {series
          .filter(
            (g) =>
              !goal ||
              g.id ===
                (mode === "Goals"
                  ? goal
                  : framework.goals[goal - 1].aspiration),
          )
          .sort((a, b) => Number(a.score === null) - Number(b.score === null))
          .map((g) => (
            <div key={g.id}>
              <span>
                <b>
                  {g.id} · {g.title}
                </b>
                <small>{coverage(g)}</small>
              </span>
              <Bar score={g.score} label={g.title} />
            </div>
          ))}
      </div>
      <h3>Institution comparison</h3>
      <Institutions
        key={code + period + goal + indicator}
        rows={model.institutions}
      />
      <details>
        <summary>Coverage and methodology</summary>
        <p>
          {data.framework} · {data.withheld} benchmarks withheld across{" "}
          {region || "Africa"} in {data.year}, before period and goal filters.
        </p>
        <p>
          Annual, quarterly and monthly observations stay separate. Each project
          contributes the mean of its qualifying indicators. The map and ranks
          use all states in the selected region. Country selection narrows the
          charts and institution comparison below it. Scope and coverage may
          change between periods.
        </p>
        <p>
          Inspect project sources and targets under Development progress.
          Boundaries are indicative and do not imply endorsement.
        </p>
      </details>
    </>
  );
}
export function Continental() {
  const [year, setYear] = useState(String(new Date().getUTCFullYear())),
    [region, area] = useState(""),
    [suffix, period] = useState(""),
    [goal, chooseGoal] = useState(0),
    [rev, refresh] = useState(0),
    [auto, toggle] = useState(true);
  const [result, set] = useState<{
      key: string;
      data?: Snapshot;
      error?: string;
    }>(),
    [busy, pending] = useState(false);
  const key = year + ":" + region;
  const valid = /^(19|20)\d{2}$/.test(year);
  useEffect(() => {
    if (!valid) {
      pending(false);
      return;
    }
    let active = true,
      timer: number | undefined,
      request: AbortController | undefined;
    async function load() {
      window.clearTimeout(timer);
      if (!active || document.hidden || request) return;
      const controller = new AbortController();
      request = controller;
      pending(true);
      const timeout = window.setTimeout(() => controller.abort(), 45000);
      try {
        const data: Snapshot = await api(
          "news?" + new URLSearchParams({ view: "continental", year, region }),
          undefined,
          controller.signal,
        );
        if (data.framework !== framework.version || data.year !== year)
          throw Error("Framework or reporting year mismatch.");
        if (active) set({ key, data });
      } catch (e) {
        if (active)
          set({
            key,
            error: controller.signal.aborted
              ? "Update timed out. Refresh to retry."
              : (e as Error).message,
          });
      } finally {
        window.clearTimeout(timeout);
        request = undefined;
        if (active) {
          pending(false);
          if (auto && !document.hidden) timer = window.setTimeout(load, 60000);
        }
      }
    }
    void load();
    if (auto) document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      request?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [year, region, auto, rev, key, valid]);
  const current = result?.key === key ? result : undefined;
  const data = current?.data;
  return (
    <section className="portalCard library news projects evidenceDesk liveDesk">
      <h2>Continental intelligence</h2>
      <div className="liveControls">
        <label>
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => toggle(e.target.checked)}
          />
          Refresh every minute
        </label>
        <button
          className="plain"
          disabled={busy || !valid}
          onClick={() => refresh((n) => n + 1)}
        >
          Refresh intelligence
        </button>
      </div>
      <p role="status">
        {busy
          ? "Checking verified evidence…"
          : data
            ? "Checked " + new Date(data.checked).toLocaleString()
            : "Awaiting a valid snapshot"}
      </p>
      <div className="liveFilters">
        <label>
          Intelligence year
          <input
            type="number"
            min={1900}
            max={2099}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </label>
        <label>
          Reporting interval
          <select value={suffix} onChange={(e) => period(e.target.value)}>
            {periods(year).map((p) => (
              <option value={p.slice(year.length)} key={p}>
                {p === year ? "Annual" : p} (
                {data?.items.filter((i) => i.period === p).length ?? 0})
              </option>
            ))}
          </select>
        </label>
        <label>
          Region
          <select value={region} onChange={(e) => area(e.target.value)}>
            <option value="">All Africa</option>
            {regions.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Goal filter
          <select
            value={goal}
            onChange={(e) => chooseGoal(Number(e.target.value))}
          >
            <option value={0}>All goals</option>
            {framework.goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.id} · {g.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!valid ? (
        <p role="alert">Enter a year from 1900 to 2099.</p>
      ) : current?.error ? (
        <p role="alert">{current.error}</p>
      ) : (
        data && (
          <Overview
            key={key}
            data={data}
            region={region}
            period={year + suffix}
            goal={goal}
            chooseGoal={chooseGoal}
          />
        )
      )}
    </section>
  );
}
