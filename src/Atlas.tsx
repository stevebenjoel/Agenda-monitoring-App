import { useState } from "react";
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Download,
  Globe2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Table2,
  Target,
} from "lucide-react";
import {
  countries,
  years,
  regions,
  metrics,
  value,
  median,
  summarize,
  seriesFor,
  nameOf,
  fmt,
  delta,
  ramp,
  paint,
  type Country,
} from "./atlasData";
import type { Intelligence } from "./Intelligence";
import "./atlas.css";
const tabs = ["Map", "Countries", "Compare", "Development gaps"];
const colors = ["#075944", "#b46b12", "#466db1", "#955282", "#637227"];
const islands = ["CPV", "STP", "SYC", "MUS", "COM"];
const large = [
  "DZA",
  "LBY",
  "EGY",
  "MRT",
  "MLI",
  "NER",
  "TCD",
  "SDN",
  "ETH",
  "NGA",
  "COD",
  "AGO",
  "TZA",
  "NAM",
  "BWA",
  "ZAF",
  "KEN",
  "ZMB",
  "MDG",
  "SSD",
  "CAF",
  "MAR",
];
function Trend({
  ids,
  metric,
  end,
}: {
  ids: string[];
  metric: number;
  end: number;
}) {
  const span = years.filter((y) => y <= end);
  const x = (i: number) => 32 + (i * 402) / (span.length - 1);
  const y = (n: number) => 12 + 1.46 * (100 - n);
  return (
    <>
      <svg
        className="trend"
        viewBox="0 0 452 187"
        role="img"
        aria-label={
          "Percentage trend from 2015 to " +
          end +
          ". Values available in table."
        }
      >
        {[0, 25, 50, 75, 100].map((n) => (
          <g key={n}>
            <text x={0} y={y(n) + 4}>
              {n}
            </text>
            <line x1={32} x2={434} y1={y(n)} y2={y(n)} stroke="#dae4df" />
          </g>
        ))}
        {span.map((year, i) => (
          <text key={year} x={x(i)} y={179} textAnchor="middle">
            {year}
          </text>
        ))}
        {ids.map((id, k) => {
          const codes = seriesFor(id);
          const pts = span.map((yr) =>
            median(codes.flatMap((c) => value(c, metric, yr) ?? [])),
          );
          return (
            <g key={id}>
              {pts.map((v, i) =>
                v === null ? null : (
                  <g key={i}>
                    {i > 0 && pts[i - 1] != null && (
                      <line
                        x1={x(i - 1)}
                        x2={x(i)}
                        y1={y(pts[i - 1]!)}
                        y2={y(v)}
                        stroke={colors[k]}
                        strokeWidth="2.5"
                      />
                    )}
                    <circle cx={x(i)} cy={y(v)} r={3} fill={colors[k]}>
                      <title>
                        {nameOf(id)} · {span[i]} · {fmt(v)}
                      </title>
                    </circle>
                  </g>
                ),
              )}
            </g>
          );
        })}
      </svg>
      <details>
        <summary>Annual values and coverage</summary>
        <div
          className="scroll"
          role="region"
          tabIndex={0}
          aria-label="Annual indicator values"
        >
          <table>
            <thead>
              <tr>
                <th>Year</th>
                {ids.map((id) => (
                  <th key={id}>{nameOf(id)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {span.map((yr) => (
                <tr key={yr}>
                  <td>{yr}</td>
                  {ids.map((id) => {
                    const codes = seriesFor(id),
                      r = summarize(codes, metric, yr, 2015, 100);
                    return (
                      <td key={id}>
                        {fmt(r.level)}
                        {codes.length > 1 &&
                          " (" + r.count + "/" + codes.length + ")"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
function MapView({
  selected,
  choose,
  visible,
  metric,
  year,
  projects,
}: {
  selected: Country;
  choose: (code: string) => void;
  visible: Country[];
  metric: number;
  year: number;
  projects: string[];
}) {
  const [zoom, scale] = useState(1),
    [hover, point] = useState<Country>();
  const [pan, shift] = useState([0, 0]);
  const w = 770 / zoom,
    h = 624 / zoom;
  const left = Math.max(0, Math.min(770 - w, selected.x - w / 2 + pan[0])),
    top = Math.max(0, Math.min(624 - h, selected.y - h / 2 + pan[1]));
  function zoomTo(n: number) {
    scale(n);
    shift([0, 0]);
  }
  function pick(c: Country) {
    choose(c.code);
    shift([0, 0]);
    point(undefined);
  }
  const markers = countries.filter(
    (c) =>
      visible.includes(c) &&
      (islands.includes(c.code) || projects.includes(c.code)),
  );
  const current = hover ?? selected;
  return (
    <section className="panel mapBox">
      <div className="maptools">
        <button
          aria-label="Zoom in"
          disabled={zoom >= 4}
          onClick={() => zoomTo(zoom * 2)}
        >
          <Plus />
        </button>
        <button
          aria-label="Zoom out"
          disabled={zoom === 1}
          onClick={() => zoomTo(zoom / 2)}
        >
          <Minus />
        </button>
        <button aria-label="Reset map" onClick={() => zoomTo(1)}>
          <RotateCcw />
        </button>
      </div>
      <div className="readout">
        <strong>{current.name}</strong>
        <small>
          {fmt(value(current.code, metric, year))} · {year}
        </small>
      </div>
      <svg
        className="continent"
        viewBox={[left, top, w, h].join(" ")}
        aria-label="Africa indicator map. Select a country or use the country menu."
        onMouseLeave={() => point(undefined)}
      >
        <defs>
          <pattern
            id="grid"
            width={40}
            height={40}
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M40 0H0V40"
              fill="none"
              stroke="#d9e7e5"
              strokeWidth=".9"
            />
          </pattern>
        </defs>
        <rect width={770} height={624} fill="url(#grid)" />
        {[...countries.filter((c) => c !== selected), selected].map((c) => {
          const on = visible.includes(c),
            v = value(c.code, metric, year),
            highlight = c === selected || hover === c;
          return (
            <path
              key={c.code}
              data-country={c.code}
              role="button"
              tabIndex={on ? 0 : -1}
              aria-disabled={!on}
              aria-label={c.name + " " + fmt(v)}
              aria-pressed={selected === c}
              d={c.path}
              fillRule="evenodd"
              fill={on ? paint(v) : "#e5ebe9"}
              stroke={highlight ? "#efae2f" : "#fff"}
              strokeWidth={(highlight ? 3.6 : 1.3) / Math.sqrt(zoom)}
              onClick={() => on && pick(c)}
              onFocus={() => on && point(c)}
              onBlur={() => point(undefined)}
              onMouseEnter={() => point(on ? c : undefined)}
              onKeyDown={(e) => {
                if (on && ["Enter", " "].includes(e.key)) {
                  e.preventDefault();
                  pick(c);
                }
              }}
            />
          );
        })}
        {visible
          .filter((c) => large.includes(c.code) && !projects.includes(c.code))
          .map((c) => (
            <text
              key={c.code}
              x={c.x}
              y={c.y + 3}
              textAnchor="middle"
              fontSize={11 / Math.sqrt(zoom)}
              fontWeight="600"
              pointerEvents="none"
              fill={
                (value(c.code, metric, year) ?? 0) >= 60 ? "#fff" : "#153d33"
              }
            >
              {c.code}
            </text>
          ))}
        {markers.map((c) => (
          <g
            key={c.code}
            onClick={() => pick(c)}
            onMouseEnter={() => point(c)}
            transform={
              "translate(" +
              c.x +
              " " +
              c.y +
              ") scale(" +
              1 / Math.sqrt(zoom) +
              ")"
            }
            style={{ cursor: "pointer" }}
          >
            <circle
              r={projects.includes(c.code) ? 12 : 6}
              stroke={selected === c ? "#e9a52f" : "white"}
              strokeWidth="2.5"
              fill={
                projects.includes(c.code)
                  ? "#183c32"
                  : paint(value(c.code, metric, year))
              }
            />
            {projects.includes(c.code) ? (
              <text textAnchor="middle" y="4" fontSize="12" fill="white">
                {projects.filter((id) => id === c.code).length}
              </text>
            ) : (
              <text x={9} y={4} fontSize={11} fill="#284b41">
                {c.code}
              </text>
            )}
          </g>
        ))}
      </svg>
      {zoom > 1 && (
        <div className="pan">
          {["West", "North", "South", "East"].map((name, i) => (
            <button
              key={name}
              onClick={() =>
                shift([
                  left + w / 2 - selected.x + ([-1, 0, 0, 1][i] * w) / 3,
                  top + h / 2 - selected.y + ([0, -1, 1, 0][i] * h) / 3,
                ])
              }
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="legend">
        {[...ramp, "#d9dedd"].map((color, i) => (
          <span key={color}>
            <i style={{ background: color }} />
            {["<20%", "20–<40", "40–<60", "60–<80", "80–100", "No data"][i]}
          </span>
        ))}
      </div>
    </section>
  );
}
export default function Atlas({
  data: local,
  initial = "NGA",
  initialMetric = 0,
  initialTab = 0,
}: {
  data?: Intelligence;
  initial?: string;
  initialMetric?: number;
  initialTab?: number;
}) {
  const data = local ?? {
    projects: [],
    institutions: [],
    edges: [],
    versions: [],
  };
  const [tab, show] = useState(initialTab),
    [metric, setMetric] = useState(initialMetric),
    [year, setYear] = useState(2024),
    [base, setBase] = useState(2019),
    [goal, setGoal] = useState(100);
  const [code, select] = useState(initial),
    [region, group] = useState(""),
    [lookup, search] = useState(""),
    [compare, replace] = useState(["NGA", "GHA", "KEN"]),
    [overlay, setOverlay] = useState(false),
    [stage, status] = useState(""),
    [topic, sector] = useState("");
  const selected = countries.find((c) => c.code === code)!;
  const source = metrics[metric];
  const visible = countries.filter((c) => !region || c.region === region);
  const rows = visible.map((c) => ({
    ...c,
    ...summarize([c.code], metric, year, base, goal),
  }));
  const summary = summarize(
    visible.map((c) => c.code),
    metric,
    year,
    base,
    goal,
  );
  const single = summarize([code], metric, year, base, goal);
  const projects = data.projects.filter((p) => p.country === code);
  const orgs = data.institutions.filter((o) => o.country === code);
  const [profile, expand] = useState(false);
  const matches = rows.filter((c) =>
    (c.name + " " + c.code + " " + c.region)
      .toLowerCase()
      .includes(lookup.trim().toLowerCase()),
  );
  const markers = overlay
    ? data.projects
        .filter(
          (p) =>
            (!stage || p.stages.includes(stage)) &&
            (!topic || p.topic === topic),
        )
        .map((p) => p.country)
    : [];
  function choose(id: string) {
    select(id);
    expand(false);
  }
  function go(i: number) {
    show(i);
    search("");
    expand(false);
  }
  function inspect(id: string) {
    choose(id);
    search("");
    show(0);
    expand(true);
    window.scrollTo(0, 0);
  }
  function exportRows() {
    const list = tab === 2 ? compare : matches.map((c) => c.code);
    const csv = [
      [
        "Geography",
        "Code or region",
        "Indicator",
        "Year",
        "Population percent",
        "Reporting",
        "Members",
        "Base year",
        "Paired geographies",
        "Change pp",
        "Scenario percent",
        "Shortfall pp",
        "WDI updated",
        "Source",
        "Originator",
        "License",
      ],
      ...list.map((id) => {
        const codes = seriesFor(id),
          r = summarize(codes, metric, year, base, goal);
        return [
          nameOf(id),
          id,
          source.code,
          year,
          r.level,
          r.count,
          codes.length,
          base,
          r.paired,
          r.change,
          goal,
          r.gap,
          source.updated,
          source.url,
          source.publisher,
          "CC BY 4.0",
        ];
      }),
    ]
      .map((line) =>
        line
          .map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"')
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "atlas-" + source.code + "-" + year + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const control = (
    <select
      aria-label="Choose country"
      value={code}
      onChange={(e) => choose(e.target.value)}
    >
      {visible.map((c) => (
        <option value={c.code} key={c.code}>
          {c.name}
        </option>
      ))}
    </select>
  );
  const profileBody = (
    <section className="panel country">
      <div className="bar">
        <span className="eyebrow">
          <MapPin size={14} />
          {selected.region} · {code}
        </span>
        <button className="link" onClick={() => expand(!profile)}>
          {profile ? "Back to map" : "Full profile"} <ArrowUpRight />
        </button>
      </div>
      {control}
      <small>Joined OAU / AU · {selected.joined}</small>
      <div className="level">
        <strong>{fmt(single.level)}</strong>
        <span>
          {source.name} · {year}
          <small>
            {single.change === null
              ? "Change unavailable"
              : delta(single.change) + " since " + base}
          </small>
        </span>
      </div>
      <Trend ids={[code]} metric={metric} end={year} />
      <h3>Population indicators · {year}</h3>
      {metrics.map((m, i) => {
        const v = value(code, i, year);
        return (
          <button
            className="indicator"
            key={m.code}
            onClick={() => setMetric(i)}
          >
            <span>
              {m.name}
              <b>{fmt(v)}</b>
            </span>
            <span className="track">
              {v != null && <i style={{ width: v + "%" }} />}
            </span>
          </button>
        );
      })}
      <p>
        Shortfall to {goal}% ·{" "}
        <strong>
          {single.gap === null ? "Unknown" : single.gap.toFixed(1) + " pp"}
        </strong>
      </p>
      <button
        className="link"
        onClick={() => {
          if (!compare.includes(code)) replace([code, ...compare.slice(0, 4)]);
          go(2);
        }}
      >
        Compare {selected.name} <ArrowUpRight />
      </button>
    </section>
  );
  function gapNote(c: (typeof rows)[number]) {
    return (
      <details key={c.code}>
        <summary>
          {c.name} ·{" "}
          {c.gap === null
            ? "Missing observation"
            : c.gap.toFixed(1) + " pp shortfall"}
        </summary>
        <p>
          {c.level === null
            ? "Check reporting availability, country definitions and release dates before drawing conclusions."
            : source.question}
        </p>
        {c.level !== null && <p>{source.action}</p>}
        <small>
          {fmt(c.level)} in {year} · {delta(c.change)} change from {base} ·{" "}
          {source.code}
        </small>
        <button className="link" onClick={() => inspect(c.code)}>
          View country profile ↗
        </button>
      </details>
    );
  }
  return (
    <div className="atlas">
      <div className="atlasnav">
        {tabs.map((t, i) => {
          const Icon = [Globe2, Table2, ChartNoAxesCombined, Target][i];
          return (
            <button key={t} aria-pressed={tab === i} onClick={() => go(i)}>
              <Icon size={17} />
              {t}
            </button>
          );
        })}
        <button onClick={exportRows}>
          <Download size={16} />
          CSV
        </button>
      </div>
      <div className="filters">
        <label>
          Indicator
          <select
            aria-label="Indicator"
            value={metric}
            onChange={(e) => setMetric(+e.target.value)}
          >
            {metrics.map((m, i) => (
              <option key={m.code} value={i}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        {tab !== 2 && (
          <label>
            AU region
            <select
              value={region}
              onChange={(e) => {
                group(e.target.value);
                if (e.target.value && selected.region !== e.target.value)
                  choose(seriesFor(e.target.value)[0]);
              }}
            >
              <option value="">All regions</option>
              {regions.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Base year
          <select value={base} onChange={(e) => setBase(+e.target.value)}>
            {years
              .filter((y) => y < year)
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
        </label>
        <label>
          Report year
          <select
            value={year}
            onChange={(e) => {
              setYear(+e.target.value);
              setBase(Math.min(base, +e.target.value - 1));
            }}
          >
            {years.slice(1).map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          Scenario
          <select value={goal} onChange={(e) => setGoal(+e.target.value)}>
            {[50, 60, 70, 75, 80, 85, 90, 95, 100].map((x) => (
              <option key={x} value={x}>
                {x}%
              </option>
            ))}
          </select>
        </label>
      </div>
      {tab !== 2 && (
        <div className="summaryline">
          <span>
            <b>
              {summary.count} / {visible.length}
            </b>{" "}
            reporting
          </span>
          <span>
            <b>{fmt(summary.level)}</b> country median
          </span>
          <span>
            <b>{summary.below}</b> below scenario
          </span>
          <span>
            <b>{visible.length - summary.count}</b> missing
          </span>
        </div>
      )}
      {tab === 0 && (
        <div className="atlasgrid">
          {!profile && (
            <div>
              <MapView
                selected={selected}
                choose={choose}
                visible={visible}
                year={year}
                metric={metric}
                projects={markers}
              />
              {local && (
                <section className="panel overlay">
                  <label>
                    <input
                      type="checkbox"
                      checked={overlay}
                      onChange={(e) => setOverlay(e.target.checked)}
                    />{" "}
                    Show synthetic projects · all dates
                  </label>
                  {overlay && (
                    <>
                      <p>
                        Counts by member, placed at label points. Independent of
                        the statistical year.
                      </p>
                      <div className="filters">
                        <select
                          aria-label="Project sector"
                          value={topic}
                          onChange={(e) => sector(e.target.value)}
                        >
                          <option value="">All topics</option>
                          {[...new Set(data.projects.map((p) => p.topic))].map(
                            (t) => (
                              <option key={t}>{t}</option>
                            ),
                          )}
                        </select>
                        <select
                          aria-label="Project status"
                          value={stage}
                          onChange={(e) => status(e.target.value)}
                        >
                          <option value="">All stages</option>
                          {[
                            ...new Set(data.projects.flatMap((p) => p.stages)),
                          ].map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </section>
              )}
            </div>
          )}
          {profileBody}
          {profile && (
            <section className="panel">
              <h2>Country dashboard</h2>
              <p>
                {selected.name} ·{" "}
                {metrics.filter((_, i) => value(code, i, year) != null).length}{" "}
                of 3 indicators available for {year}
              </p>
              <h3>Research priorities</h3>
              {gapNote(rows.find((r) => r.code === code)!)}
              <h3>Regional context</h3>
              <p>
                {selected.region} ·{" "}
                {fmt(
                  summarize(
                    seriesFor(selected.region),
                    metric,
                    year,
                    base,
                    goal,
                  ).level,
                )}{" "}
                country median
              </p>
              {local && (
                <>
                  <h3>Local research · synthetic, all dates</h3>
                  <p>
                    {local
                      ? orgs.length +
                        " institutions · " +
                        projects.length +
                        " projects"
                      : "Local worker unavailable"}
                  </p>
                </>
              )}
              {projects.map((p) => (
                <details key={p.id}>
                  <summary>
                    {p.name} ·{" "}
                    {p.conflict ? "Conflicting reports" : p.stages.join(", ")}
                  </summary>
                  <p>{p.topic}</p>
                  {data.edges
                    .filter((e) => e.to === p.id && e.from.startsWith("org:"))
                    .map((e) => (
                      <p key={e.hash + e.row}>
                        {orgs.find((o) => o.id === e.from)?.name} · {e.relation}
                        <small>
                          {data.versions.find((v) => v.hash === e.hash)?.title}{" "}
                          · Row {e.row} · {e.date}
                        </small>
                      </p>
                    ))}
                </details>
              ))}
              <p>
                National plans, funding and official country targets have not
                been imported. Local examples cannot explain statistical
                changes.
              </p>
            </section>
          )}
        </div>
      )}
      {tab === 1 && (
        <section className="panel">
          <div className="bar">
            <h2>Country directory</h2>
            <input
              placeholder="Search members…"
              aria-label="Search members"
              value={lookup}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div
            className="scroll"
            role="region"
            tabIndex={0}
            aria-label="Member indicator table"
          >
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Region</th>
                  <th>{base}</th>
                  <th>{year}</th>
                  <th>Change</th>
                  <th>Shortfall</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((c) => (
                  <tr key={c.code}>
                    <td>
                      <button className="link" onClick={() => inspect(c.code)}>
                        {c.name}
                      </button>
                    </td>
                    <td>{c.region}</td>
                    <td>{fmt(value(c.code, metric, base))}</td>
                    <td>{fmt(c.level)}</td>
                    <td>{delta(c.change)}</td>
                    <td>
                      {c.gap == null ? "Unknown" : c.gap.toFixed(1) + " pp"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!matches.length && <p>No matches.</p>}
        </section>
      )}
      {tab === 2 && (
        <section className="panel compare">
          <h2>Compare up to five countries or regions</h2>
          <div className="chips">
            {compare.map((id, i) => (
              <button
                key={id}
                style={{ borderLeft: "4px solid " + colors[i] }}
                disabled={compare.length === 1}
                aria-label={"Remove " + nameOf(id)}
                onClick={() => replace(compare.filter((x) => x !== id))}
              >
                {nameOf(id)} ×
              </button>
            ))}
            <select
              aria-label="Add comparison"
              disabled={compare.length >= 5}
              value=""
              onChange={(e) => replace([...compare, e.target.value])}
            >
              <option disabled value="">
                Add comparison
              </option>
              {[...regions, ...countries.map((c) => c.code)]
                .filter((id) => !compare.includes(id))
                .map((id) => (
                  <option key={id} value={id}>
                    {nameOf(id)}
                  </option>
                ))}
            </select>
          </div>
          <Trend ids={compare} metric={metric} end={year} />
          <div
            className="scroll"
            role="region"
            tabIndex={0}
            aria-label="Country comparison table"
          >
            <table>
              <thead>
                <tr>
                  <th>Geography</th>
                  <th>{year}</th>
                  <th>Coverage</th>
                  <th>Change since {base}</th>
                  <th>Paired</th>
                  <th>Shortfall</th>
                </tr>
              </thead>
              <tbody>
                {compare.map((id) => {
                  const codes = seriesFor(id),
                    r = summarize(codes, metric, year, base, goal);
                  return (
                    <tr key={id}>
                      <td>{nameOf(id)}</td>
                      <td>{fmt(r.level)}</td>
                      <td>
                        {r.count}/{codes.length}
                      </td>
                      <td>{delta(r.change)}</td>
                      <td>{r.paired}</td>
                      <td>
                        {r.gap == null ? "Unknown" : r.gap.toFixed(1) + " pp"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {tab === 3 && (
        <section className="panel gaps">
          <h2>Shortfalls and missing observations</h2>
          <p>
            Scenario · {goal}% of the population. Research questions are prompts
            for investigation, not findings about causes.
          </p>
          <div className="gapSummary">
            {["Improving", "Unchanged", "Declining", "No baseline"].map(
              (title, i) => (
                <div key={title}>
                  <strong>
                    {
                      rows.filter(
                        (r) =>
                          r.gap !== null &&
                          r.gap > 0 &&
                          (r.change === null
                            ? 3
                            : r.change > 0
                              ? 0
                              : r.change === 0
                                ? 1
                                : 2) === i,
                      ).length
                    }
                  </strong>
                  {title}
                </div>
              ),
            )}
          </div>
          <small>
            Change in reported coverage since {base} among members below the
            scenario in {year}. No interpolation.
          </small>
          <h3>Below benchmark</h3>
          {rows
            .filter((c) => c.gap !== null && c.gap > 0)
            .sort((a, b) => b.gap! - a.gap!)
            .map(gapNote)}
          {!summary.below && <p>No reported shortfalls.</p>}
          <h3>Missing data</h3>
          {rows.filter((c) => c.gap === null).map(gapNote)}
          {summary.count === rows.length && (
            <p>All members in this selection report a value.</p>
          )}
        </section>
      )}
      <section className="panel metadata">
        <h3>{source.name} · % of population</h3>
        <p>{source.definition}</p>
        <p>
          <a target="_blank" rel="noreferrer" href={source.url}>
            {source.code} · World Development Indicators
          </a>{" "}
          · {source.publisher} · Updated {source.updated} ·{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
          . Offline extract, rounded for display.
        </p>
        <p>
          Regional levels are unweighted national medians. Change is the median
          of paired country differences in percentage points (pp). Coverage
          varies by year. Shortfall is the positive difference from a
          user-selected scenario, never an official AU target. Missing
          observations are excluded.
        </p>
        <p>
          <a
            href="https://au.int/en/member_states/countryprofiles2"
            target="_blank"
            rel="noreferrer"
          >
            AU membership
          </a>{" "}
          ·{" "}
          <a
            href="https://www.naturalearthdata.com/about/terms-of-use/"
            target="_blank"
            rel="noreferrer"
          >
            Natural Earth 1:50m
          </a>{" "}
          v5.1.2. Boundaries are illustrative and imply no position on disputed
          sovereignty. Statistical areas may differ from AU jurisdictions.
        </p>
      </section>
    </div>
  );
}
