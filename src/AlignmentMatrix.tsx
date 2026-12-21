import { useState } from "react";
import rules from "./mandates.json";
import { useResource, type Catalog } from "./registryClient";
import { mapping } from "./interpretation";
import { labels } from "./indicatorAnalysis";
import { countries } from "./atlasData";
export default function AlignmentMatrix() {
  const catalog = useResource<Catalog>("/api/registry");
  const [sector, set] = useState(""),
    [query, search] = useState(""),
    [country, select] = useState("NGA"),
    [institution, choose] = useState("");
  const plans = rules.plans.filter((p) => p.country === country);
  const entries = (catalog?.series ?? []).map((m) => ({ m, ...mapping(m) }));
  const filtered = entries.filter(
    (r) =>
      (!sector || sector === r.sector) &&
      [r.m.code, r.m.name, r.goal.title, r.status, r.publisher.name]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  return (
    <section className="insight" id="alignment">
      <small>Independent observatory · Crosswalk {rules.version}</small>
      <h2>National plan alignment</h2>
      <p>
        These are editorial links for research. No catalogue code is certified
        as an official AU indicator by this crosswalk. A Moonshot is a strategic
        ambition. Use a matching unit, population and period before comparing
        targets.
      </p>
      <div className="citizenBar">
        <label>
          Plan jurisdiction
          <select value={country} onChange={(e) => select(e.target.value)}>
            {countries.map((c) => (
              <option value={c.code} key={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Institutional scope
          <select value={institution} onChange={(e) => choose(e.target.value)}>
            <option value="">All types</option>
            {Object.entries(rules.institutions).map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {plans
        .filter((p) => !institution || p.type === institution)
        .map((p) => (
          <article key={p.code}>
            <a href={p.url}>
              {p.title} · p. {p.page}
            </a>
            <p>
              {p.office} · {p.baseline} → {p.target} {p.unit} by {p.year}.{" "}
              {p.note}
            </p>
            <a
              href={
                "/interpret?country=" +
                country +
                "&series=" +
                p.code +
                "&year=" +
                p.year
              }
            >
              Interpret this result →
            </a>
          </article>
        ))}
      {!plans.some((p) => !institution || p.type === institution) && (
        <p>
          No reviewed plan link for this selection. National coverage remains
          open.
        </p>
      )}
      <h2>Indicator evidence register</h2>
      <div className="citizenBar">
        <label>
          Development sector
          <select value={sector} onChange={(e) => set(e.target.value)}>
            <option value="">All sectors</option>
            {Object.keys(rules.sectors).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Search evidence register
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {catalog ? (
        <>
          <p>
            {filtered.length} of {entries.length} series ·{" "}
            {filtered.filter((r) => r.m.sample).length} with bundled
            observations. Check the source record for live coverage. No
            redistribution rights assumed.
          </p>
          <div className="register">
            {filtered.map(
              ({
                m,
                goal,
                theme,
                url,
                direction,
                publisher,
                status,
                sector,
              }) => (
                <details key={m.code}>
                  <summary>
                    {m.name} · {status}
                  </summary>
                  <p>
                    {m.code} · {sector} · {labels[direction]} ·{" "}
                    {m.sample ? "Bundled" : "No snapshot"}
                  </p>
                  <p>
                    Goal {goal.id} · {goal.title} · Aspiration {theme.id} ·
                    Moonshot {theme.id} · {theme.moonshot}
                  </p>
                  <p>
                    <a href={url}>{publisher.name}</a> ·{" "}
                    <a href={publisher.terms}>Review terms</a> ·{" "}
                    <a
                      href={
                        "/interpret?series=" + m.code + "&country=" + country
                      }
                    >
                      Inspect observation
                    </a>
                  </p>
                </details>
              ),
            )}
          </div>
        </>
      ) : (
        <p>{catalog === null ? "Registry unavailable" : "Loading registry…"}</p>
      )}
    </section>
  );
}
