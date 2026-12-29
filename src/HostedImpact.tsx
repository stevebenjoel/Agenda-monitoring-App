import IndicatorField, {
  IndicatorLabel,
  type LinkInfo,
  type National,
} from "./IndicatorField";
import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { api, type Me, type Run } from "../packages/shared/src/Portal";
import "./hostedImpact.css";
type Field = {
  key: number;
  question: string;
  kind: string;
  conditional: boolean;
};
type Survey = {
  id: string;
  own: boolean;
  version: number;
  expires: string;
  state: string;
  reason: string;
  form: { fields: Field[]; lang: string; mode: string; audience: string };
};
type Entry = {
  kind: string;
  id: string;
  cycle: string;
  state: string;
  own: boolean;
  note: string;
  at: string;
  digest: string;
  payload: {
    title?: string;
    body?: string;
    measure?: {
      actual: number;
      target: number;
      criterion: number;
      baseline: number;
      locator: string;
    };
    form?: string;
    answers?: Record<string, string>;
  };
};
type Data = {
  outcome?: {
    link: LinkInfo;
    unit: string;
    baseline: number;
    target: number;
    reference: National;
  };
  canIssue?: boolean;
  criteria: { title: string; definition: string; weight: number }[];
  languages: Record<string, string>;
  audiences: string[];
  eligible: { id: string; label: string; metric: string }[];
  cycles: { label: string; id: string; state: string }[];
  unavailable?: boolean;
  forms?: Survey[];
  mine: Entry[];
  inbox?: Entry[];
  sources?: {
    publisher: string;
    url: string;
    stage: string;
    role: string;
    locator: string;
  }[];
  card?: {
    score: number | null;
    hash: string;
    denominator: number;
    weightCovered: number;
    issues: string[];
    rule: { version: number; scope: string; rationale: string };
    rows: {
      weight: number;
      value: number | null;
      state: string;
      index: number;
      citations: { id: string }[];
    }[];
  };
  saved?: { score: number; digest: string; current: boolean }[];
};
type Props = { me: Me; run: Run; revision: number; staff?: boolean };
type Send = (
  action: string,
  fields?: Record<string, unknown>,
) => Promise<boolean>;
function Submit({
  label,
  children,
  save,
}: {
  label: string;
  children: ReactNode;
  save: (f: FormData) => Promise<boolean>;
}) {
  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const el = e.currentTarget;
    if (await save(new FormData(el))) el.reset();
  }
  return (
    <form onSubmit={handle}>
      {children}
      <button className="solid">{label}</button>
    </form>
  );
}
function Consent({ children }: { children: ReactNode }) {
  return (
    <label>
      <input type="checkbox" name="consent" required />
      {children}
    </label>
  );
}
function Start({ data, send }: { data: Data; send: Send }) {
  const [sector, set] = useState(false);
  const [anchor, project] = useState(""),
    [series, pick] = useState("");
  return (
    <details className="portalCard">
      <summary>Open an assessment</summary>
      {!data.eligible.length ? (
        <p>Verify a project in Research Director → Evidence first.</p>
      ) : (
        <Submit
          label="Freeze methodology and open"
          save={async (f) => {
            const ok = await send("open", {
              anchor: f.get("anchor"),
              ...(series
                ? {
                    series,
                    unit: f.get("unit"),
                    baseline: Number(f.get("baseline")),
                    target: Number(f.get("target")),
                    linkConfirmed: f.has("linkConfirmed"),
                  }
                : {}),
              weights: f.getAll("weight").map(Number),
              rationale: f.get("rationale"),
              sector,
              excludeScale: f.has("exclude"),
              consent: f.has("consent"),
            });
            if (ok) {
              set(false);
              project("");
              pick("");
            }
            return ok;
          }}
        >
          <label>
            Verified project
            <select
              required
              name="anchor"
              value={anchor}
              onChange={(e) => {
                project(e.target.value);
                pick("");
              }}
            >
              <option value="" disabled>
                Choose a project
              </option>
              {data.eligible.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} · {a.metric}
                </option>
              ))}
            </select>
          </label>
          {anchor && (
            <IndicatorField
              label="Outcome alignment"
              empty="Original count methodology"
              anchor={data.eligible.find((a) => a.id === anchor)?.metric}
              value={series}
              onChange={pick}
            />
          )}
          {series && (
            <fieldset key={series}>
              <legend>
                Project outcome · same Agenda goal as verified project
              </legend>
              <label>
                Project unit
                <input name="unit" required maxLength={60} />
              </label>
              <label>
                Project baseline
                <input type="number" step="any" name="baseline" required />
              </label>
              <label>
                Project target
                <input type="number" step="any" name="target" required />
              </label>
              <label>
                <input type="checkbox" name="linkConfirmed" required /> I
                checked the documented link and project target. National
                observations are context only.
              </label>
            </fieldset>
          )}
          <p>
            Proposed weights must total 100. Each assessment keeps this version.
            Close the current round before replacing it.
          </p>
          <div className="weights">
            {data.criteria.map((c) => (
              <label key={c.title}>
                {c.title}
                <input
                  type="number"
                  min="1"
                  max="100"
                  required
                  name="weight"
                  defaultValue={c.weight}
                />
                <small>
                  {series && c === data.criteria[0]
                    ? "Verified change toward the project target"
                    : c.definition}
                </small>
              </label>
            ))}
          </div>
          <label>
            <input
              type="checkbox"
              checked={!!series || sector}
              disabled={!!series}
              onChange={(e) => set(e.target.checked)}
            />
            Limit this method to the selected indicator
          </label>
          {(series || sector) && (
            <label>
              <input type="checkbox" name="exclude" />
              Exclude scalability and normalize remaining weights
            </label>
          )}
          <label>
            Method rationale
            <textarea required minLength={5} maxLength={500} name="rationale" />
          </label>
          <Consent>
            I verified institutional identity, non-political eligibility and
            permission to share the project label with verified participants.
          </Consent>
        </Submit>
      )}
    </details>
  );
}
function Contribute({ data, send }: { data: Data; send: Send }) {
  const [kind, set] = useState("Observation"),
    [criterion, select] = useState(0);
  return (
    <section className="portalCard">
      <h2>Share evidence</h2>
      <p>
        Describe the selected project and year. Omit personal details, precise
        locations and confidential material. Reviewers can read your submission.
      </p>
      <label>
        Submission type
        <select value={kind} onChange={(e) => set(e.target.value)}>
          {["Observation", "Correction", "Document"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <Submit
        key={kind}
        label="Submit for review"
        save={(f) =>
          send("submit", {
            kind,
            body: f.get("body"),
            consent: f.has("consent"),
            ...(kind === "Document"
              ? {
                  criterion,
                  ...(criterion === 0 && data.outcome
                    ? {
                        series: data.outcome.link.code,
                        unit: data.outcome.unit,
                      }
                    : {}),
                  title: f.get("title"),
                  locator: f.get("locator"),
                  actual: Number(f.get("actual")),
                  target: Number(f.get("target")),
                  baseline: Number(f.get("baseline")),
                }
              : {}),
          })
        }
      >
        {kind === "Document" && (
          <>
            <label>
              Document title and publisher
              <input name="title" required minLength={4} maxLength={160} />
            </label>
            <label>
              Page, table or section
              <input name="locator" required minLength={3} maxLength={180} />
            </label>
            <label>
              Criterion
              <select
                value={criterion}
                onChange={(e) => select(Number(e.target.value))}
              >
                {data.criteria.map((c, i) => (
                  <option value={i} key={i}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {criterion === 0 && data.outcome
                ? "Verified project change toward the frozen target"
                : data.criteria[criterion].definition}
            </small>
            {criterion === 0 && data.outcome && (
              <p>
                <IndicatorLabel code={data.outcome.link.code} /> · Enter the
                project observation in {data.outcome.unit}.
              </p>
            )}
            <div className="weights">
              {(criterion === 0
                ? ["baseline", "actual", "target"]
                : ["actual", "target"]
              ).map((k) => (
                <label key={k + criterion}>
                  {k}
                  <input
                    name={k}
                    type="number"
                    {...(criterion === 0 && data.outcome
                      ? {
                          step: "any",
                          ...(k === "baseline" || k === "target"
                            ? { value: data.outcome[k], readOnly: true }
                            : {}),
                        }
                      : { min: 0, max: 1000000000 })}
                    required
                  />
                </label>
              ))}
            </div>
          </>
        )}
        <label>
          {kind === "Document"
            ? "Relevant document excerpt"
            : "Your contribution"}
          <textarea name="body" required minLength={12} maxLength={1500} />
        </label>
        <Consent>
          I consent to private review and use of verified evidence in this
          assessment. I have permission to share this material.
        </Consent>
      </Submit>
    </section>
  );
}
function Questionnaire({
  s,
  send,
  staff,
  review,
}: {
  s: Survey;
  send: Send;
  staff: boolean;
  review: boolean;
}) {
  const [cite, set] = useState(false);
  return (
    <details className="portalCard">
      <summary>
        {s.form.audience} · {s.form.lang} · v{s.version} · {s.state}
      </summary>
      <small>
        {s.form.mode} · {s.reason} · Expires{" "}
        {new Date(s.expires).toLocaleDateString()}
      </small>
      {staff ? (
        <>
          <ol dir="auto" lang={s.form.lang}>
            {s.form.fields.map((f) => (
              <li key={f.key}>
                {f.question}
                {f.conditional ? " (if yes)" : ""}
              </li>
            ))}
          </ol>
          {review && s.state === "Draft" && !s.own && (
            <Submit
              label="Approve questionnaire"
              save={(f) =>
                send("publish", { id: s.id, consent: f.has("consent") })
              }
            >
              <Consent>
                I checked language, neutrality and privacy. Share with all
                verified members.
              </Consent>
            </Submit>
          )}
          {s.own && s.state === "Draft" && (
            <p>A different reviewer must approve this draft.</p>
          )}
          {review && ["Open", "Draft", "Queued"].includes(s.state) && (
            <button
              className="plain"
              onClick={() => send("stop", { id: s.id })}
            >
              Close questionnaire
            </button>
          )}
        </>
      ) : (
        <Submit
          label="Send answers"
          save={async (f) => {
            const ok = await send("submit", {
              form: s.id,
              kind: "Response",
              answers: Object.fromEntries(
                [...f].filter(([k]) => k !== "consent"),
              ),
              consent: f.has("consent"),
            });
            if (ok) set(false);
            return ok;
          }}
        >
          {s.form.fields
            .filter((f) => !f.conditional || cite)
            .map((f) => (
              <label key={f.key} dir="auto" lang={s.form.lang}>
                {f.question}
                {f.kind === "choice" ? (
                  <select
                    required
                    name={String(f.key)}
                    defaultValue=""
                    onChange={(e) => set(e.target.value === "yes")}
                  >
                    <option disabled value="">
                      —
                    </option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                ) : f.kind === "count" ? (
                  <input
                    required
                    name={String(f.key)}
                    type="number"
                    min={0}
                    max={999999999}
                  />
                ) : (
                  <textarea
                    required
                    name={String(f.key)}
                    minLength={3}
                    maxLength={500}
                  />
                )}
              </label>
            ))}
          <Consent>
            I consent to private review of these answers. I have omitted
            personal information.
          </Consent>
        </Submit>
      )}
    </details>
  );
}
function Inbox({ data, send }: { data: Data; send: Send }) {
  return (
    <section className="portalCard">
      <h2>Submission review</h2>
      <p>
        Verify documents against the original source. Observations and answers
        provide context only.
      </p>
      {!data.inbox?.length && <small>No submissions yet.</small>}
      {data.inbox?.map((r) => {
        const m = r.payload.measure;
        return (
          <details key={r.id}>
            <summary>
              {r.kind} · {r.state} · {r.id.slice(0, 8)}
            </summary>
            <p>{r.payload.title}</p>
            <p>{r.payload.body}</p>
            {m && (
              <p>
                {m.locator}{" "}
                {m.criterion === 0 && data.outcome && (
                  <>
                    · {data.outcome.unit} · {data.outcome.link.code}
                  </>
                )}{" "}
                · {data.criteria[m.criterion].title} · Baseline {m.baseline} ·
                Actual {m.actual} · Target {m.target}
              </p>
            )}
            {Object.entries(r.payload.answers ?? {}).map(([k, v]) => (
              <p key={k}>
                {data.forms
                  ?.find((s) => s.id === r.payload.form)
                  ?.form.fields.find((f) => String(f.key) === k)?.question ??
                  "Field " + k}{" "}
                — {v}
              </p>
            ))}
            <small>SHA-256 {r.digest}</small>
            {r.note !== "-" && <p>{r.note}</p>}
            {!r.own && ["Pending", "Verified"].includes(r.state) && (
              <Submit
                key={r.state}
                label="Record decision"
                save={(f) =>
                  send("moderate", {
                    id: r.id,
                    note: f.get("note"),
                    decision: f.get("decision"),
                  })
                }
              >
                <label>
                  Decision
                  <select required name="decision" defaultValue="">
                    <option value="" disabled>
                      Choose a decision
                    </option>
                    {r.state === "Pending" ? (
                      <>
                        <option>
                          {r.kind === "Document" ? "Verified" : "Acknowledged"}
                        </option>
                        <option>Rejected</option>
                      </>
                    ) : (
                      <option>Revoked</option>
                    )}
                  </select>
                </label>
                <label>
                  Reason shared with contributor
                  <textarea
                    required
                    name="note"
                    minLength={8}
                    maxLength={400}
                  />
                </label>
              </Submit>
            )}
          </details>
        );
      })}
    </section>
  );
}
function Score({
  data,
  send,
  review,
}: {
  data: Data;
  send: Send;
  review: boolean;
}) {
  const c = data.card!;
  return (
    <section className="portalCard">
      <h2>Institutional impact</h2>
      <p>Independent ADII · Project assessment</p>
      <div className="impactTotal">
        <b>{c.score === null ? "Score withheld" : c.score + " / 100"}</b>
        <br />
        Evidence coverage · {c.weightCovered} of {c.denominator} weight points
      </div>
      {c.issues.map((i) => (
        <p key={i}>{i}</p>
      ))}
      {c.rows.map((r) => (
        <details key={r.index}>
          <summary>
            {data.criteria[r.index].title} · {r.weight}% ·{" "}
            {r.value === null ? r.state : r.value.toFixed(2)}
          </summary>
          <p>{data.criteria[r.index].definition}</p>
          {r.citations.map((v) => (
            <small key={v.id}>Evidence {v.id}</small>
          ))}
        </details>
      ))}
      <p>
        {c.rule.scope} · Method v{c.rule.version}
      </p>
      <small>{c.rule.rationale}</small>
      {data.outcome && (
        <p>
          Outcome · {data.outcome.baseline} to {data.outcome.target}{" "}
          {data.outcome.unit} ·{" "}
          <IndicatorLabel
            code={data.outcome.link.code}
            national={data.outcome.reference}
          />
        </p>
      )}
      <p>
        Each ratio is capped at 100 and floored at zero. The score is the
        weighted mean of applicable criteria.
      </p>
      {data.sources?.map((s, i) => (
        <p key={i}>
          <a href={s.url} target="_blank" rel="noreferrer">
            {s.publisher} ↗
          </a>{" "}
          · {s.locator} · {s.role} · {s.stage}
        </p>
      ))}
      {data.saved?.map((s) => (
        <p key={s.digest}>
          {s.current ? "Recorded" : "Superseded"} · {s.score}{" "}
          <small>{s.digest}</small>
        </p>
      ))}
      {review &&
        c.score !== null &&
        !data.saved?.some((s) => s.current) &&
        (data.canIssue ? (
          <Submit
            label="Record internal assessment"
            save={(f) =>
              send("issue", { hash: c.hash, consent: f.has("consent") })
            }
          >
            <Consent>
              I independently verified the methodology, evidence and conflicts
              of interest.
            </Consent>
          </Submit>
        ) : (
          <p>
            A reviewer who did not open this assessment or supply verified
            evidence must record the result.
          </p>
        ))}
    </section>
  );
}
export default function HostedImpact({
  me,
  run,
  revision,
  staff = false,
}: Props) {
  const [id, select] = useState(""),
    [data, set] = useState<Data>(),
    [error, fail] = useState(""),
    [refresh, reload] = useState(0);
  const admin = staff && me.permissions.includes("manage"),
    review = staff && me.permissions.includes("review");
  useEffect(() => {
    let active = true;
    fail("");
    api("impact" + (id ? "/" + id : ""))
      .then((d) => {
        if (active) set(d);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [id, revision, refresh]);
  const send: Send = (action, f) =>
    run({ op: "impact", action, cycle: id, ...f });
  if (error)
    return (
      <p role="alert">
        {error}{" "}
        <button className="plain" onClick={() => reload(refresh + 1)}>
          Retry
        </button>
      </p>
    );
  if (!data) return <p>Loading assessments…</p>;
  return (
    <div className="impactHub">
      <div className="buttons">
        <b>{staff ? "Assessment desk" : "Citizen participation"}</b>
        <button className="plain" onClick={() => reload(refresh + 1)}>
          Refresh
        </button>
        {staff && <a href="/participate">Participant view →</a>}
      </div>
      {admin && <Start data={data} send={send} />}
      <section className="portalCard">
        <label>
          Project and reporting year
          <select
            value={id}
            onChange={(e) => {
              set(undefined);
              select(e.target.value);
            }}
          >
            <option value="">Select an assessment</option>
            {data.cycles
              .filter((c) => c.state === "Open")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
          </select>
        </label>
        {!data.cycles.some((c) => c.state === "Open") && (
          <p>No assessments are open for contributions.</p>
        )}
        {id && data.unavailable && (
          <p role="alert">
            Closed or project evidence changed. Assessment withheld.
          </p>
        )}
        {admin &&
          id &&
          data.cycles.some((c) => c.id === id && c.state === "Open") && (
            <details>
              <summary>End this round</summary>
              <button className="plain" onClick={() => send("close")}>
                Close assessment and stop participation
              </button>
            </details>
          )}
      </section>
      {id && !data.unavailable && (
        <div className="columns" key={id}>
          <div>
            {staff && data.card ? (
              <Score data={data} send={send} review={review} />
            ) : (
              <Contribute data={data} send={send} />
            )}
          </div>
          <div>
            <section className="portalCard">
              <h2>Questionnaires</h2>
              {staff && me.permissions.includes("research") && data.card && (
                <Submit
                  label="Create draft"
                  save={(f) =>
                    send("survey", {
                      lang: f.get("lang"),
                      audience: f.get("audience"),
                      ai: f.has("ai"),
                      hash: data.card?.hash,
                    })
                  }
                >
                  <label>
                    Audience
                    <select name="audience">
                      {data.audiences.map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Language
                    <select name="lang">
                      {Object.entries(data.languages).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <input type="checkbox" name="ai" />
                    Request one budgeted AI rewrite of missing evidence
                    questions
                  </label>
                </Submit>
              )}
              {!data.forms?.length && <p>No questionnaires available.</p>}
            </section>
            {data.forms
              ?.filter((s) => staff || s.state === "Open")
              .map((s) => (
                <Questionnaire
                  s={s}
                  staff={staff}
                  review={review}
                  key={s.id}
                  send={send}
                />
              ))}
            {review && <Inbox data={data} send={send} />}
          </div>
        </div>
      )}
      {!staff && (
        <section className="portalCard">
          <h2>My submissions</h2>
          {!data.mine.length && <p>No contributions yet.</p>}
          {data.mine.map((r) => (
            <details key={r.id}>
              <summary>
                {r.kind} · {r.state} · {new Date(r.at).toLocaleDateString()}
              </summary>
              <p>{data.cycles.find((c) => c.id === r.cycle)?.label}</p>
              <small>Receipt {r.digest}</small>
              {r.note !== "-" && <p>{r.note}</p>}
              {r.state !== "Withdrawn" && (
                <button
                  className="plain"
                  onClick={() => send("withdraw", { id: r.id, cycle: r.cycle })}
                >
                  Withdraw and remove submission content
                </button>
              )}
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
