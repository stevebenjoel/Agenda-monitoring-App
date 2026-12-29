import IndicatorField, {
  IndicatorLabel,
  type LinkInfo,
  type National,
} from "./IndicatorField";
import { useEffect, useState } from "react";
import { Release, type Publication } from "./Release";
import { api } from "../packages/shared/src/Portal";
import { countries } from "./atlasData";
type Goal = { id: number; title: string; aspiration: number };
type Reading = { actual: number; unit: string };
type Benchmark = {
  link?: LinkInfo;
  national?: National;
  contribution?: string;
  correction?: { original: number; primary: string; secondary: string };
  reading?: Reading;
  version: number;
  baseline: number;
  target: number;
  reference: string;
  goal: number;
  note: string;
  withdrawn?: boolean;
  institution?: { name: string; registry: string };
};
export type Indicator = {
  publication: Publication;
  field: string;
  period: string;
  id: string;
  revision: string;
  country: string;
  reading: Reading | null;
  stage?: string;
  confidence: number | null;
  goals: Goal[];
  blocked: string | null;
  implementer: string | null;
  benchmark: Benchmark | null;
  score: number | null;
};
type Summary = {
  title: string;
  period: string;
  score: number;
  projects: number;
  indicators: number;
};
type Project = {
  title: string;
  country: string;
  period: string;
  caseId: string;
  score: number;
  metrics: (Omit<Benchmark, "goal"> & {
    goal: Goal;
    reading: Reading;
    confidence: number;
    field: string;
    score: number;
    sources: { title: string; url: string }[];
  })[];
};
type Portfolio = {
  framework: string;
  withheld: number;
  projects: Project[];
  goals: Summary[];
  institutions: Summary[];
  aspirations: Summary[];
};
function Score({ score }: { score: number }) {
  return (
    <div className="targetScore">
      <progress aria-label="Progress toward target" max={100} value={score} />
      <strong>{score}/100</strong>
    </div>
  );
}
export function Indicators({
  items,
  review,
  save,
}: {
  items: Indicator[];
  review: boolean;
  save: (v: Record<string, unknown>) => void;
}) {
  return (
    <>
      <h3>Development indicators</h3>
      <p>
        Check actual delivery and a documented target for this period. Scores
        measure movement from baseline toward target. Released annual results
        can qualify for automatic nominations.
      </p>
      {!items.length && (
        <p>
          Assign reporting periods to beneficiary or output evidence to begin.
        </p>
      )}
      {items.map((c) => {
        const b = c.benchmark;
        const current = b && !b.withdrawn;
        const submit = {
          action: "newsImpact",
          id: c.id,
          revision: c.revision,
          version: b?.version || 0,
        };
        return (
          <article key={c.id}>
            <h4>
              {c.period} · {c.country} · {c.field}
            </h4>
            {c.reading && (
              <strong>
                {b?.correction && c.score !== null ? (
                  <>
                    {b.reading?.actual} {c.reading.unit} · corrected from{" "}
                    {c.reading.actual}
                  </>
                ) : (
                  <>
                    {c.reading.actual} {c.reading.unit}
                  </>
                )}
              </strong>
            )}{" "}
            {c.stage} · Confidence {c.confidence ?? "withheld"}
            {c.score !== null ? (
              <Score score={c.score} />
            ) : (
              <p className="reviewFlag">
                {c.blocked ||
                  (current
                    ? "Evidence changed. Review the benchmark again."
                    : "Awaiting a verified benchmark")}
              </p>
            )}
            {b?.link && (
              <p>
                <IndicatorLabel code={b.link.code} national={b.national} /> ·{" "}
                {b.contribution}
              </p>
            )}
            {b && (
              <p>
                Version {b.version} ·{" "}
                {b.withdrawn ? (
                  "Withdrawn"
                ) : (
                  <>
                    {b.baseline} to {b.target} · Goal {b.goal} ·{" "}
                    {b.institution?.name}{" "}
                    <a target="_blank" rel="noreferrer" href={b.reference}>
                      Target source
                    </a>
                  </>
                )}{" "}
                · {b.note}
              </p>
            )}
            {review && (
              <Release
                publication={c.publication}
                id={c.id}
                kind="Indicator"
                details={{ benchmark: b?.version, revision: c.revision }}
                eligible={c.score !== null}
                save={save}
              />
            )}
            {review && !c.blocked && c.reading && (
              <details>
                <summary>Verify delivery and target</summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    save({
                      ...submit,
                      baseline: Number(f.get("baseline")),
                      target: Number(f.get("target")),
                      goal: Number(f.get("goal")),
                      series: f.get("series"),
                      linkConfirmed: f.has("linkConfirmed"),
                      contribution: f.get("contribution"),
                      registry: f.get("registry"),
                      reference: f.get("reference"),
                      confirmed: f.has("confirmed"),
                      note: f.get("note"),
                    });
                  }}
                >
                  <div className="filters">
                    <label>
                      Baseline ({c.reading.unit})
                      <input
                        type="number"
                        step="any"
                        min={0}
                        required
                        name="baseline"
                      />
                    </label>
                    <label>
                      Period target ({c.reading.unit})
                      <input
                        type="number"
                        step="any"
                        min={0}
                        required
                        name="target"
                      />
                    </label>
                  </div>
                  <label>
                    Agenda 2063 goal
                    <select name="goal" required defaultValue="">
                      <option value="" disabled>
                        Confirm mapping
                      </option>
                      {c.goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.id} · {g.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <IndicatorField
                    key={b?.version ?? 0}
                    label="Registry alignment"
                    goals={c.goals.map((g) => g.id)}
                    initial={b?.link?.code}
                    benchmark
                    empty="Unlinked project measure"
                  />
                  {c.implementer ? (
                    <label>
                      Registry ID for {c.implementer} (optional)
                      <input name="registry" maxLength={120} />
                    </label>
                  ) : (
                    <p>
                      Institution attribution requires a single high-confidence
                      implementer.
                    </p>
                  )}
                  <label>
                    Baseline and target source
                    <input
                      type="url"
                      required
                      name="reference"
                      placeholder="https://"
                    />
                  </label>
                  <label>
                    Verification note
                    <textarea
                      name="note"
                      required
                      minLength={12}
                      maxLength={400}
                    />
                  </label>
                  <label>
                    <input type="checkbox" name="confirmed" required />I checked
                    actual delivery, matching units, period, location,
                    attribution and goal against primary records.
                  </label>
                  <button className="solid">Verify indicator</button>
                </form>
              </details>
            )}
            {review && current && (
              <details>
                <summary>Withdraw benchmark</summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save({
                      ...submit,
                      withdraw: true,
                      note: new FormData(e.currentTarget).get("note"),
                    });
                  }}
                >
                  <label>
                    Withdrawal reason
                    <textarea
                      name="note"
                      required
                      minLength={12}
                      maxLength={400}
                    />
                  </label>
                  <button className="plain">Confirm withdrawal</button>
                </form>
              </details>
            )}
          </article>
        );
      })}
    </>
  );
}
export function Development() {
  const [year, setYear] = useState(String(new Date().getUTCFullYear())),
    [country, setCountry] = useState(""),
    [series, pick] = useState(""),
    [rev, refresh] = useState(0),
    [data, set] = useState<Portfolio>(),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    set(undefined);
    fail("");
    if (!/^(19|20)\d{2}$/.test(year)) {
      fail("Enter a four-digit year from 1900 to 2099.");
      return;
    }
    api(
      "news?" +
        new URLSearchParams({ view: "progress", year, country, series }),
    )
      .then((v) => {
        if (active) set(v);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [country, year, rev, series]);
  return (
    <section className="portalCard library news projects evidenceDesk">
      <h2>Agenda 2063 progress</h2>
      <p>
        Internal project target attainment. Each project contributes equally
        within a period. These scores describe verified coverage, not national
        or official AU attainment.
      </p>
      <div className="filters">
        <label>
          Reporting year
          <input
            type="number"
            min={1900}
            max={2099}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </label>
        <label>
          Member state
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">All member states</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <IndicatorField
          label="Progress indicator"
          value={series}
          onChange={pick}
        />
        <button className="plain" onClick={() => refresh((n) => n + 1)}>
          Refresh progress
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p>Checking current evidence…</p>
      ) : (
        <>
          <p>
            {data.framework} · {data.withheld} benchmarks withheld
          </p>
          {!data.projects.length ? (
            <p>
              No current verified indicators. Open Project histories and choose
              Investigate evidence to verify a benchmark.
            </p>
          ) : (
            <>
              {(
                [
                  ["Agenda 2063 goals", data.goals],
                  ["Aspirations", data.aspirations],
                  ["Institutional performance", data.institutions],
                ] as const
              ).map(([title, list]) => (
                <section key={title}>
                  <h3>{title}</h3>
                  {!list.length && <p>No verified registry matches.</p>}
                  {list.map((r, i) => (
                    <article key={i}>
                      <strong>{r.title}</strong>
                      <p>
                        {r.period} · {r.projects} project(s) · {r.indicators}{" "}
                        indicator(s)
                      </p>
                      <Score score={r.score} />
                    </article>
                  ))}
                </section>
              ))}
              <h3>Project impact</h3>
              {data.projects.map((p) => (
                <article key={p.caseId + p.period}>
                  <h4>
                    {p.title} · {p.country} · {p.period}
                  </h4>
                  <Score score={p.score} />
                  {p.metrics.map((m) => (
                    <details key={m.field}>
                      <summary>
                        {m.field} · {m.reading.actual} {m.reading.unit} ·{" "}
                        {m.score}/100
                      </summary>
                      <p>
                        Baseline {m.baseline} · Target {m.target} · Confidence{" "}
                        {m.confidence}/100
                      </p>
                      <p>
                        Goal {m.goal.id} · {m.goal.title} ·{" "}
                        {m.institution?.name || "No registry attribution"}
                      </p>
                      <p>
                        Benchmark v{m.version} · {m.note}{" "}
                        {m.link && (
                          <IndicatorLabel
                            code={m.link.code}
                            national={m.national}
                          />
                        )}
                      </p>
                      <a href={m.reference} target="_blank" rel="noreferrer">
                        Target source
                      </a>
                      {m.sources.map((s) => (
                        <p key={s.url}>
                          <a href={s.url} target="_blank" rel="noreferrer">
                            {s.title}
                          </a>
                        </p>
                      ))}
                    </details>
                  ))}
                </article>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
