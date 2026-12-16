import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  Award,
  SlidersHorizontal,
  MessageSquarePlus,
  ClipboardCheck,
  FileQuestion,
  Download,
  ArrowUpRight,
  ShieldCheck,
  Plus,
  Check,
} from "lucide-react";
import type { Intelligence } from "./Intelligence";
import "./impact.css";
type Measure = {
  criterion: number;
  actual: number;
  target: number;
  baseline: number;
  locator: string;
};
type RecordBase = {
  id: string;
  status: string;
  created: number;
  history: { desk: string; status: string; at: number; note: string }[];
};
type Scope = { org: string; project: string; period: number };
type Rule = RecordBase & {
  version: number;
  weights: number[];
  scope: string;
  excludeScale: boolean;
  rationale: string;
};
type Submission = RecordBase &
  Scope & {
    type: string;
    desk: string;
    description: string;
    date: string;
    anonymous: boolean;
    hash: string;
    attachment?: { content: string };
    measure?: Measure;
    answers?: Record<string, string>;
    form?: string;
  };
type Survey = RecordBase &
  Scope & {
    version: number;
    audience: string;
    lang: string;
    mode: string;
    expires?: number;
    fields: {
      key: number;
      question: string;
      kind: string;
      conditional: boolean;
    }[];
  };
type Card = Scope & {
  goals: { goal: string; state: string }[];
  name: string;
  title: string;
  topic: string;
  rule: Rule | null;
  hash: string;
  weightCovered: number;
  denominator: number;
  issues: string[];
  score: number | null;
  rows: {
    index: number;
    weight: number;
    applicable: boolean;
    value: number | null;
    state: string;
    citations: {
      id: string;
      measure: Measure;
      reviewer: string;
      reviewed: number;
      hash: string;
    }[];
  }[];
};
type Saved = Card & {
  id: string;
  created: number;
  limitations: string;
  stale: boolean;
};
type State = {
  criteria: { title: string; definition: string; weight: number }[];
  rules: Rule[];
  items: Submission[];
  forms: Survey[];
  card: Card;
  cards: Saved[];
  audiences: string[];
  languages: Record<string, string>;
  sectors: string[];
  types: string[];
  now: number;
};
type Action = (
  body: Record<string, unknown>,
  notice?: string,
) => Promise<boolean>;
type Props = { d: State; act: Action; busy: boolean };
const tabs = [
  "Assessment",
  "Methodology",
  "Participate",
  "Evidence review",
  "Questionnaires",
];
const icons = [
  Award,
  SlidersHorizontal,
  MessageSquarePlus,
  ClipboardCheck,
  FileQuestion,
];
const dates = (n: number) =>
  new Date(n).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const short = (id: string) => id.slice(0, 8);
const button = (event: FormEvent) =>
  ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value;
