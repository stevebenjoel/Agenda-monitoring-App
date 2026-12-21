import { useState } from "react";
import { countries, regions, seriesFor } from "./atlasData";
import { study, studyLines, type Study, type StudyData } from "./study";
import { type Catalog, useResource } from "./registryClient";
import { placeLabel } from "../research/briefing.mjs";
import { Reader } from "./ReadAloud";
import "./study.css";

export function studyCodes(place: string) {
  return place === "AFR" ? countries.map((c) => c.code) : seriesFor(place);
}
export function StudyResult({
  row,
  lang,
  claims,
}: {
  row: Study & { hash?: string };
  lang: string;
  claims?: string[];
}) {
  const lines = studyLines(row, lang);
  const title = placeLabel(row.place, lang) + " · " + row.name;
  return (
    <section className="studyResult">
      <h3 dir="auto">{title}</h3>
      <small>
        Agenda 2063 · {row.goal} {row.context ? " · Context" : ""}
      </small>
      {lines.map((line, i) => (
        <p key={i}>
          {claims?.includes(
            row.id +
              ":" +
              (i === 0
                ? "level"
                : i === 2 && row.change !== null
                  ? "change"
                  : "-"),
          ) ? (
            <strong>{line}</strong>
          ) : (
            line
          )}
        </p>
      ))}
      <Reader parts={[{ lang, text: [title, ...lines].join(". ") }]} />
      <p>
        <a href={row.url} target="_blank" rel="noreferrer">
          {row.publisher} · {row.code} ↗
        </a>{" "}
        · {row.updated} · {row.origin} · {row.state}
      </p>
      <details>
        <summary>Interpret this result</summary>
        <p>
          {row.level === null
            ? "No comparable observation for the selected period."
            : row.total === 1
              ? "The observation refers to this country only."
              : "The level is the unweighted median of members with data. It cannot describe each community."}{" "}
          {row.paired} of {row.total} have paired observations. Differences are
          descriptive. Check underlying service records before attributing a
          change to a project.
        </p>
        {row.hash && countries.some((c) => c.code === row.place) && (
          <a
            href={
              "/interpret?" +
              new URLSearchParams({
                series: row.code,
                country: row.place,
                base: String(row.points[0].year),
                year: String(row.points.at(-1)!.year),
                revision: row.hash,
              })
            }
          >
            Open Interpret Results →
          </a>
        )}
      </details>
      <details>
        <summary>Annual data and projection method</summary>
        <p>
          Regional and continental levels use the unweighted member median.
          Change uses paired members. The projection extends a linear trend one
          year from four to six consecutive annual levels through the report
          year with unchanged reporting members. The test error is the absolute
          difference when predicting the last observation from the earlier
          years. Missing data, an unstable cohort, ordinal status or an
          implausible result can prevent a projection. Projections never affect
          scores.
        </p>
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th>Level</th>
              <th>Coverage</th>
            </tr>
          </thead>
          <tbody>
            {row.points.map((p) => (
              <tr key={p.year}>
                <td>{p.year}</td>
                <td>
                  {p.level === null
                    ? "—"
                    : p.level.toLocaleString(lang, {
                        maximumSignificantDigits: 9,
                      }) + row.suffix}
                </td>
                <td>
                  {p.count}/{row.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
export default function StudyPanel({ lang = "en" }: { lang?: string }) {
  const [open, toggle] = useState(false);
  return (
    <details
      className="portalCard studyPanel"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>Indicator research and predictive analysis</summary>
      {open && <Explorer lang={lang} />}
    </details>
  );
}
function Explorer({ lang }: { lang: string }) {
  const catalog = useResource<Catalog>("/api/registry");
  const [code, select] = useState("SP.POP.TOTL"),
    [place, scope] = useState("AFR"),
    [year, period] = useState(2024),
    [base, baseline] = useState(2019);
  const data = useResource<StudyData>("/api/registry/" + code);
  const metric = catalog?.series.find((m) => m.code === code);
  const years = Array.from(
    { length: new Date().getUTCFullYear() - 1999 },
    (_, i) => 2000 + i,
  );
  const row =
    data && metric && study(metric, data, place, studyCodes(place), base, year);
  function download() {
    if (!row || !data) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            { ...row, revision: data.revision, summary: studyLines(row, lang) },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    a.download = code + "-" + place + "-" + year + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <div className="studyControls">
        <label>
          Research series
          <select value={code} onChange={(e) => select(e.target.value)}>
            {catalog?.series.map((m) => (
              <option key={m.code} value={m.code}>
                {m.name} · {m.code}
              </option>
            ))}
          </select>
        </label>
        <label>
          Research geography
          <select value={place} onChange={(e) => scope(e.target.value)}>
            {["AFR", ...regions, ...countries.map((c) => c.code)].map((p) => (
              <option key={p} value={p}>
                {placeLabel(p, lang)}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <select value={base} onChange={(e) => baseline(+e.target.value)}>
            {years
              .filter((y) => y <= year)
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
        </label>
        <label>
          Through
          <select
            value={year}
            onChange={(e) => {
              period(+e.target.value);
              baseline(Math.min(+e.target.value, base));
            }}
          >
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
      </div>
      {row ? (
        <>
          <StudyResult row={row} lang={lang} />
          <button className="plain" onClick={download}>
            Download research JSON
          </button>
        </>
      ) : (
        <p role="status">
          {catalog === null || data === null
            ? "Research data unavailable."
            : "Loading observations…"}
        </p>
      )}
    </>
  );
}
