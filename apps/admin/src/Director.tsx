import { useState, type FormEvent } from "react";
import { countries, regions, years } from "../../../src/atlasData";
import { Form, type Me, type Run } from "../../../packages/shared/src/Portal";
import "../../../src/director.css";
import Expenditure from "../../../src/Expenditure";
import FullResearch from "../../../src/FullResearch";
import { News } from "../../../src/News";
import { Briefings } from "../../../src/Briefings";
import { Continental } from "../../../src/Continental";
import { Development } from "../../../src/Development";
import { NewsProjects } from "../../../src/NewsProjects";
import { Library, type RecordItem } from "../../../src/ResearchLibrary";
type Policy = {
  direct?: boolean;
  report?: string;
  daily: number;
  monthly: number;
  perRun: number;
  perUser: number;
  calls: number;
  model: string;
  ceiling: number;
};
type Evidence = {
  id: string;
  code: string;
  provider: string;
  period: number;
  value: number | null;
  unit: string;
  url: string;
  hash: string;
  updated: string;
  readings?: { code: string; value: number | null; base: number | null }[];
};
export type Job = {
  stale?: boolean;
  report?: {
    title: string;
    mode: string;
    overview: string;
    verdict: string;
    findings: string[];
    question: string;
    limitation: string;
    digest: string;
    created: string;
    limited: boolean;
    citations: RecordItem[];
    projects: {
      status: string;
      claims: {
        name: string;
        title: string;
        role: string;
        stage: string;
        ref: string;
      }[];
    }[];
  };
  id: string;
  actor: string;
  objective: string;
  state: string;
  stage: string;
  region: string;
  period: number;
  deadline: string;
  retries: number;
  wake: string;
  options: { country: string; days: number; parent?: string; metric: string };
  cp: {
    questions?: string[];
    name?: string;
    goals?: number[];
    mapping?: string;
    summary?: {
      verdict: string;
      findings: string[];
      next: string;
      limitation: string;
    };
    suggestion?: { question: string; followup: string; refs: string[] };
    ai?: string;
    connector?: string;
    discovery?: string;
    refs?: Evidence[];
    review?: { note: string; at: string };
  };
};
export type Monitor = {
  invalidEvidence: number;
  candidates: RecordItem[];
  historyOfEvidence: RecordItem[];
  institutions: { status: string; items: RecordItem[] }[];
  paused: boolean;
  paid: boolean;
  deployment: string;
  deploymentReminder?: string;
  health?: {
    state: string;
    account: string;
    remaining: string;
    checked: string;
    until: string;
    failures: number;
    timeout: number;
  };
  incidents?: {
    at: string;
    category: string;
    status: number;
    model: string;
    job: string;
    elapsed: number;
    action: string;
  }[];
  recoveries?: { job: string; attempt: number; at: string; reason: string }[];
  metrics: { title: string; code: string }[];
  counts: Record<string, number>;
  agents: {
    id: string;
    seen: string;
    status: string;
    errors: number;
    current: string;
    build?: string;
    expectedBuild?: string;
    started?: string;
    policy: Policy | null;
    providers: string[];
    wdi?: string;
    newsWait?: { limit: string; until: string };
    screen?: {
      gaps?: {
        period: number;
        independence: number;
        context: number;
        confidence: number;
      };
      checked: string;
      cases: number;
      supported: number;
      conflicts: number;
      withheld: number;
    };
  }[];
  budgets: {
    period: string;
    service: string;
    reserved: number;
    spent: number;
  }[];
  charges: { news?: boolean; id: string; day: string; ceiling: number }[];
  history: {
    id: string;
    day: string;
    state: string;
    provider: string;
    tokens: number;
    cost: number;
  }[];
  jobs: Job[];
  schedules: {
    id: string;
    days: number;
    nextRun: string;
    active: boolean;
    actor: string;
  }[];
};
const money = (n: number) => "$" + (n / 1e6).toFixed(6);
const date = (d: string) => new Date(d).toLocaleString();
type Props = { data: Monitor; me: Me; run: Run };
function Launch({ data, run }: Props) {
  const [region, select] = useState("West Africa");
  const [seed, reset] = useState(0);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    if (
      await run(
        {
          ...f,
          op: "create",
          year: Number(f.year),
          days: Number(f.days),
          ai: !!f.ai,
          external: !!f.external,
          discovery: !!f.discovery,
        },
        "create",
      )
    ) {
      reset(seed + 1);
      select("West Africa");
    }
  }
  return (
    <section className="portalCard">
      <h2>New investigation</h2>
      <p>
        Compare national statistics or a regional median. The worker records
        gaps and sends its findings for independent review.
      </p>
      <form key={seed} onSubmit={submit}>
        <label>
          Research objective
          <input
            name="objective"
            minLength={4}
            required
            maxLength={180}
            placeholder="Compare electricity access in West Africa"
          />
        </label>
        <label>
          Region
          <select
            value={region}
            onChange={(e) => select(e.target.value)}
            name="region"
          >
            {regions.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Coverage
          <select name="country" key={region}>
            <option value="">All reporting members</option>
            {countries
              .filter((c) => c.region === region)
              .map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Indicator
          <select name="metric">
            <option value="">Infer from objective</option>
            {data.metrics.map((m) => (
              <option key={m.code} value={m.code}>
                {m.title} · {m.code}
              </option>
            ))}
          </select>
        </label>
        <label>
          Observation year
          <input
            name="year"
            required
            type="number"
            min={1900}
            max={2100}
            defaultValue={years.at(-1)}
          />
        </label>
        <small>
          Registry coverage from 2000 · availability varies by series
        </small>
        <label>
          Repeat after the initial run
          <select name="days">
            <option value="0">Once only</option>
            {[1, 7, 30].map((n) => (
              <option key={n} value={n}>
                Every {n} {n === 1 ? "day" : "days"}
              </option>
            ))}
          </select>
        </label>
        <small>
          Repeats check for revisions to the same period. Each run has a
          one-hour deadline.
        </small>
        <label>
          <input type="checkbox" name="external" />
          Check an authorized live series if available
        </label>
        <label>
          <input type="checkbox" name="discovery" />
          Discover project documents for a country and indicator
        </label>
        <label>
          <input type="checkbox" name="ai" />
          Allow one metered AI report draft per run within approved limits
        </label>
        <button className="solid">Queue investigation</button>
      </form>
    </section>
  );
}
function Mission({ j, me, run }: { j: Job; me: Me; run: Run }) {
  const active = ["Queued", "Running", "Retry"].includes(j.state);
  const cp = j.cp;
  const actions = active
    ? ["pause", "cancel"]
    : j.state === "Paused"
      ? ["resume", "cancel"]
      : ["Failed", "Expired"].includes(j.state)
        ? ["resume"]
        : [];
  return (
    <details className="mission">
      <summary>
        {j.objective}
        <small>
          {j.state} · {j.stage} · {j.options.country || j.region} · {j.period}
        </small>
      </summary>
      <small>
        Mission {j.id} · {j.retries} retries
      </small>
      {j.options.parent && <small>Schedule {j.options.parent}</small>}
      {active && <p>Deadline {date(j.deadline)}</p>}
      {j.state === "Retry" && <small>Retry after {date(j.wake)}</small>}
      <div className="buttons">
        {(j.actor === me.id || me.permissions.includes("manage")) &&
          actions.map((action) => (
            <button
              className="plain"
              key={action}
              onClick={() => run({ op: "director", action, id: j.id })}
            >
              {action[0].toUpperCase() + action.slice(1)}
            </button>
          ))}
      </div>
      {cp.name && (
        <>
          <h3>{cp.name}</h3>
          <p>
            Goal mapping · {cp.mapping} {cp.goals?.join(", ")}
          </p>
          <details>
            <summary>Research plan</summary>
            <ol>
              {cp.questions?.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </details>
        </>
      )}
      {cp.discovery && <p>Discovery · {cp.discovery}</p>}
      {j.stale && (
        <p role="alert">
          Evidence changed or report integrity check failed. Run a fresh
          investigation before review.
        </p>
      )}
      {!j.stale && cp.summary && (
        <>
          <h3>{cp.summary.verdict}</h3>
          {cp.summary.findings.map((f) => (
            <p key={f}>{f}</p>
          ))}
          <p>{cp.summary.next}</p>
          <small>{cp.summary.limitation}</small>
        </>
      )}
      {!j.stale &&
        cp.refs?.map((r) => (
          <details key={r.id}>
            <summary>
              {r.id} · {r.provider}
            </summary>
            <p>
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.code} ↗
              </a>{" "}
              · {r.period} · {r.value === null ? "Missing" : r.value + r.unit}
            </p>
            <small>
              Edition {r.updated} · SHA-256 {r.hash}
            </small>
            {r.readings?.map((v) => (
              <p key={v.code}>
                {v.code} · {r.period} / {r.period - 5} · {v.value ?? "Missing"}{" "}
                / {v.base ?? "Missing"}
              </p>
            ))}
          </details>
        ))}
      {cp.connector && <p>External check · {cp.connector}</p>}
      {cp.ai && <p>AI · {cp.ai}</p>}
      {!j.stale && cp.suggestion && (
        <>
          <p>{cp.suggestion.question}</p>
          <p>
            {cp.suggestion.followup} [{cp.suggestion.refs.join(", ")}]
          </p>
        </>
      )}
      {cp.review && (
        <p>
          Reviewed {date(cp.review.at)} · {cp.review.note}
        </p>
      )}
      {j.report && (
        <p>Read the full draft in Reports before recording a review.</p>
      )}
      {!j.stale &&
        j.state === "Review required" &&
        me.permissions.includes("review") &&
        j.actor !== me.id && (
          <Form
            op="director"
            run={run}
            extra={{ action: "review", id: j.id }}
            label="Record internal review"
          >
            <label>
              Review note
              <textarea minLength={8} maxLength={400} required name="note" />
            </label>
          </Form>
        )}
    </details>
  );
}
function Spending({ data, me, run }: Props) {
  const admin = me.permissions.includes("manage");
  const p = data.agents.find(
    (a) => a.status !== "Stale" && a.status !== "Stopped",
  )?.policy;
  return (
    <section className="portalCard">
      <h2>AI expenditure</h2>
      <p>
        {!p
          ? "No active model configuration"
          : p.model + " · " + money(p.ceiling) + " maximum per standard call"}
      </p>
      {p?.direct && (
        <p>
          Direct OpenAI · reports and briefings use {p.report}. News and reports
          have separate request ceilings within the same budget.
        </p>
      )}
      <small>
        USD estimates use configured token rates. Days and months reset in UTC.
        Unconfirmed charges remain reserved.
      </small>
      {data.budgets.map((b) => {
        const calls = b.service === "calls";
        const fmt = calls ? String : money;
        const cap = p?.[b.service as "daily" | "monthly" | "perUser" | "calls"];
        return (
          <div className="meter" key={b.service}>
            <b>
              {
                (
                  {
                    perUser: "Your day",
                    daily: "Daily",
                    monthly: "Monthly",
                    calls: "Daily calls",
                  } as Record<string, string>
                )[b.service]
              }
            </b>
            <p>
              {fmt(b.spent)}{" "}
              {calls
                ? "dispatched"
                : "spent · " + fmt(b.reserved) + " reserved"}
              {cap ? " of " + fmt(cap) : ""}
            </p>
            {!!cap && (
              <progress
                max={cap}
                value={b.spent + b.reserved}
                aria-label={b.service}
              />
            )}
          </div>
        );
      })}
      {p && <small>Per mission · {money(p.perRun)}</small>}
      <p>Administrator authorization · {data.paid ? "On" : "Off"}</p>
      {admin && (
        <button
          className="plain"
          onClick={() =>
            run({ op: "director", action: "ai", value: !data.paid })
          }
          disabled={!data.paid && !p}
        >
          {data.paid ? "Stop paid AI" : "Authorize capped AI calls"}
        </button>
      )}
      {data.charges.map((c) => (
        <details key={c.id}>
          <summary>
            {money(c.ceiling)} held · {c.day}
          </summary>
          <small>{c.id}</small>
          {admin && c.news && (
            <p>
              Use Original research → News reservations to verify this charge.
            </p>
          )}
          {admin && !c.news && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const amount = Number(
                  new FormData(e.currentTarget).get("amount"),
                );
                void run({
                  op: "director",
                  action: "reconcile",
                  id: c.id,
                  consent: true,
                  amount,
                });
              }}
            >
              <label>
                Actual charge in microdollars
                <input
                  type="number"
                  name="amount"
                  min={0}
                  max={c.ceiling}
                  required
                />
              </label>
              <label>
                <input type="checkbox" required />I verified the provider
                receipt and dispatch status.
              </label>
              <button className="solid">Reconcile reservation</button>
            </form>
          )}
        </details>
      ))}
      {data.history.length > 0 && (
        <details>
          <summary>Latest model calls</summary>
          {data.history.map((h) => (
            <p key={h.id}>
              {h.day} · {h.provider} · {h.state} · {h.tokens} tokens ·{" "}
              {money(h.cost)}
              <small>{h.id}</small>
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
export default function Director(props: Props) {
  const { data, me, run } = props;
  const [mode, choose] = useState(
    me.permissions.includes("research") ? "Missions" : "Operations",
  );
  const admin = me.permissions.includes("manage");
  const schedules = data.schedules;
  return (
    <div className="director">
      <div className="buttons">
        {[
          "Missions",
          "News & sources",
          "Original research",
          "Project histories",
          "Development progress",
          "Live intelligence",
          "Intelligence briefings",
          ...(me.permissions.includes("review") ? ["Evidence"] : []),
          ...(me.permissions.some((p) => ["research", "review"].includes(p))
            ? ["Institutions", "Reports"]
            : []),
          "Schedules",
          "Operations",
          ...(admin || me.permissions.includes("audit") ? ["AI costs"] : []),
        ].map((m) => (
          <button
            key={m}
            aria-pressed={mode === m}
            className={mode === m ? "solid" : "plain"}
            onClick={() => choose(m)}
          >
            {m}
          </button>
        ))}
      </div>
      {data.invalidEvidence > 0 && (
        <p role="alert">
          {data.invalidEvidence} document(s) failed integrity checks and were
          excluded. Contact the administrator.
        </p>
      )}
      {data.paused && (
        <p role="alert">
          Execution paused. In-flight requests can still finish.
        </p>
      )}
      {!data.agents.some((a) => ["Idle", "Processing"].includes(a.status)) && (
        <p role="alert">
          No healthy worker reporting. Check Operations before expecting
          results.
        </p>
      )}
      {mode === "Intelligence briefings" && (
        <Briefings
          run={run}
          paused={data.paused}
          paid={data.paid}
          write={me.permissions.some((p) =>
            ["research", "review", "manage"].includes(p),
          )}
        />
      )}
      {mode === "Live intelligence" && <Continental />}
      {mode === "Development progress" && <Development />}
      {mode === "Original research" && <FullResearch me={me} run={run} />}
      {mode === "Project histories" && (
        <NewsProjects
          admin={admin}
          run={run}
          review={me.permissions.includes("review")}
        />
      )}
      {mode === "News & sources" && (
        <News
          review={me.permissions.includes("review")}
          admin={admin}
          ai={
            data.paid &&
            !data.paused &&
            data.agents.some(
              (a) =>
                ["Idle", "Processing"].includes(a.status) &&
                a.providers.includes("News AI"),
            )
          }
          run={run}
          enabled={data.agents.some(
            (a) =>
              a.status !== "Stale" &&
              a.status !== "Stopped" &&
              a.providers.includes("News"),
          )}
        />
      )}
      {["Evidence", "Institutions", "Reports"].includes(mode) && (
        <Library {...props} mode={mode} />
      )}
      {mode === "Missions" && (
        <div className="columns">
          {me.permissions.includes("research") && <Launch {...props} />}
          <section className="portalCard">
            <h2>Mission status</h2>
            <small>
              Latest 50 accessible missions · Automatic refresh every 30 seconds
            </small>
            {!data.jobs.length && <p>No missions to display.</p>}
            {data.jobs.map((j) => (
              <Mission key={j.id} me={me} j={j} run={run} />
            ))}
          </section>
        </div>
      )}
      {mode === "Schedules" && (
        <section className="portalCard">
          <h2>Recurring checks</h2>
          <p>
            Stopping a schedule leaves existing runs unchanged. Missed intervals
            are combined into one catch-up run.
          </p>
          {!schedules.length && <p>No accessible schedules.</p>}
          {schedules.map((s) => (
            <div key={s.id} className="portalEvent">
              <h3>{data.jobs.find((j) => j.id === s.id)?.objective ?? s.id}</h3>
              <p>
                Every {s.days} days ·{" "}
                {s.active ? "Next " + date(s.nextRun) : "Stopped"}
              </p>
              {(admin || s.actor === me.id) && (
                <button
                  className="plain"
                  onClick={() =>
                    run({
                      op: "director",
                      action: "schedule",
                      id: s.id,
                      value: !s.active,
                    })
                  }
                >
                  {s.active ? "Stop schedule" : "Resume schedule"}
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      {mode === "AI costs" && <Expenditure admin={admin} run={run} />}
      {mode === "Operations" && (
        <div className="columns">
          <section className="portalCard">
            <h2>Worker health</h2>
            <p
              role={
                data.deploymentReminder || data.deployment === "Matching"
                  ? "status"
                  : "alert"
              }
            >
              Deployment · {data.deployment}
              {data.deploymentReminder && (
                <span style={{ display: "block", overflowWrap: "anywhere" }}>
                  {data.deploymentReminder}
                </span>
              )}
            </p>
            {data.incidents && (
              <details>
                <summary>AI reliability</summary>
                {data.health ? (
                  <>
                    <p>
                      {data.health.state} · last check{" "}
                      {date(data.health.checked)} · timeout{" "}
                      {data.health.timeout / 1000}s
                    </p>
                    {data.agents.find(
                      (a) => !["Stale", "Stopped"].includes(a.status),
                    )?.policy?.direct ? (
                      <p>
                        Direct OpenAI · model access only. Check prepaid credit
                        and actual usage in OpenAI billing. A successful check
                        does not confirm funds.
                      </p>
                    ) : (
                      <p>
                        OpenRouter account USD{" "}
                        {data.health.account === "-"
                          ? "unavailable"
                          : Number(data.health.account).toFixed(6)}{" "}
                        · key allowance USD{" "}
                        {data.health.remaining === "-"
                          ? "unavailable"
                          : data.health.remaining}
                      </p>
                    )}
                    <p>
                      Consecutive failures · {data.health.failures}{" "}
                      {Date.parse(data.health.until) > Date.now() &&
                        " · wait until " + date(data.health.until)}
                    </p>
                  </>
                ) : (
                  <p>
                    No provider health record yet. Check the worker build and
                    configuration.
                  </p>
                )}
                <h3>Recent provider failures</h3>
                {data.incidents.length === 0 && <p>No recorded incidents.</p>}
                {data.incidents.map((v, i) => (
                  <p key={i}>
                    {date(v.at)} · {v.model} · {v.category}{" "}
                    {v.status ? "HTTP " + v.status : ""} · {v.elapsed} ms ·{" "}
                    {v.action} · {v.job}
                  </p>
                ))}
                <h3>Recovery history</h3>
                {data.recoveries?.map((r, i) => (
                  <p key={i}>
                    {date(r.at)} · {r.job} · retry {r.attempt} · {r.reason}
                  </p>
                ))}
              </details>
            )}
            {admin && (
              <button
                className="plain"
                onClick={() =>
                  run({
                    op: "director",
                    action: "pauseAll",
                    value: !data.paused,
                  })
                }
              >
                {data.paused ? "Resume processing" : "Pause all processing"}
              </button>
            )}
            <div className="queueCounts">
              {Object.entries(data.counts).map(([n, x]) => (
                <div key={n}>
                  {n}
                  <strong>{x}</strong>
                </div>
              ))}
            </div>
            {!data.agents.length && <p>No worker has checked in.</p>}
            {data.agents.map((a) => (
              <div className="portalEvent" key={a.id}>
                <b>
                  {a.status} · {a.id.slice(0, 8)}
                </b>
                <p>
                  Last contact {date(a.seen)} · {a.errors} system errors
                </p>
                <small>
                  Worker build · {a.build || "unreported"} ·{" "}
                  {a.build && a.build === a.expectedBuild
                    ? "matches website"
                    : data.deploymentReminder && a.status !== "Stopped"
                      ? "awaiting manual deployment"
                      : "check deployment"}{" "}
                  · started {a.started ? date(a.started) : "unknown"}
                </small>
                <small>Last mission · {a.current}</small>
                <small>Live sources · {a.providers.join(", ") || "Off"}</small>
                {a.newsWait && (
                  <p>
                    News queue waiting · {a.newsWait.limit} · next check{" "}
                    {date(a.newsWait.until)}
                  </p>
                )}
                {a.wdi && <small>World Bank · {a.wdi}</small>}
                {a.screen && (
                  <p>
                    Latest evidence check · {date(a.screen.checked)} ·{" "}
                    {a.screen.cases} cases · {a.screen.supported} supported
                    claims · {a.screen.conflicts} open conflicts ·{" "}
                    {a.screen.withheld} withheld
                    {a.screen.gaps && (
                      <>
                        {" "}
                        · missing periods {a.screen.gaps.period} · insufficient
                        independent sources {a.screen.gaps.independence} · time
                        or place unconfirmed {a.screen.gaps.context} · below
                        confidence threshold {a.screen.gaps.confidence}
                      </>
                    )}
                  </p>
                )}
              </div>
            ))}
          </section>
          <Spending {...props} />
        </div>
      )}
    </div>
  );
}