function log(record: RecordBase) {
  return record.history.map((h, i) => (
    <p key={i}>
      {h.note}
      <small>
        {h.desk} · {h.status} · {dates(h.at)}
      </small>
    </p>
  ));
}
function getForm(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<
    string,
    string
  >;
}
function report(c: Saved, criteria: State["criteria"]) {
  const evidence = c.rows.map((r) => ({
    ...r,
    ...{
      title: criteria[r.index].title,
      definition: criteria[r.index].definition,
    },
  }));
  const file = JSON.stringify(
    {
      notice:
        "Independent local ADII exercise. Synthetic evidence. No AU certification.",
      ...c,
      criteria: evidence,
    },
    null,
    2,
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([file], { type: "application/json" }));
  a.download = "ADII-" + short(c.id) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function Scorecard({
  d,
  act,
  busy,
  go,
  identity,
}: { go: (i: number) => void; identity: () => void } & Props) {
  const c = d.card,
    pct = Math.round((100 * c.weightCovered) / c.denominator);
  return (
    <div className="impactgrid">
      <section className="panel">
        <div className="bar">
          <h2>Development Impact Index</h2>
          <span className="badge">
            {c.rule ? "Version " + c.rule.version : "Proposed weights"}
          </span>
        </div>
        <p>
          {c.topic} · {c.period}
        </p>
        {c.rows.map((r) => (
          <details key={r.index}>
            <summary>
              <span>
                {d.criteria[r.index].title}{" "}
                <small>
                  {r.weight}% weight · {r.state}
                </small>
              </span>
              <strong>{r.value === null ? "—" : r.value.toFixed(1)}</strong>
            </summary>
            <p>
              {d.criteria[r.index].definition}. Multiply by 100 and cap at
              0–100.
            </p>
            {r.citations.map((x) => (
              <p key={x.id}>
                {x.measure.locator} · {x.measure.actual} of {x.measure.target} ·
                baseline {x.measure.baseline}
                <small>
                  {x.reviewer} · {dates(x.reviewed)} · {short(x.id)}
                </small>
              </p>
            ))}
          </details>
        ))}
        <p>
          One independently checked document per applicable criterion. Missing
          evidence leaves the score open.
        </p>
        <button className="link" onClick={() => go(1)}>
          Inspect methodology <ArrowUpRight />
        </button>
        <h3>Agenda 2063 links</h3>
        {c.goals.length ? (
          c.goals.map((g, i) => (
            <p key={i}>
              {g.goal} · {g.state}
            </p>
          ))
        ) : (
          <p>No linked research goals yet.</p>
        )}
        <small>Topic mappings alone cannot establish project impact.</small>
      </section>
      <div>
        <section className="panel result">
          <div className="scoretop">
            <div
              className="donut"
              style={{
                background: "conic-gradient(#e3bd75 " + pct + "%, #35715f 0)",
              }}
            >
              <b>{pct}%</b>
            </div>
            <div>
              <small>Weighted evidence coverage</small>
              <h2>
                {c.score === null
                  ? "Not scored"
                  : c.score.toFixed(2) + " / 100"}
              </h2>
              <small>
                {c.weightCovered} of {c.denominator} applicable points supported
              </small>
            </div>
          </div>
          {c.issues.map((issue) => (
            <p key={issue}>{issue}</p>
          ))}
          {c.issues.some((i) => i.includes("identity")) && (
            <button className="link" onClick={identity}>
              Open institution registry ↗
            </button>
          )}
          {c.score === null ? (
            <button className="primary" onClick={() => go(4)}>
              <FileQuestion size={17} />
              Investigate gaps
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                const f = getForm(e);
                void act(
                  {
                    op: "issue",
                    desk: "Panel",
                    hash: c.hash,
                    note: f.note,
                    independent: !!f.declare,
                  },
                  "Saved immutable scorecard.",
                );
              }}
            >
              <label>
                Attribution, uncertainty and double-counting checks
                <textarea required minLength={10} maxLength={400} name="note" />
              </label>
              <label>
                <input name="declare" type="checkbox" required /> No conflict of
                interest in this test decision.
              </label>
              <button className="primary" disabled={busy}>
                Save scorecard
              </button>
            </form>
          )}
        </section>
        <section className="panel">
          <h2>Saved assessments</h2>
          {!d.cards.length && <p>No snapshots for this selection.</p>}
          {d.cards.map((x) => (
            <div key={x.id}>
              <h3>
                {x.score?.toFixed(2)} ·{" "}
                {x.stale ? "Reassessment required" : "Current"}
              </h3>
              <small>
                {dates(x.created)} · {short(x.hash)}
              </small>
              <p>{x.limitations}</p>
              <button className="link" onClick={() => report(x, d.criteria)}>
                <Download size={15} />
                Alignment record · JSON
              </button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
function Method({ d, act, busy }: Props) {
  const [weights, change] = useState(
      d.card.rule?.weights ?? d.criteria.map((c) => c.weight),
    ),
    [scope, set] = useState(d.card.topic);
  const sum = weights.reduce((a, b) => a + b, 0);
  return (
    <div className="impactgrid">
      <form
        className="panel"
        onSubmit={async (e) => {
          const f = getForm(e);
          await act(
            {
              op: "method",
              desk: "Analyst",
              scope,
              weights,
              excludeScale: !!f.optional,
              rationale: f.note,
            },
            "Draft saved. Freeze it for local use after review.",
          );
        }}
      >
        <div className="bar">
          <h2>Configure rubric</h2>
          <b>{sum} / 100</b>
        </div>
        <label>
          Sector
          <select value={scope} onChange={(e) => set(e.target.value)}>
            {[d.card.topic, "All sectors"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {d.criteria.map((c, i) => (
          <label key={c.title} className="weight">
            <span>
              {c.title}
              <small>{c.definition}</small>
            </span>
            <input
              aria-label={c.title + " weight"}
              type="number"
              value={weights[i]}
              min={1}
              max={100}
              required
              onChange={(e) =>
                change(
                  weights.map((x, j) => (j === i ? Number(e.target.value) : x)),
                )
              }
            />
          </label>
        ))}
        {scope !== "All sectors" && (
          <label>
            <input type="checkbox" name="optional" /> Exclude scalability across
            this sector. Normalize the remaining weights.
          </label>
        )}
        <label>
          Methodology rationale
          <textarea name="note" required minLength={5} maxLength={400} />
        </label>
        <button className="primary" disabled={busy || sum !== 100}>
          Save methodology draft
        </button>
      </form>
      <section className="panel">
        <h2>Version history</h2>
        <p>
          The most recently frozen rule matching the sector or all sectors
          applies. A draft never changes scores.
        </p>
        <p>
          ADII = sum of each applicable percentage × its weight, divided by the
          applicable weight total. Round once to two decimals.
        </p>
        {d.rules
          .slice()
          .reverse()
          .map((r) => (
            <div key={r.id} className="revision">
              <strong>
                v{r.version} · {r.scope} · {r.status}
              </strong>
              <p>{r.rationale}</p>
              <small>
                {r.weights.join(" / ")} ·{" "}
                {r.excludeScale ? "Scalability excluded" : "All required"}
              </small>
              {log(r)}
              {r.status === "Draft" && (
                <form
                  onSubmit={(e) => {
                    const f = getForm(e);
                    void act(
                      { op: "freeze", desk: "Panel", id: r.id, note: f.note },
                      "Methodology frozen for local simulations.",
                    );
                  }}
                >
                  <label>
                    Panel review note
                    <textarea
                      name="note"
                      minLength={5}
                      required
                      maxLength={400}
                    />
                  </label>
                  <button className="primary" disabled={busy}>
                    Freeze for simulation
                  </button>
                </form>
              )}
            </div>
          ))}
      </section>
    </div>
  );
}
function Intake({
  d,
  act,
  busy,
  documentary = false,
}: { documentary?: boolean } & Props) {
  const [criterion, pick] = useState(0),
    [bad, flag] = useState("");
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        const el = e.currentTarget,
          f = getForm(e),
          file = new FormData(el).get("attachment") as File;
        flag("");
        if (
          file.size > 8192 ||
          (file.size && !file.name.toLowerCase().endsWith(".txt"))
        ) {
          flag("Choose a .txt file up to 8 KiB.");
          return;
        }
        const attachment = file.size ? await file.text() : "";
        const ok = await act(
          {
            op: documentary ? "document" : "submit",
            desk: documentary ? "Analyst" : "Citizen",
            date: f.date,
            type: f.type,
            description: f.description,
            attachment,
            consent: !!f.consent,
            anonymous: !!f.anonymous,
            ...(documentary
              ? {
                  criterion,
                  locator: f.locator,
                  actual: +f.actual,
                  target: +f.target,
                  baseline: +(f.baseline || 0),
                }
              : {}),
          },
          documentary
            ? "Document recorded for independent review."
            : "Submission recorded. Check its status in the register.",
        );
        if (ok) {
          el.reset();
          pick(0);
        }
      }}
    >
      <h2>{documentary ? "Documentary evidence" : "Share an observation"}</h2>
      <p>
        {d.card.title} · {d.card.period}. Fictional records only. Omit names,
        contact details, allegations and precise locations.
      </p>
      {documentary ? (
        <>
          <label>
            Criterion
            <select
              aria-label="Criterion"
              value={criterion}
              onChange={(e) => pick(+e.target.value)}
            >
              {d.criteria.map((c, i) => (
                <option key={i} value={i}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <p>{d.criteria[criterion].definition}</p>
          <label>
            Source title and page or table
            <input name="locator" required minLength={3} maxLength={180} />
          </label>
          <div className="pair">
            {(criterion === 0
              ? ["baseline", "actual", "target"]
              : ["actual", "target"]
            ).map((k) => (
              <label key={k}>
                {k === "target"
                  ? "Target or total"
                  : k === "actual"
                    ? "Verified count"
                    : "Baseline"}
                <input
                  name={k}
                  type="number"
                  required
                  min={k === "target" ? 1 : 0}
                  max={1e9}
                />
              </label>
            ))}
          </div>
        </>
      ) : (
        <label>
          Category
          <select name="type">
            {d.types
              .filter((x) => x !== "Appeal")
              .map((t) => (
                <option key={t}>{t}</option>
              ))}
          </select>
        </label>
      )}
      <label>
        Observation date
        <input
          type="date"
          required
          min={d.card.period + "-01-01"}
          max={
            [
              d.card.period + "-12-31",
              new Date(d.now).toISOString().slice(0, 10),
            ].sort()[0]
          }
          name="date"
        />
      </label>
      <label>
        {documentary ? "Cited excerpt and measurement units" : "Description"}
        <textarea name="description" required minLength={10} maxLength={1000} />
      </label>
      <label>
        Optional text evidence · .txt up to 8 KiB
        <input type="file" name="attachment" accept=".txt,text/plain" />
      </label>
      {!documentary && (
        <label>
          <input type="checkbox" defaultChecked name="anonymous" /> Keep my
          contribution anonymous
        </label>
      )}
      <label>
        <input type="checkbox" required name="consent" /> I consent to local
        storage and review of this fictional material.
      </label>
      {bad && <p role="alert">{bad}</p>}
      <button className="primary" disabled={busy}>
        {documentary ? "Submit document" : "Submit observation"}
      </button>
    </form>
  );
}
function Queue({
  d,
  act,
  busy,
  citizen = false,
}: { citizen?: boolean } & Props) {
  const list = d.items
    .filter((x) => !citizen || x.desk === "Citizen")
    .reverse();
  return (
    <section className="panel">
      <h2>{citizen ? "Submission register" : "Moderation queue"}</h2>
      <p>
        {citizen
          ? "Private local receipts. Participation never provides independent proof."
          : "Only analyst documents can be verified. Citizen and survey responses stay unscored."}
      </p>
      {!list.length && <small>No submissions for this project and year.</small>}
      {list.map((i) => {
        const pending = ["Pending", "Appealed"].includes(i.status);
        const options = citizen
          ? i.status === "Withdrawn"
            ? []
            : i.status === "Rejected"
              ? ["appeal", "withdraw"]
              : ["withdraw"]
          : pending
            ? [i.type === "Document" ? "verify" : "accept", "reject"]
            : ["Verified", "Accepted lead"].includes(i.status)
              ? ["revoke"]
              : [];
        const form = d.forms.find((f) => f.id === i.form);
        return (
          <details key={i.id}>
            <summary>
              {i.type} · {i.status}
              <small>
                {i.date} · {short(i.id)} {i.anonymous ? "· Anonymous" : ""}
              </small>
            </summary>
            <p>{i.description}</p>
            {i.measure && (
              <p>
                {d.criteria[i.measure.criterion].title} · {i.measure.locator}
                <small>
                  Actual {i.measure.actual} · Target {i.measure.target} ·
                  Baseline {i.measure.baseline}
                </small>
              </p>
            )}
            {i.attachment && <pre>{i.attachment.content}</pre>}
            {form &&
              form.fields
                .filter((x) => i.answers?.[x.key] != null)
                .map((x) => (
                  <p key={x.key}>
                    {x.question}
                    <small>{i.answers?.[x.key]}</small>
                  </p>
                ))}
            {i.answers && (
              <p>
                {i.answers[6] === "yes"
                  ? "Check the cited record independently."
                  : "Follow up for a dated source."}{" "}
                Single response · no statistical inference.
              </p>
            )}
            <small>SHA-256 · {i.hash}</small>
            {log(i)}
            {!!options.length && (
              <form
                onSubmit={(e) => {
                  const f = getForm(e);
                  void act(
                    {
                      id: i.id,
                      op: button(e),
                      desk: citizen ? "Citizen" : "Verifier",
                      note: f.note,
                      independent: !!f.check,
                    },
                    "Decision recorded.",
                  );
                }}
              >
                <label>
                  Decision reason
                  <textarea
                    required
                    name="note"
                    minLength={5}
                    maxLength={400}
                  />
                </label>
                {options.includes("verify") && (
                  <label>
                    <input name="check" type="checkbox" /> I checked the
                    original source, scope and counts independently and have no
                    conflict.
                  </label>
                )}
                <div className="impactbuttons">
                  {options.map((op) => (
                    <button
                      className="primary"
                      key={op}
                      value={op}
                      disabled={busy}
                    >
                      {
                        (
                          {
                            verify: "Verify document",
                            accept: "Accept as lead",
                            reject: "Reject",
                            withdraw: "Withdraw",
                            revoke: "Revoke decision",
                            appeal: "Appeal",
                          } as Record<string, string>
                        )[op]
                      }
                    </button>
                  ))}
                </div>
              </form>
            )}
          </details>
        );
      })}
    </section>
  );
}

function Questionnaire({
  d,
  act,
  busy,
  model,
  remaining,
}: Props & { model: boolean; remaining: number }) {
  const [selected, pick] = useState(""),
    [dirty, setDirty] = useState(false),
    [cite, branch] = useState("no");
  const f = d.forms.find((x) => x.id === selected) ?? d.forms.at(-1);
  const [no, yes] = (
    {
      fr: ["Non", "Oui"],
      pt: ["Não", "Sim"],
      ar: ["لا", "نعم"],
      sw: ["Hapana", "Ndiyo"],
    } as Record<string, string[]>
  )[f?.lang ?? ""] ?? ["No", "Yes"];
  useEffect(() => {
    setDirty(false);
    branch("no");
  }, [f?.id]);
  return (
    <div className="impactgrid">
      <section className="panel">
        <h2>Questionnaire builder</h2>
        <p>
          Questions target{" "}
          {d.card.rows.filter((r) => r.applicable && r.value === null).length}{" "}
          unresolved criteria for {d.card.title}. No invitations are sent.
        </p>
        <form
          onSubmit={async (e) => {
            const x = getForm(e);
            if (
              await act(
                {
                  op: "generate",
                  desk: "Analyst",
                  lang: x.lang,
                  audience: x.audience,
                  ai: !!x.ai,
                },
                "Questionnaire drafted for review.",
              )
            )
              pick("");
          }}
        >
          <div className="pair">
            <label>
              Audience
              <select name="audience">
                {d.audiences.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label>
              Language
              <select name="lang">
                {Object.entries(d.languages).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {model ? (
            <label>
              <input type="checkbox" name="ai" disabled={!remaining} /> Use
              local AI · {remaining} calls remaining
            </label>
          ) : (
            <p>Offline gap rules · Generative model disabled</p>
          )}
          <button className="primary" disabled={busy}>
            <Plus size={17} />
            Generate questionnaire
          </button>
        </form>
        <h3>Form versions</h3>
        {d.forms
          .slice()
          .reverse()
          .map((x) => (
            <button
              key={x.id}
              className="row"
              aria-pressed={x.id === f?.id}
              onClick={() => {
                pick(x.id);
                branch("no");
              }}
            >
              v{x.version} · {x.audience} · {d.languages[x.lang]} · {x.status}
            </button>
          ))}
      </section>
      <section className="panel">
        {!f ? (
          <>
            <h2>Question preview</h2>
            <p>
              Generate a draft to review and edit its questions before opening a
              local response.
            </p>
          </>
        ) : (
          <div key={f.id}>
            <h2>
              {f.audience} · v{f.version}
            </h2>
            <p>
              {f.status} · {f.mode} · {d.languages[f.lang]}
            </p>
            {f.status === "Draft" ? (
              <form
                onChange={() => setDirty(true)}
                onSubmit={async (e) => {
                  const x = getForm(e);
                  if (
                    await act(
                      {
                        op: "edit",
                        desk: "Analyst",
                        id: f.id,
                        questions: f.fields.map((t) => x[t.key]),
                      },
                      "New question version saved.",
                    )
                  )
                    pick("");
                }}
              >
                {f.fields.map((t) => (
                  <label key={t.key}>
                    {t.kind}
                    {t.conditional ? " · if yes" : ""}
                    <textarea
                      name={String(t.key)}
                      required
                      minLength={5}
                      maxLength={250}
                      defaultValue={t.question}
                      dir="auto"
                    />
                  </label>
                ))}
                <button className="quiet" disabled={busy}>
                  Save revised version
                </button>
              </form>
            ) : f.status === "Open" && f.expires! > Date.now() ? (
              <form
                onSubmit={async (e) => {
                  const x = getForm(e);
                  const upload = e.currentTarget.elements.namedItem(
                    "attachment",
                  ) as HTMLInputElement;
                  const file = upload.files?.[0];
                  if (
                    file &&
                    (file.size > 8192 ||
                      !file.name.toLowerCase().endsWith(".txt"))
                  ) {
                    upload.setCustomValidity("Choose a .txt file up to 8 KiB.");
                    upload.reportValidity();
                    return;
                  }
                  const answers = Object.fromEntries(
                    f.fields
                      .filter((t) => !t.conditional || x[6] === "yes")
                      .map((t) => [t.key, x[t.key]]),
                  );
                  void act(
                    {
                      op: "respond",
                      attachment: file ? await file.text() : "",
                      desk: "Citizen",
                      id: f.id,
                      consent: !!x.consent,
                      answers,
                    },
                    "Response saved for moderation.",
                  );
                }}
              >
                <small>One local response · expires {dates(f.expires!)}</small>
                <div lang={f.lang} dir={f.lang === "ar" ? "rtl" : "ltr"}>
                  {f.fields
                    .filter((t) => !t.conditional || cite === "yes")
                    .map((t) => (
                      <label key={t.key}>
                        {t.question}
                        {t.kind === "choice" ? (
                          <select
                            name="6"
                            value={cite}
                            onChange={(e) => branch(e.target.value)}
                          >
                            <option value="no">{no}</option>
                            <option value="yes">{yes}</option>
                          </select>
                        ) : t.kind === "count" ? (
                          <input
                            name={String(t.key)}
                            required
                            type="number"
                            min={0}
                            max={999999999}
                          />
                        ) : (
                          <textarea
                            required
                            minLength={3}
                            maxLength={500}
                            name={String(t.key)}
                          />
                        )}
                      </label>
                    ))}
                </div>
                <label>
                  Supporting evidence · optional .txt up to 8 KiB
                  <input
                    type="file"
                    name="attachment"
                    accept=".txt,text/plain"
                    onChange={(e) => e.currentTarget.setCustomValidity("")}
                  />
                </label>
                <label>
                  <input type="checkbox" name="consent" required /> I consent to
                  local review of this fictional, non-personal response.
                </label>
                <button className="primary" disabled={busy}>
                  Submit response
                </button>
              </form>
            ) : (
              <>
                <p>
                  {f.status === "Open"
                    ? "Expired"
                    : f.status === "Answered"
                      ? "View this response in Evidence review."
                      : ""}
                </p>
                {f.fields.map((t) => (
                  <p dir="auto" key={t.key}>
                    {t.question}
                  </p>
                ))}
              </>
            )}
            {log(f)}
            {["Draft", "Open"].includes(f.status) && (
              <form
                onSubmit={(e) => {
                  const x = getForm(e);
                  void act(
                    { op: button(e), desk: "Panel", id: f.id, note: x.note },
                    "Questionnaire status updated.",
                  );
                }}
              >
                <label>
                  Review note for saved questions
                  <textarea
                    name="note"
                    minLength={5}
                    required
                    maxLength={400}
                  />
                </label>
                <div className="impactbuttons">
                  {f.status === "Draft" && (
                    <button
                      className="primary"
                      value="approve"
                      disabled={busy || dirty}
                    >
                      Open local response
                    </button>
                  )}
                  {dirty && (
                    <small>Save your revised questions before approval.</small>
                  )}
                  <button className="quiet" value="close" disabled={busy}>
                    Close form
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
export default function Impact({
  graph,
  model,
  remaining,
  identity,
  refresh,
}: {
  graph: Intelligence;
  model: boolean;
  remaining: number;
  identity: () => void;
  refresh: () => void;
}) {
  const [tab, go] = useState(0),
    [org, pick] = useState(""),
    [project, choose] = useState(""),
    [period, year] = useState(new Date().getFullYear()),
    [data, set] = useState<State>(),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [error, fail] = useState("");
  const institution =
    graph.institutions.find((x) => x.id === org) ?? graph.institutions[0];
  const projects = graph.projects.filter((p) =>
    institution?.projects.includes(p.id),
  );
  const scope = {
    org: institution?.id,
    project: projects.find((p) => p.id === project)?.id ?? projects[0]?.id,
    period,
  };
  const key = JSON.stringify(scope);
  const revision = useRef(0);
  async function request(payload: unknown) {
    const res = await fetch("/api/impact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await res.json();
    if (!res.ok) throw Error(result.error || "Could not save this selection.");
    return result;
  }
  async function load() {
    const rev = ++revision.current;
    try {
      const next = (await request({ ...scope, op: "view" })) as State;
      if (rev === revision.current) set(next);
    } catch (e) {
      if (rev === revision.current) fail((e as Error).message);
    }
  }
  useEffect(() => {
    set(undefined);
    say("");
    fail("");
    if (scope.project) void load();
    return () => {
      revision.current++;
    };
  }, [key, JSON.stringify(graph.edges), institution?.status]);
  async function act(body: Record<string, unknown>, notice = "Saved.") {
    wait(true);
    fail("");
    say("");
    try {
      await request({ ...scope, ...body });
      await load();
      say(notice);
      refresh();
      return true;
    } catch (e) {
      fail((e as Error).message);
      return false;
    } finally {
      wait(false);
      document.querySelector(".impact")?.scrollIntoView({ block: "start" });
    }
  }
  if (!institution)
    return (
      <p>
        No active institutions. Check source permissions in Source discovery.
      </p>
    );
  const d = data && {
    ...data,
    items: data.items.filter(match),
    forms: data.forms.filter(match),
    cards: data.cards.filter(match),
  };
  function match(x: Scope) {
    return (
      x.org === scope.org && x.project === scope.project && x.period === period
    );
  }
  const props = d && { d, act, busy };
  return (
    <div className="impact">
      <nav className="impactnav">
        {tabs.map((title, i) => {
          const I = icons[i];
          return (
            <button
              key={title}
              disabled={busy}
              aria-pressed={i === tab}
              onClick={() => {
                go(i);
                say("");
                fail("");
              }}
            >
              <I />
              {title}
            </button>
          );
        })}
      </nav>
      <div className="scopes">
        <label>
          Institution
          <select
            disabled={busy}
            value={scope.org}
            onChange={(e) => {
              pick(e.target.value);
              choose("");
            }}
          >
            {graph.institutions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {o.country}
              </option>
            ))}
          </select>
        </label>
        <label>
          Project
          <select
            disabled={busy}
            value={scope.project}
            onChange={(e) => choose(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Year
          <select
            value={period}
            disabled={busy}
            onChange={(e) => year(+e.target.value)}
          >
            {Array.from(
              { length: new Date().getFullYear() - 2014 },
              (_, i) => new Date().getFullYear() - i,
            ).map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="notice">
        <ShieldCheck size={16} />
        Synthetic records · Test roles on one device · Independent exercise with
        no AU certification
      </p>
      {msg && (
        <p role="status">
          <Check size={17} />
          {msg}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {props ? (
        <fieldset disabled={busy} key={key}>
          {tab === 0 ? (
            <Scorecard {...props} go={go} identity={identity} />
          ) : tab === 1 ? (
            <Method {...props} />
          ) : tab === 2 ? (
            <div className="impactgrid">
              <Intake {...props} />
              <Queue {...props} citizen />
            </div>
          ) : tab === 3 ? (
            <div className="impactgrid">
              <Intake {...props} documentary />
              <Queue {...props} />
            </div>
          ) : (
            <Questionnaire {...props} model={model} remaining={remaining} />
          )}
        </fieldset>
      ) : (
        !error && <p>Opening assessment…</p>
      )}
    </div>
  );
}
