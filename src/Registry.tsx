import { IndicatorRows } from "./IndicatorDirectory";
import { useState } from "react";
import { countries } from "./atlasData";
import "./registry.css";

import { useResource, providers, type Catalog } from "./registryClient";
import { describe, labels, type Series } from "./indicatorAnalysis";
import { resultURL } from "./interpretation";
const params = new URLSearchParams(location.search);
const format = new Intl.NumberFormat("en", { maximumSignificantDigits: 8 });
export default function Registry() {
  const catalog = useResource<Catalog>("/api/registry");
  const [query, search] = useState(""),
    [provider, source] = useState(""),
    [aspiration, theme] = useState(0),
    [goal, target] = useState(0),
    [code, choose] = useState(params.get("series") || "NY.GDP.PCAP.CD"),
    [member, focus] = useState(
      countries.find((c) => c.code === params.get("country"))?.code || "",
    ),
    [year, period] = useState(""),
    [available, restrict] = useState(false);
  const goals =
    catalog?.goals.filter((g) => !aspiration || g.aspiration === aspiration) ??
    [];
  const matches =
    catalog?.series
      .filter(
        (m) =>
          (!goal || m.goal === goal) &&
          goals.some((g) => g.id === m.goal) &&
          (!provider || m.provider === provider) &&
          (!available || m.sample) &&
          (m.name + " " + m.code)
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      )
      .sort(
        (a, b) =>
          Number(b.sample) - Number(a.sample) || a.name.localeCompare(b.name),
      ) ?? [];
  const metric = matches.find((m) => m.code === code) ?? matches[0];
  const data = useResource<Series>(
    metric ? "/api/registry/" + metric.code : "",
  );
  if (!catalog)
    return (
      <p role="status">
        {catalog === null
          ? "Registry unavailable. Please reload."
          : "Loading indicators…"}
      </p>
    );
  const g = goals.find((g) => g.id === metric?.goal);
  const years = Array.from(
    { length: new Date().getUTCFullYear() - catalog.start + 1 },
    (_, i) => String(new Date().getUTCFullYear() - i),
  );
  const rows = countries
    .filter((c) => !member || c.code === member)
    .flatMap((c) => {
      const values = data?.values[c.code] ?? {};
      const dates = year
        ? [year]
        : member
          ? years
          : [years.find((y) => values[Number(y)] != null) ?? ""];
      return dates.map((date) => ({
        country: c.name,
        iso: c.code,
        date,
        value: values[Number(date)],
      }));
    });
  const count = rows.filter((r) => r.value != null).length;
  function download() {
    const csv = [
      "series,provider,goal,country_iso3,year,value",
      ...rows.map((r) =>
        [
          metric.code,
          metric.provider,
          metric.goal,
          r.iso,
          r.date,
          r.value,
        ].join(","),
      ),
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = metric.code + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="registry">
      <h2>
        {member ? countries.find((c) => c.code === member)?.name + " · " : ""}
        All {catalog.series.length} indicators
      </h2>
      <p>
        {catalog.series.length} series · {catalog.themes.length} aspirations ·{" "}
        {catalog.goals.length} goals · {countries.length} AU members
      </p>
      <div className="panel controls">
        <label>
          Search by name or code
          <input
            type="search"
            placeholder="Try mortality or GDP"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label>
          Source
          <select value={provider} onChange={(e) => source(e.target.value)}>
            <option value="">All sources</option>
            {Object.entries(providers).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Aspiration
          <select
            value={aspiration}
            onChange={(e) => {
              theme(+e.target.value);
              target(0);
            }}
          >
            <option value={0}>All aspirations</option>
            {catalog.themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} · {t.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Goal
          <select value={goal} onChange={(e) => target(+e.target.value)}>
            <option value={0}>All goals</option>
            {goals.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} · {t.title}
              </option>
            ))}
          </select>
        </label>
        <label className="wide">
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => restrict(e.target.checked)}
          />{" "}
          Only series with a bundled snapshot
        </label>
        <label className="wide">
          Indicator · {matches.length} matches
          <select
            disabled={!metric}
            value={metric?.code ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            {matches.map((m) => (
              <option key={m.code} value={m.code}>
                {m.name} · {m.code}
              </option>
            ))}
          </select>
        </label>
        <label>
          Member state
          <select value={member} onChange={(e) => focus(e.target.value)}>
            <option value="">All members</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Year
          <select value={year} onChange={(e) => period(e.target.value)}>
            <option value="">
              {member ? "Annual history" : "Latest per member"}
            </option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        {metric && (
          <a className="wide" href="#observations">
            View observations for {metric.name} ↓
          </a>
        )}
      </div>
      {metric && (
        <IndicatorRows
          key={JSON.stringify([query, provider, aspiration, goal, available])}
          matches={matches}
          member={member}
          choose={(id) => {
            choose(id);
            document.getElementById("observations")?.focus();
          }}
        />
      )}
      {!metric ? (
        <p role="status">No matching indicators. Try widening the filters.</p>
      ) : (
        <section className="panel" id="observations" tabIndex={-1}>
          <p>
            Aspiration {g?.aspiration} · Goal {metric.goal} · {g?.title}
          </p>
          <h2>{metric.name}</h2>
          {data && (
            <a
              className="interpretLink"
              href={resultURL(data, member || "NGA", Number(year) || undefined)}
            >
              Interpret this result →
            </a>
          )}
          <p>
            <a
              href={
                "/indicators/" +
                metric.code +
                "?country=" +
                member +
                "&year=" +
                year
              }
            >
              Map and country dashboard
            </a>{" "}
            ·{" "}
            <a
              href={
                "/rankings?series=" +
                metric.code +
                "&country=" +
                member +
                "&year=" +
                year
              }
            >
              Continental rankings
            </a>{" "}
            ·{" "}
            <a
              href={
                "/opportunities?series=" +
                metric.code +
                "&country=" +
                member +
                "&year=" +
                year
              }
            >
              Development gaps
            </a>
          </p>
          <a
            href={
              metric.provider === "UN"
                ? "https://unstats.un.org/SDGAPI/v1/sdg/Series/Data?seriesCode=" +
                  metric.code
                : "https://data.worldbank.org/indicator/" + metric.code
            }
          >
            {providers[metric.provider]} · {metric.code} ↗
          </a>
          <p>
            {metric.context
              ? "Context only. This measure cannot establish progress against the goal."
              : "Editorial goal mapping. Values are source observations, not Agenda 2063 scores."}
          </p>
          {!data ? (
            <p role="status">
              {data === null
                ? "Data unavailable. Please reload."
                : "Loading observations…"}
            </p>
          ) : (
            <>
              <p role="status">
                {data.origin} {data.updated?.slice(0, 10)} · {data.state} ·{" "}
                {labels[describe(metric, data.unit).direction]}
                <span>
                  {" "}
                  · Check the observation year separately from the source
                  update. Provider figures may include estimates or revisions.
                </span>
                {data.unit ? " · " + data.unit : ""}
              </p>
              {data.method && (
                <p>
                  Refresh source · {data.method} · Released {data.release}
                </p>
              )}
              {data.nextRetry && (
                <p>
                  Retry after {new Date(data.nextRetry).toUTCString()} ·
                  Consecutive failures {data.attempts}. Earlier observations
                  remain available where recorded.
                </p>
              )}
              {count === 0 ? (
                <p>
                  No observations for this selection. Missing data is never
                  counted as zero.
                </p>
              ) : (
                <>
                  <div className="sectionline">
                    <strong>
                      {count} of {rows.length} {member ? "years" : "members"}{" "}
                      reporting
                    </strong>
                    <button onClick={download}>Download CSV</button>
                  </div>
                  {!year && !member && (
                    <p>
                      Latest reporting years vary. Select a year to compare like
                      periods.
                    </p>
                  )}
                  <table>
                    <caption>
                      {metric.code} · {member || "All members"}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Member</th>
                        <th scope="col">Year</th>
                        <th scope="col">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.iso + r.date}>
                          <th scope="row">{r.country}</th>
                          <td>{r.date || "—"}</td>
                          <td>
                            {r.value == null
                              ? "No data"
                              : format.format(r.value)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
