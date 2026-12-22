import { useState } from "react";
export type Source = {
  $id: string;
  agency: string;
  name: string;
  url: string;
  authority: string;
  country: string;
  metric: string;
  unit: string;
  year: number;
  amount: string;
  expires: string;
  state: string;
  revision: number;
};
export type Comparison = {
  source: string;
  revision: number;
  claim: string;
  observed: string;
  result: string;
  checked: string;
  snapshot: string;
};
type Save = (action: string, data: object) => void;
const active = (s: Source) =>
  s.state === "Reviewed" && Date.parse(s.expires) > Date.now();
export function Sources({
  sources,
  agencies,
  admin,
  save,
}: {
  sources: Source[];
  agencies: string[];
  admin: boolean;
  save: Save;
}) {
  const [provider, select] = useState("WDI");
  return (
    <details>
      <summary>
        Official observations · {sources.filter(active).length} current
      </summary>
      <p>
        Review the dataset licence and the original table. WDI and UN read the
        worker’s statistical registry. Other agencies require a manual
        observation. National records require a verified statistics office and
        same-host rights evidence. No external page is imported.
      </p>
      {sources.map((s) => (
        <div key={s.$id}>
          <p>
            <a href={s.url} target="_blank" rel="noreferrer">
              {s.agency} · {s.name}
            </a>{" "}
            · {s.country} {s.year} · {s.metric} ·{" "}
            {s.amount === "-" ? "Registry" : s.amount} {s.unit} ·{" "}
            {active(s)
              ? "Reviewed"
              : s.state === "Reviewed"
                ? "Expired"
                : s.state}{" "}
            · v{s.revision} ·{" "}
            <a href={s.authority} target="_blank" rel="noreferrer">
              Dataset rights
            </a>{" "}
            through the day before {s.expires.slice(0, 10)}
          </p>
          {admin && s.state === "Reviewed" && (
            <button
              className="plain"
              onClick={() =>
                save("newsRetire", { id: s.$id, revision: s.revision })
              }
            >
              Retire {s.name} · {s.country} {s.year}
            </button>
          )}
        </div>
      ))}
      {admin && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(
              "newsPrimary",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
          }}
        >
          <label>
            Official provider
            <select
              name="agency"
              value={provider}
              onChange={(e) => select(e.target.value)}
            >
              {agencies.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Dataset and table reference
            <input name="name" required maxLength={140} />
          </label>
          <label>
            Official dataset URL
            <input name="url" type="url" required maxLength={512} />
          </label>
          <label>
            Dataset rights URL
            <input name="authority" type="url" required maxLength={512} />
          </label>
          <label>
            Dataset permission expiry
            <input name="expires" type="date" required />
          </label>
          <label>
            AU country code
            <input
              name="country"
              placeholder="GHA"
              required
              pattern="[A-Z]{3}"
            />
          </label>
          <label>
            Reporting year
            <input name="year" type="number" min="2000" required />
          </label>
          <label>
            Registry indicator code
            <input name="metric" maxLength={32} required />
          </label>
          <label>
            Exact source unit
            <input name="unit" required maxLength={64} />
          </label>
          {!["UN", "WDI"].includes(provider) && (
            <label>
              Official value
              <input name="amount" required maxLength={48} />
            </label>
          )}
          <label>
            <input required type="checkbox" /> I checked primary ownership,
            rights for storage and comparison, the series definition, year and
            units.
          </label>
          <button className="plain">Register observation</button>
        </form>
      )}
    </details>
  );
}
export type Suggestion = {
  source: string;
  claims: string[];
  observed: string | null;
};
export function Compare({
  suggestions,
  sources,
  checks,
  job,
  year,
  country,
  save,
  research,
}: {
  sources: Source[];
  checks: Comparison[];
  suggestions: Suggestion[];
  job: string;
  year: string | null;
  country: string;
  save: Save;
  research: boolean;
}) {
  const candidates = sources.filter(
    (s) => active(s) && s.country === country && String(s.year) === year,
  );
  return (
    <details>
      <summary>Compare official evidence · {checks.length}</summary>
      <p>
        A numeric match cannot verify a project or change its score. Check
        indicator meaning, independent ownership and reporting scope.
      </p>
      {suggestions.map((a) => {
        const source = sources.find((s) => s.$id === a.source);
        return (
          <p key={a.source}>
            Suggested · {source?.name} · {source?.metric} · cited{" "}
            {a.claims.join(" / ")} {source?.unit} ·{" "}
            {a.observed === null
              ? "Observation unavailable"
              : "official " +
                a.observed +
                " " +
                source?.unit +
                (a.claims.includes(a.observed)
                  ? " · possible match"
                  : " · possible conflict")}
          </p>
        );
      })}
      {checks.map((c, i) => {
        const s = sources.find((s) => s.$id === c.source);
        return (
          <p key={i}>
            {s?.name} v{c.revision} · {c.result} at {c.checked} · cited{" "}
            {c.claim} · observed {c.observed} {s?.unit} · snapshot {c.snapshot}{" "}
            {(!s || !active(s) || s.revision !== c.revision) && " · historical"}
          </p>
        );
      })}
      {!candidates.length ? (
        <p>No reviewed observation for this country and explicit year.</p>
      ) : (
        research && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const s = candidates.find((v) => v.$id === f.get("source"));
              if (s)
                save("newsCompare", {
                  id: job,
                  source: s.$id,
                  revision: s.revision,
                  claim: f.get("claim"),
                });
            }}
          >
            <label>
              Reviewed observation
              <select name="source">
                {candidates.map((s) => (
                  <option key={s.$id} value={s.$id}>
                    {s.agency} · {s.name} · {s.metric} · {s.unit}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Cited value without unit
              <input name="claim" required maxLength={48} />
            </label>
            <label>
              <input type="checkbox" required /> I independently checked the
              same measure, scope, attribution, units and period against the
              citation.
            </label>
            <button className="plain">Compare cited value</button>
          </form>
        )
      )}
    </details>
  );
}
