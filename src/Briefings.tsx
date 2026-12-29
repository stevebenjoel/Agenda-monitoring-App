import StudyPanel from "./StudyPanel";
import { useEffect, useState } from "react";
import { api, type Run } from "../packages/shared/src/Portal";
import { countries } from "./atlasData";
import framework from "./publicFramework.json" with { type: "json" };
import { periods } from "./continentalData";
type Scope = {
  period: string;
  country: string;
  institution: string;
  goal: number;
};
type Watch = {
  scope: Scope;
  id: string;
  version: number;
  title: string;
  updated: string;
  threshold: number;
  score: number | null;
  status: string;
  reason: string;
};
type Brief = {
  title: string;
  scope: Scope;
  score: number | null;
  binding: string;
  projects: number;
  indicators: number;
  options: { id: string; name: string; registry: string }[];
  history: { period: string; projects: number; score: number | null }[];
  prediction: {
    period: string;
    score: number;
    slope: number;
    backtest: number;
  } | null;
  goals: { title: string; score: number; projects: number }[];
  sources: {
    country: string;
    title: string;
    goal: number;
    field: string;
    reading: { actual: number; unit: string };
    baseline: number;
    target: number;
    score: number;
    reference: string;
    sources: { title: string; url: string }[];
  }[];
  draft: null | {
    state: string;
    reason: string;
    model: string;
    updated: string;
    text: null | {
      report: { title: string; overview: string };
      question: string;
      followup: string;
      refs: string[];
    };
  };
  watches: Watch[];
};
const points = (v: number | null) => (v === null ? "No data" : v + "/100");
function download(d: Brief) {
  const ai = d.draft?.text;
  const f = d.prediction;
  const lines = [
    "AGENDA 2063 MONITOR · INTERNAL RESEARCH DRAFT",
    d.title + " · " + d.scope.period + " · " + (d.scope.country || "Africa"),
    "Evidence revision " + d.binding,
    "Downloaded " + new Date().toISOString(),
    "",
    "VERIFIED PROJECT DELIVERY",
    "Target attainment " +
      points(d.score) +
      " · " +
      d.projects +
      " project(s) · " +
      d.indicators +
      " indicator(s)",
    "Project-weighted scores describe monitored delivery. They cannot establish national performance or causation.",
    ...d.goals.map(
      (g) =>
        g.title + " · " + points(g.score) + " · " + g.projects + " project(s)",
    ),
    "",
    "DEVELOPMENT OUTLOOK",
    ...d.history.map(
      (h) =>
        h.period + " · " + points(h.score) + " · " + h.projects + " project(s)",
    ),
    f
      ? f.period +
        " exploratory projection " +
        points(f.score) +
        " · slope " +
        f.slope +
        " points per period. Last-step error " +
        f.backtest +
        " points. Assumes the same projects, measures and targets."
      : "Projection withheld for insufficient comparable history.",
    ...(ai
      ? [
          "",
          "AI INTERPRETATION · REVIEW REQUIRED",
          d.draft!.model + " · " + d.draft!.updated,
          ai.report.title,
          ai.report.overview,
          ai.question,
          ai.followup,
          "References · " + ai.refs.join(", "),
        ]
      : []),
    "",
    "EVIDENCE · " + d.sources.length + " of " + d.indicators + " indicators",
    ...d.sources.flatMap((r, i) => [
      "",
      String(i + 1) + ". " + r.title + " · " + r.country + " · Goal " + r.goal,
      r.field +
        " · " +
        r.reading.actual +
        " " +
        r.reading.unit +
        " · baseline " +
        r.baseline +
        " · target " +
        r.target +
        " · " +
        points(r.score),
      "Target record · " + r.reference,
      ...r.sources.map((s) => s.title + " · " + s.url),
    ]),
  ];
  const a = document.createElement("a");
  a.download =
    "agenda-brief-" + d.scope.period + "-" + d.binding.slice(0, 8) + ".txt";
  a.href = URL.createObjectURL(
    new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
  );
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function Briefings({
  run,
  write,
  paid,
  paused,
}: {
  run: Run;
  write: boolean;
  paid: boolean;
  paused: boolean;
}) {
  const [year, setYear] = useState(String(new Date().getUTCFullYear())),
    [suffix, setPeriod] = useState(""),
    [country, place] = useState(""),
    [institution, org] = useState(""),
    [goal, topic] = useState(0),
    [refresh, bump] = useState(0),
    [data, set] = useState<Brief>(),
    [error, fail] = useState(""),
    [pending, wait] = useState(false),
    [warning, warn] = useState("");
  const period = year + suffix;
  useEffect(() => {
    const controller = new AbortController();
    set(undefined);
    fail("");
    if (!/^(19|20)\d{2}$/.test(year)) {
      fail("Enter a four-digit reporting year.");
      return;
    }
    api(
      "news?" +
        new URLSearchParams({
          view: "briefing",
          period,
          country,
          institution,
          goal: String(goal),
        }),
      undefined,
      controller.signal,
    )
      .then((v) => {
        if (!controller.signal.aborted) set(v);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, [year, period, country, institution, goal, refresh]);
  async function save(action: string, values: Record<string, unknown>) {
    if (!data || pending) return;
    wait(true);
    try {
      if (
        await run({
          op: "director",
          action,
          ...data.scope,
          binding: data.binding,
          ...values,
        })
      )
        bump((n) => n + 1);
    } finally {
      wait(false);
    }
  }
  function open(s: Scope) {
    setYear(s.period.slice(0, 4));
    setPeriod(s.period.slice(4));
    place(s.country);
    org(s.institution);
    topic(s.goal);
    bump((n) => n + 1);
  }
  const forecast = data?.prediction;
  const watch = data?.watches.find(
    (w) =>
      w.scope.period === period &&
      w.scope.country === country &&
      w.scope.goal === goal &&
      w.scope.institution === institution,
  );
  const text = data?.draft?.text;
  return (
    <section className="portalCard library news projects evidenceDesk briefingDesk">
      <h2>Intelligence briefings</h2>
      <StudyPanel />
      <p>
        Internal research drafts based on verified project targets. Check the
        underlying records before drawing conclusions about development
        outcomes.
      </p>
      <div className="filters">
        <label>
          Briefing year
          <input
            type="number"
            min={1900}
            max={2099}
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              org("");
            }}
          />
        </label>
        <label>
          Briefing period
          <select
            value={suffix}
            onChange={(e) => {
              setPeriod(e.target.value);
              org("");
            }}
          >
            {periods(year).map((p) => (
              <option key={p} value={p.slice(year.length)}>
                {p === year ? "Annual" : p}
              </option>
            ))}
          </select>
        </label>
        <label>
          Briefing country
          <select
            value={country}
            onChange={(e) => {
              place(e.target.value);
              org("");
            }}
          >
            <option value="">All Africa</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Research goal
          <select
            value={goal}
            onChange={(e) => {
              topic(Number(e.target.value));
              org("");
            }}
          >
            <option value="0">All goals</option>
            {framework.goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.id} · {g.title}
              </option>
            ))}
          </select>
        </label>
        {country && (
          <label>
            Implementing institution
            <select value={institution} onChange={(e) => org(e.target.value)}>
              <option value="">All implementers</option>
              {institution &&
                !data?.options.some((o) => o.id === institution) && (
                  <option value={institution}>Checking attribution</option>
                )}
              {data?.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} · {o.registry}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <button className="plain" onClick={() => bump((n) => n + 1)}>
        Refresh briefing
      </button>
      {warning && <p role="alert">{warning}</p>}
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p role="status">Checking verified records…</p>
      ) : (
        <>
          <h3>
            {institution
              ? "Institution briefing"
              : country
                ? "Country briefing"
                : "Continental report"}
          </h3>
          <h4>
            {data.title} · {period}
            {goal ? " · Goal " + goal : ""}
          </h4>
          {data.score === null ? (
            <p>
              No eligible evidence in this scope. No score or AI draft is
              available.
            </p>
          ) : (
            <>
              <button
                className="plain"
                disabled={pending}
                onClick={async () => {
                  wait(true);
                  try {
                    const latest: Brief = await api(
                      "news?" +
                        new URLSearchParams({
                          view: "briefing",
                          ...data.scope,
                          goal: String(data.scope.goal),
                        }),
                    );
                    if (latest.binding !== data.binding) {
                      bump((n) => n + 1);
                      warn(
                        "Evidence changed. Review the refreshed briefing before downloading.",
                      );
                      return;
                    }
                    warn("");
                    download(latest);
                  } catch (e) {
                    fail((e as Error).message);
                  } finally {
                    wait(false);
                  }
                }}
              >
                Download briefing
              </button>
              <div className="queueCounts">
                {[
                  [points(data.score), "Target attainment"],
                  [data.projects, "Projects"],
                  [data.indicators, "Indicators"],
                ].map(([n, label]) => (
                  <div key={label}>
                    <strong>{n}</strong>
                    {label}
                  </div>
                ))}
              </div>
              <p>
                {data.goals[0].title} has{" "}
                {data.goals.length === 1
                  ? "the only recorded score"
                  : "the lowest recorded score"}{" "}
                at {points(data.goals[0].score)}. Review coverage and targets
                before comparing performance.
              </p>
              {data.goals.map((g) => (
                <div className="goalMatch" key={g.title}>
                  {g.title} · {points(g.score)} · {g.projects} project
                  {g.projects === 1 ? "" : "s"}
                </div>
              ))}
              <h3>Development outlook</h3>
              {data.history.map((h) => (
                <div key={h.period} className="targetScore">
                  <span>{h.period}</span>
                  {h.score !== null && (
                    <progress aria-label={h.period} value={h.score} max={100} />
                  )}
                  <b>{points(h.score)}</b>
                </div>
              ))}
              {forecast ? (
                <>
                  <p>
                    <b>
                      {forecast.period} scenario · {points(forecast.score)}
                    </b>
                  </p>
                  <p>
                    Trend of {forecast.slope} points per period. Extending the
                    first two readings missed the latest by {forecast.backtest}{" "}
                    points. This three-period trend assumes unchanged coverage
                    and targets. It is exploratory and never enters rankings.
                  </p>
                </>
              ) : (
                <p className="reviewFlag">
                  Projection withheld. Three consecutive periods must have
                  matching projects, measures, units, goals and targets.
                </p>
              )}
              <h3>AI research report</h3>
              {data.draft && (
                <p>
                  {data.draft.state} · {data.draft.reason} · {data.draft.model}{" "}
                  · {new Date(data.draft.updated).toLocaleString()}
                </p>
              )}
              {text && (
                <article>
                  <h4>{text.report.title}</h4>
                  <p>{text.report.overview}</p>
                  <b>Priority question</b>
                  <p>{text.question}</p>
                  <p>{text.followup}</p>
                  <small>Aggregate references · {text.refs.join(", ")}</small>
                </article>
              )}
              {!text &&
                (!data.draft || data.draft.state === "Blocked") &&
                (write && paid && !paused ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void save("newsDraft", { consent: true });
                    }}
                  >
                    <label>
                      <input type="checkbox" required />I authorize a metered AI
                      request using aggregate scores, project count and
                      reporting periods.
                    </label>
                    <button className="solid" disabled={pending}>
                      Queue AI report
                    </button>
                  </form>
                ) : (
                  <p>
                    AI drafting requires research access and an authorized AI
                    worker. Verified findings remain available.
                  </p>
                ))}
              <details>
                <summary>
                  Evidence and sources · {data.sources.length} of{" "}
                  {data.indicators}
                </summary>
                {data.sources.map((r, i) => (
                  <article key={i}>
                    <b>
                      {r.title} · {r.country} · Goal {r.goal}
                    </b>
                    <p>
                      {r.field} · {r.reading.actual} {r.reading.unit} ·{" "}
                      {points(r.score)}
                    </p>
                    <a href={r.reference} target="_blank" rel="noreferrer">
                      Target reference
                    </a>
                    {r.sources.map((s, j) => (
                      <p key={j}>
                        <a target="_blank" rel="noreferrer" href={s.url}>
                          {s.title}
                        </a>
                      </p>
                    ))}
                  </article>
                ))}
                <p>
                  Open Development progress for the complete project breakdown.
                </p>
              </details>
            </>
          )}
          <h3>Intelligence alerts</h3>
          <p>
            The worker checks each saved period hourly. Alerts cover threshold
            crossings, projected shortfalls, loss of evidence and recovery.
            Email follows your notification preferences.
          </p>
          {write && data.score !== null && !watch && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save("newsWatch", {
                  threshold: Number(
                    new FormData(e.currentTarget).get("threshold"),
                  ),
                });
              }}
            >
              <label>
                Alert below this score
                <input
                  type="number"
                  required
                  min={1}
                  max={100}
                  name="threshold"
                  defaultValue={60}
                />
              </label>
              <button disabled={pending || paused} className="solid">
                Monitor this briefing
              </button>
            </form>
          )}
          {!data.watches.length && <p>No active watches.</p>}
          {data.watches.map((w) => (
            <article key={w.id}>
              <h4>
                {w.title} · {w.scope.period} ·{" "}
                {w.scope.goal ? "Goal " + w.scope.goal : "All goals"}
              </h4>
              <p>
                {w.status} · {points(w.score)} · Threshold {w.threshold}
              </p>
              <small>
                Watch {w.id.slice(0, 8)} · {w.reason} ·{" "}
                {new Date(w.updated).toLocaleString()}
              </small>
              <div className="buttons">
                <button className="plain" onClick={() => open(w.scope)}>
                  Open scope
                </button>
                {write && (
                  <button
                    disabled={pending}
                    className="plain"
                    onClick={() =>
                      save("newsStop", { id: w.id, version: w.version })
                    }
                  >
                    Stop watch
                  </button>
                )}
              </div>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
