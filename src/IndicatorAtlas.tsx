import { resultURL } from "./interpretation";
import { CountryPicker, IndicatorDirectory } from "./IndicatorDirectory";
import { useState } from "react";
import { AfricaMap } from "./AfricaMap";
import { countries, regions } from "./atlasData";
import {
  analyze,
  describe,
  display,
  preferredYear,
  scaleFor,
  labels,
  type Metric,
  type Series,
} from "./indicatorAnalysis";
import { useResource, providers, type Catalog } from "./registryClient";
import "./indicatorAtlas.css";

const tabs = ["Map", "Continental rankings", "Development gaps"];
const params = new URLSearchParams(location.search);
const current = new Date().getUTCFullYear();
function Trend({
  history,
  years,
  suffix,
}: {
  history: Record<number, number>;
  years: number[];
  suffix: string;
}) {
  const points = years.filter((y) => history[y] != null);
  const v = points.map((y) => history[y]),
    lo = Math.min(...v),
    hi = Math.max(...v);
  const x = (year: number) =>
    10 + (300 * (year - years[0])) / Math.max(1, years.length - 1);
  const y = (year: number) =>
    hi === lo ? 55 : 98 - (86 * (history[year] - lo)) / (hi - lo);
  if (!points.length) return <p>No history through {years.at(-1)}.</p>;
  return (
    <>
      <svg
        role="img"
        className="trend"
        aria-label={
          "Annual observations, " +
          years[0] +
          " to " +
          years.at(-1) +
          ". Values in annual history."
        }
        viewBox="0 0 320 126"
      >
        {[12, 55, 98].map((a) => (
          <path key={a} d={"M10 " + a + "h300"} stroke="#d3dfdb" />
        ))}
        {points.map((year) => (
          <g key={year}>
            {year > years[0] && history[year - 1] != null && (
              <line
                x1={x(year - 1)}
                y1={y(year - 1)}
                x2={x(year)}
                y2={y(year)}
                stroke="#12765b"
                strokeWidth="2"
              />
            )}
            <circle cx={x(year)} cy={y(year)} r="3" fill="#075442">
              <title>
                {year} · {display(history[year], suffix)}
              </title>
            </circle>
          </g>
        ))}
        <text x="8" y="120">
          {years[0]}
        </text>
        <text x="311" y="120" textAnchor="end">
          {years.at(-1)}
        </text>
      </svg>
      <small>
        Range {display(lo, suffix)} to {display(hi, suffix)} · {points.length}{" "}
        observations
      </small>
      <details>
        <summary>Annual history</summary>
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th>Observation</th>
            </tr>
          </thead>
          <tbody>
            {years
              .slice()
              .reverse()
              .map((y) => (
                <tr key={y}>
                  <th scope="row">{y}</th>
                  <td>{display(history[y] ?? null, suffix)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

export default function IndicatorAtlas({
  initial = "NGA",
  series = "EG.ELC.ACCS.ZS",
  initialTab = 0,
}: {
  initial?: string;
  series?: string;
  initialTab?: number;
}) {
  const catalog = useResource<Catalog>("/api/registry");
  const [code, choose] = useState(series),
    [query, search] = useState(""),
    [goal, filter] = useState(0),
    [country, select] = useState(initial),
    [tab, show] = useState(initialTab),
    [region, group] = useState("");
  const matches =
    catalog?.series.filter(
      (m) =>
        (!goal || m.goal === goal) &&
        (m.code + " " + m.name)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    ) ?? [];
  const metric = matches.find((m) => m.code === code) ?? matches[0];
  const data = useResource<Series>(
    metric ? "/api/registry/" + metric.code : "",
  );
  if (catalog && !catalog.series.some((m) => m.code === series))
    return (
      <p>
        Unknown indicator. <a href="/indicators">Browse the registry</a>
      </p>
    );
  if (!catalog)
    return (
      <p role="status">
        {catalog === null
          ? "Indicator registry unavailable. Reload to retry."
          : "Loading indicators…"}
      </p>
    );
  const visible = countries.filter((c) => !region || c.region === region);
  const selected = visible.find((c) => c.code === country) ?? visible[0];
  return (
    <div className="atlas statAtlas">
      <div className="atlasnav">
        {tabs.map((text, i) => (
          <button key={text} aria-pressed={tab === i} onClick={() => show(i)}>
            {text}
          </button>
        ))}
      </div>
      <div className="statControls">
        <label>
          Search {catalog.series.length} indicators
          <input
            type="search"
            placeholder="Name or code"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label>
          Agenda 2063 goal
          <select value={goal} onChange={(e) => filter(+e.target.value)}>
            <option value={0}>All goals</option>
            {catalog.goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.id} · {g.title}
              </option>
            ))}
          </select>
        </label>
        <label className="seriesChoice">
          Indicator
          <select
            aria-label="Indicator"
            disabled={!metric}
            value={metric?.code ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            {matches.map((m) => (
              <option value={m.code} key={m.code}>
                {m.name} · {m.code}
              </option>
            ))}
          </select>
        </label>
        <label>
          AU region
          <select value={region} onChange={(e) => group(e.target.value)}>
            <option value="">All regions</option>
            {regions.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Choose country
          <select
            value={selected.code}
            onChange={(e) => select(e.target.value)}
          >
            {visible.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!metric ? (
        <p role="status">No matching indicators. Try another name or goal.</p>
      ) : !data ? (
        <p role="status">
          {data === null
            ? "Observations unavailable. Reload to retry."
            : "Loading observations…"}
        </p>
      ) : (
        <Analysis
          key={metric.code}
          {...{ metric, data, visible, selected, tab, select, show }}
          picker={
            <CountryPicker
              country={selected}
              series={catalog.series}
              code={metric.code}
              pick={(id) => {
                search("");
                filter(0);
                choose(id);
              }}
            />
          }
          start={catalog.start}
          goal={catalog.goals.find((g) => g.id === metric.goal)!}
        />
      )}
      {tab === 0 && (
        <IndicatorDirectory
          key={selected.code}
          country={selected}
          series={catalog.series}
        />
      )}
    </div>
  );
}
type Country = (typeof countries)[number];
function Analysis({
  picker,
  metric,
  data,
  visible,
  selected,
  tab,
  select,
  show,
  start,
  goal,
}: {
  picker: React.ReactNode;
  metric: Metric;
  data: Series;
  visible: Country[];
  selected: Country;
  tab: number;
  select: (id: string) => void;
  show: (t: number) => void;
  start: number;
  goal: Catalog["goals"][number];
}) {
  const { values } = data;
  const style = describe(metric, data.unit);
  const requested = Number(params.get("year"));
  const auto = preferredYear(values, current);
  const [year, report] = useState(
    requested >= start && requested <= current && Number.isInteger(requested)
      ? requested
      : auto,
  );
  const [base, baseline] = useState(Math.max(start, year - 5));
  const direction = style.direction;
  const adjustable = direction === "higher" || direction === "lower";
  const [target, setTarget] = useState("");
  const [custom, setCustom] = useState(false);
  const scenario =
    !custom || !adjustable
      ? undefined
      : target.trim() && Number.isFinite(+target)
        ? +target
        : null;
  const all = analyze(
    countries,
    values,
    year,
    base,
    direction,
    style.relative,
    scenario,
  );
  const rows = all.rows.filter((r) => visible.includes(r.member));
  const ranked = all.ranked.filter((r) => visible.includes(r.member));
  const missing = rows.filter((r) => r.level === null);
  const currentRow = rows.find((r) => r.member === selected)!;
  const lookup = new Map(rows.map((r) => [r.member.code, r.level]));
  const years = Array.from(
    { length: current - start + 1 },
    (_, i) => start + i,
  );
  const fmt = (v: number | null) => display(v, style.suffix);
  const delta = (v: number | null) => display(v, style.difference);
  const map = {
    ...scaleFor(
      all.ranked.map((r) => r.level!),
      style.suffix,
    ),
    format: fmt,
  };
  const list =
    tab === 2
      ? ranked.slice().sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0))
      : ranked;
  const entry =
    "/indicators?series=" + metric.code + "&country=" + selected.code;
  const label = style.relative ? "Change from " + base : "Value";
  function download() {
    const csv = [
      [
        "series",
        "source",
        "goal",
        "member",
        "report_year",
        "observation",
        "base_year",
        "baseline",
        "comparison",
        "value",
        "order",
        "continental_rank",
        "benchmark",
        "target",
        "gap",
        "updated",
      ],
      ...[...list, ...missing].map((r) => [
        metric.code,
        metric.provider,
        metric.goal,
        r.member.code,
        year,
        r.end,
        base < year ? base : null,
        r.start,
        style.relative ? "percent_change" : "observation",
        r.level,
        direction,
        r.rank,
        !all.comparable
          ? "none"
          : direction === "parity"
            ? "parity"
            : custom
              ? "scenario"
              : "median",
        all.benchmark,
        r.gap,
        data.updated,
      ]),
    ]
      .map((row) => row.join(","))
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = metric.code + "-" + year + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <div className="statHeading">
        <div>
          <small>
            Aspiration {goal.aspiration} · Goal {goal.id} · {goal.title}
          </small>
          <h2>{metric.name}</h2>
          <a
            className="interpretLink"
            href={resultURL(
              data,
              selected.code,
              year,
              base,
              visible.length === countries.length ? "" : selected.region,
              scenario,
            )}
          >
            Interpret this result →
          </a>
          <a href={entry}>
            {providers[metric.provider]} · {metric.code} ↗
          </a>{" "}
          · {data.origin} {data.updated?.slice(0, 10)} · {data.state}{" "}
          {data.unit && " · " + data.unit}
        </div>
        <button className="plain" onClick={download}>
          Download CSV
        </button>
      </div>
      {metric.context && (
        <p>
          Contextual indicator. This series alone cannot establish progress
          against the goal.
        </p>
      )}
      {style.relative && (
        <p>
          National currencies differ. The map uses percentage change from a
          positive baseline. The country history shows local currency (LCU).
        </p>
      )}
      <div className="statControls">
        <label>
          Report year
          <select
            value={year}
            onChange={(e) => {
              const n = +e.target.value;
              report(n);
              baseline(Math.max(start, Math.min(base, n - 1)));
            }}
          >
            {years
              .slice()
              .reverse()
              .map((y) => (
                <option key={y} value={y}>
                  {y}
                  {y === auto &&
                  all.rows.some((r) => values[r.member.code]?.[y] != null)
                    ? " · suggested"
                    : ""}
                </option>
              ))}
          </select>
        </label>
        <label>
          Base year
          <select
            disabled={year === start}
            value={base}
            onChange={(e) => baseline(+e.target.value)}
          >
            {year === start ? (
              <option value={start}>Unavailable</option>
            ) : (
              years
                .filter((y) => y < year)
                .map((y) => <option key={y}>{y}</option>)
            )}
          </select>
        </label>
        <label>
          Ranking order
          <select value={direction} disabled>
            <option value="context">{labels.context}</option>
            <option value="parity">{labels.parity}</option>
            <option value="higher">Highest first · minimum target</option>
            <option value="lower">Lowest first · maximum target</option>
          </select>
        </label>
        <label>
          Gap benchmark
          <select
            disabled={!adjustable || !all.comparable}
            value={
              !all.comparable
                ? "none"
                : !adjustable
                  ? "parity"
                  : custom
                    ? "custom"
                    : "median"
            }
            onChange={(e) => setCustom(e.target.value === "custom")}
          >
            {!all.comparable ? (
              <option value="none">Unavailable</option>
            ) : !adjustable ? (
              <option value="parity">Parity (1)</option>
            ) : null}
            <option value="median">Continental median</option>
            <option value="custom">Custom scenario</option>
          </select>
        </label>
        {custom && adjustable && all.comparable && (
          <label>
            Scenario target {style.suffix}
            <input
              type="number"
              step="any"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              aria-invalid={scenario === null}
            />
          </label>
        )}
      </div>
      {!all.comparable && (
        <p>
          {direction === "context"
            ? "Descriptive only. This indicator has no approved direction for comparison."
            : "At least two reporting members are needed."}{" "}
          No ranks or gaps are assigned.
        </p>
      )}
      {all.comparable && scenario === null && (
        <p role="status">Enter a numeric target to calculate gaps.</p>
      )}
      <div className="summaryline" role="status">
        <span>
          <b>
            {ranked.length} / {visible.length}
          </b>{" "}
          reporting
        </span>
        <span>
          <b>{fmt(all.median)}</b> continental median
        </span>
        <span>
          <b>
            {all.benchmark === null
              ? "—"
              : rows.filter((r) => r.gap !== null && r.gap > 0).length}
          </b>{" "}
          outside benchmark
        </span>
        <span>
          <b>{missing.length}</b> missing
        </span>
      </div>
      {!ranked.length && (
        <p>
          No comparable observations for this selection. Missing values stay
          unranked.
        </p>
      )}
      {tab === 0 ? (
        <div className="atlasgrid">
          <div>
            <AfricaMap
              selected={selected}
              choose={select}
              visible={visible}
              read={(id) => lookup.get(id) ?? null}
              measure={map}
              period={String(year)}
              projects={[]}
            />
            <p>
              Darker shades show larger values. Grey indicates missing data or a
              member outside the filter.
            </p>
          </div>
          <section className="panel statCountry">
            <small>Country dashboard · {selected.region}</small>
            <h3>{selected.name}</h3>
            {picker}
            <div className="level">
              <strong>{display(currentRow.end, style.raw)}</strong>
              <span>{year}</span>
            </div>
            <dl>
              <dt>{style.relative ? label : "Change since " + base}</dt>
              <dd>
                {style.relative
                  ? fmt(currentRow.level)
                  : delta(currentRow.change)}
              </dd>
              <dt>Continental rank</dt>
              <dd>
                {currentRow.rank === null
                  ? "Unranked"
                  : currentRow.rank + " / " + all.ranked.length}
              </dd>
              <dt>
                Gap to {all.benchmark === null ? "target" : fmt(all.benchmark)}
              </dt>
              <dd>{currentRow.gap === null ? "—" : delta(currentRow.gap)}</dd>
            </dl>
            <Trend
              history={values[selected.code] ?? {}}
              years={years.filter((y) => y <= year)}
              suffix={style.raw}
            />
            <p>
              <a
                href={
                  "/countries/" +
                  selected.code +
                  "?series=" +
                  metric.code +
                  "&year=" +
                  year
                }
              >
                Country profile ↗
              </a>
            </p>
          </section>
        </div>
      ) : (
        <section className="panel statTable">
          <h3>
            {tabs[tab]} · {year}
          </h3>
          <p>
            {!all.comparable ? (
              "Reporting members appear alphabetically."
            ) : (
              <>
                {tab === 2
                  ? "Largest gaps first. A zero gap means the benchmark is met."
                  : "Tied observations share rank. Missing observations follow ranked members."}{" "}
                All ranks use the {all.ranked.length} reporting AU members.
                Region filters preserve continental ranks.
              </>
            )}
          </p>
          <div
            className="scroll"
            role="region"
            aria-label={tabs[tab]}
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Rank</th>
                  <th>{label}</th>
                  <th>
                    Gap to{" "}
                    {all.benchmark === null ? "target" : fmt(all.benchmark)}
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...list, ...missing].map((r) => (
                  <tr
                    key={r.member.code}
                    className={selected === r.member ? "focusedRow" : ""}
                  >
                    <th scope="row">
                      <button
                        onClick={() => {
                          select(r.member.code);
                          show(0);
                        }}
                      >
                        {r.member.name}
                      </button>
                      <a
                        className="interpretLink"
                        aria-label={"Interpret " + r.member.name}
                        href={resultURL(
                          data,
                          r.member.code,
                          year,
                          base,
                          visible.length === countries.length
                            ? ""
                            : selected.region,
                          scenario,
                        )}
                      >
                        Interpret →
                      </a>
                    </th>
                    <td>{r.rank ?? "Unranked"}</td>
                    <td>{fmt(r.level)}</td>
                    <td>{r.gap === null ? "—" : delta(r.gap)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <details className="panel metadata">
        <summary>How to interpret these comparisons</summary>
        <p>
          The suggested year is the latest with at least half the series’ peak
          annual coverage. Each member contributes one observation. The median
          is unweighted. Gaps measure distance below a minimum or above a
          maximum in source units, with percentage gaps in percentage points
          (pp). A custom target is a scenario.
        </p>
        <p>
          The monitor sets the order by indicator. Parity uses absolute distance
          from 1. Larger totals can reflect population size. Neither rankings
          nor scenarios establish policy performance or change verified project
          scores.
        </p>
      </details>
    </>
  );
}
