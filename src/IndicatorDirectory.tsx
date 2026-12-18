import { useState } from "react";
import { providers, type Catalog } from "./registryClient";
import "./indicatorDirectory.css";

type SeriesList = Catalog["series"];
type Country = { code: string; name: string };

export function CountryPicker({
  country,
  series,
  code,
  pick,
}: {
  country: Country;
  series: SeriesList;
  code: string;
  pick: (code: string) => void;
}) {
  return (
    <div className="countryPicker">
      <label>
        {country.name} · All {series.length} indicators
        <select
          aria-label={country.name + " indicator catalogue"}
          value={code}
          onChange={(e) => pick(e.target.value)}
        >
          {series.map((m) => (
            <option key={m.code} value={m.code}>
              {m.name} · {m.code}
            </option>
          ))}
        </select>
      </label>
      <a href={"/indicators?country=" + country.code + "&series=" + code}>
        Browse all {series.length} indicators for {country.name} →
      </a>
    </div>
  );
}

export function IndicatorDirectory({
  series,
  country,
}: {
  series: SeriesList;
  country?: Country;
}) {
  const [query, search] = useState("");
  const term = query.trim().toLowerCase();
  const matches = series
    .filter((m) => (m.name + " " + m.code).toLowerCase().includes(term))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section className="directory">
      <h3>
        {country ? country.name + " · " : ""}All {series.length} development
        indicators
      </h3>
      <p>
        Choose an indicator to see{" "}
        {country
          ? "annual observations for " + country.name
          : "the latest figures for each AU member"}
        . Coverage varies by country and year.
      </p>
      <label>
        Find an indicator
        <input
          type="search"
          placeholder="Search by name or code"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <IndicatorRows
        key={term}
        matches={matches}
        member={country?.code ?? ""}
      />
    </section>
  );
}

export function IndicatorRows({
  matches,
  member,
  choose,
}: {
  matches: SeriesList;
  member: string;
  choose?: (code: string) => void;
}) {
  const [start, move] = useState(0);
  const size = 9;
  return (
    <div className="directoryRows">
      <div className="directoryPages">
        <strong role="status">
          {matches.length
            ? start +
              1 +
              "–" +
              Math.min(start + size, matches.length) +
              " of " +
              matches.length +
              " indicators"
            : "No matching indicators"}
        </strong>
        <button disabled={!start} onClick={() => move(start - size)}>
          Previous
        </button>
        <button
          disabled={start + size >= matches.length}
          onClick={() => move(start + size)}
        >
          Next
        </button>
      </div>
      <div className="directoryGrid">
        {matches.slice(start, start + size).map((m) => {
          const content = (
            <>
              <small>
                Goal {m.goal} · {providers[m.provider]}
              </small>
              <strong>{m.name}</strong>
              <small>{m.code} ↗</small>
            </>
          );
          return choose ? (
            <button key={m.code} onClick={() => choose(m.code)}>
              {content}
            </button>
          ) : (
            <a
              key={m.code}
              href={
                "/indicators?series=" +
                m.code +
                (member ? "&country=" + member : "")
              }
            >
              {content}
            </a>
          );
        })}
      </div>
    </div>
  );
}
