import { useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { countries, fmt, ramp, paint, type Country } from "./atlasData";
import "./atlas.css";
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
export function AfricaMap({
  selected,
  choose,
  visible,
  read,
  period,
  points = false,
  focused = true,
  projects,
  measure,
}: {
  selected: Country;
  choose: (code: string) => void;
  visible: Country[];
  read: (code: string) => number | null;
  period: string;
  points?: boolean;
  focused?: boolean;
  projects: string[];
  measure?: {
    scale: (v: number | null) => number | null;
    labels: string[];
    format: (v: number | null) => string;
  };
}) {
  const display =
    measure?.format ??
    ((n: number | null) =>
      points ? (n === null ? "Unranked" : n + "/100") : fmt(n));
  const scaled = (n: number | null) => (measure ? measure.scale(n) : n);
  const labels = measure?.labels ?? [
    points ? "<20" : "<20%",
    "20–<40",
    "40–<60",
    "60–<80",
    "80–100",
    "No data",
  ];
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
        <strong>{focused || hover ? current.name : "Select a country"}</strong>
        <small>
          {(focused || hover) && display(read(current.code)) + " · "}
          {period}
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
            v = read(c.code),
            highlight = (focused && c === selected) || hover === c;
          return (
            <path
              key={c.code}
              data-country={c.code}
              role="button"
              tabIndex={on ? 0 : -1}
              aria-disabled={!on}
              aria-label={c.name + " " + display(v)}
              aria-pressed={focused && selected === c}
              d={c.path}
              fillRule="evenodd"
              fill={on ? paint(scaled(v)) : "#e5ebe9"}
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
              fill={(scaled(read(c.code)) ?? 0) >= 60 ? "#fff" : "#153d33"}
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
              stroke={focused && selected === c ? "#e9a52f" : "white"}
              strokeWidth="2.5"
              fill={
                projects.includes(c.code)
                  ? "#183c32"
                  : paint(scaled(read(c.code)))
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
        {[...ramp, "#d9dedd"].map(
          (color, i) =>
            labels[i] && (
              <span key={color}>
                <i style={{ background: color }} />
                {labels[i]}
              </span>
            ),
        )}
      </div>
    </section>
  );
}
