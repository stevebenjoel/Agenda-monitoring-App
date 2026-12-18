import { useState } from "react";
import { metrics, nameOf } from "./atlasData";
import { useResource, type Catalog } from "./registryClient";
import { study, type StudyData, type Study } from "./study";
import { studyCodes } from "./StudyPanel";

export function useRegistrySelection(initial: string) {
  const catalog = useResource<Catalog>("/api/registry");
  const [code, select] = useState(initial);
  const archive = metrics.findIndex((m) => m.code === code);
  const metric = catalog?.series.find((m) => m.code === code);
  const data = useResource<StudyData>(
    archive < 0 && metric ? "/api/registry/" + code : "",
  );
  const picker = (
    <label>
      Indicator {catalog && <>· {catalog.series.length} available</>}
      <select
        aria-label="Indicator"
        disabled={!catalog}
        value={code}
        onChange={(e) => select(e.target.value)}
      >
        {!catalog && (
          <option value={code}>
            {catalog === null ? "Catalogue unavailable" : "Loading indicators…"}
          </option>
        )}
        {catalog?.series
          .slice()
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((m) => (
            <option key={m.code} value={m.code}>
              {m.name} · {m.code}
            </option>
          ))}
      </select>
      {!catalog && (
        <small role="status">
          {catalog === null
            ? "Indicator catalogue unavailable. Reload to retry."
            : "Loading all indicators…"}
        </small>
      )}
    </label>
  );
  function read(place: string, base: number, year: number) {
    return metric && data
      ? study(metric, data, place, studyCodes(place), base, year)
      : null;
  }
  return {
    code,
    select,
    picker,
    catalog,
    archive,
    read,
    revision: data?.revision,
    status:
      catalog === null || data === null || (catalog && !metric)
        ? "Indicator unavailable. Reload to retry."
        : "Loading observations…",
  };
}

export function Comparison({ rows }: { rows: Study[] }) {
  const first = rows[0];
  if (!first) return null;
  const format = (n: number | null, suffix: string) =>
    n === null
      ? "—"
      : n.toLocaleString("en", { maximumSignificantDigits: 9 }) + suffix;
  return (
    <>
      <h3>{first.name}</h3>
      <p>
        {first.code} · Goal {first.goal} · {first.unit} ·{" "}
        <a href={first.url} target="_blank" rel="noreferrer">
          {first.publisher} ↗
        </a>{" "}
        · {first.updated}
      </p>
      {rows.some((r) => r.blocked) && (
        <p>
          National currencies differ. Regional levels and changes are
          unavailable.
        </p>
      )}
      <div
        className="scroll"
        role="region"
        tabIndex={0}
        aria-label="Indicator comparison table"
        style={{ overflowX: "auto" }}
      >
        <table>
          <thead>
            <tr>
              <th>Geography</th>
              <th>{first.points.at(-1)?.year}</th>
              <th>Coverage</th>
              <th>Change since {first.points[0].year}</th>
              <th>Paired</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th>{nameOf(r.place)}</th>
                <td>{format(r.level, r.suffix)}</td>
                <td>
                  {r.count}/{r.total}
                </td>
                <td>{format(r.change, r.changeUnit)}</td>
                <td>{r.paired}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>
        Regional levels use reporting members’ medians. Changes use paired
        observations. A dash means no comparable data.
      </small>
    </>
  );
}
