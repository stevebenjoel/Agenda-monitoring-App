import { useEffect, useState, type ReactNode } from "react";
import {
  Trophy,
  CalendarDays,
  Users,
  Vote,
  Scale,
  ShieldCheck,
  Medal,
} from "lucide-react";
import "./impact.css";
import "./awards.css";

const dates = {
  start: "Nominations start",
  open: "Voting opens",
  close: "Voting closes",
  appeals: "Appeals close",
  ceremony: "Ceremony",
};
const keys = Object.keys(dates) as (keyof typeof dates)[];
type Rules = Record<keyof typeof dates, number> & {
  year: number;
  period: number;
  area: string;
  category: string;
  threshold: number;
  quorum: number;
  judges: number;
  weights: number[];
};
type Card = {
  id: string;
  name: string;
  title: string;
  country: string;
  methodology: number;
  score: number;
  hash: string;
  limitations: string;
  topic: string;
  evidence: { criterion: string; value: number; refs: string[] }[];
};
type Cycle = {
  id: string;
  year: number;
  area: string;
  category: string;
  round: number;
  phase: string;
  citation?: {
    recipient: string;
    initiative: string;
    reference: string;
    issuer: string;
    at: number;
    justification: string;
    evidence: string;
  };
};
type State = Cycle & {
  now: number;
  config: Rules;
  roles: string[];
  areas: string[];
  categories: string[];
  channels: string[];
  cycles: Cycle[];
  stale: boolean;
  rulesHash?: string;
  notice?: string;
  candidates: Card[];
  entries: {
    card: Card;
    status: string;
    reason?: string;
    channel?: string;
    review?: string;
  }[];
  receipt?: { reference: string; status: string; at: number };
  reviews: { entry: string; recused: boolean }[];
  selected?: string;
  jury: {
    actor: string;
    entry: string;
    recused: boolean;
    note: string;
    points?: number[];
    ref?: string;
  }[];
  queue: { receipt: string; status: string; at: number }[];
  appeals: {
    id: string;
    receipt?: string;
    note: string;
    resolution?: string;
  }[];
  audit?: string;
  approvals: string[];
  log: {
    at: number;
    actor: string;
    op: string;
    subject: string;
    reason: string;
    hash: string;
  }[];
  result?: {
    issue?: string;
    winner?: string;
    ties?: string[];
    rows?: {
      id: string;
      title: string;
      impact: number;
      jury: number;
      votes: number;
      popularity: number;
      total: number;
    }[];
  };
};
const tabs = [
  "Cycle",
  "Nominations",
  "Public vote",
  "Jury",
  "Integrity",
  "Results",
];
const icons = [CalendarDays, Users, Vote, Scale, ShieldCheck, Medal];
const when = (n: number) => new Date(n).toLocaleString();
const label = (c: Cycle) =>
  [c.year, c.area, c.category, "R" + c.round, c.phase].join(" · ");
const local = (n: number) =>
  new Date(n - new Date(n).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
async function api(body: object) {
  const res = await fetch("/api/awards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Request unavailable. Retry shortly.");
  return data;
}
function download(name: string, data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function evidence(c: Card) {
  return (
    <details>
      <summary>ADII {c.score} / 100 · Review evidence</summary>
      <p>
        {c.topic} · {c.country} · Methodology v{c.methodology}
      </p>
      {c.evidence.map((e) => (
        <p key={e.criterion}>
          {e.criterion} · {e.value.toFixed(2)}
          <small>{e.refs.join(" · ")}</small>
        </p>
      ))}
      <p>{c.limitations}</p>
      <small>Snapshot · {c.hash}</small>
    </details>
  );
}
type Send = (op: string, body: object) => void;
function Action({
  op,
  title,
  send,
  fields = {},
  children,
  confirm,
  note = true,
}: {
  op: string;
  title: string;
  send: Send;
  fields?: object;
  children?: ReactNode;
  confirm?: string;
  note?: boolean;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<
          string,
          string
        >;
        send(op, {
          ...fields,
          confirm: !!f.confirm,
          note: f.note,
          ref: f.ref,
          channel: f.channel,
          ...("first" in f ? { points: [+f.first, +f.second, +f.third] } : {}),
          ...("reference" in f ? { ref: f.reference } : {}),
        });
      }}
    >
      {children}
      {note && (
        <label>
          Decision or reason
          <textarea name="note" required minLength={8} maxLength={400} />
        </label>
      )}
      {confirm && (
        <label>
          <input type="checkbox" name="confirm" required />
          {confirm}
        </label>
      )}
      <button className="primary">{title}</button>
    </form>
  );
}
function Builder({
  s,
  send,
  create,
}: {
  s: State;
  send: Send;
  create: boolean;
}) {
  const r = s.config;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<
          string,
          string
        >;
        send(create ? "create" : "edit", {
          config: {
            year: +f.year,
            period: +f.period,
            area: f.area,
            category: f.category,
            threshold: +f.threshold,
            quorum: +f.quorum,
            judges: +f.judges,
            weights: [+f.w0, +f.w1, +f.w2],
            ...Object.fromEntries(
              keys.map((k) => [k, new Date(f[k]).getTime()]),
            ),
          },
        });
      }}
    >
      <div className="pair">
        {(["year", "period"] as const).map((k, i) => (
          <label key={k}>
            {i ? "Evidence year" : "Award year"}
            <input name={k} type="number" defaultValue={r[k]} required />
          </label>
        ))}
      </div>
      <label>
        Geography
        <select name="area" defaultValue={r.area}>
          {s.areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label>
        Category
        <select name="category" defaultValue={r.category}>
          {s.categories.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      {[
        "Minimum ADII",
        "Valid votes required",
        "Judges per entry",
        "Impact %",
        "Jury %",
        "Public vote %",
      ].map((t, i) => (
        <label className="weight" key={t}>
          {t}
          <input
            type="number"
            name={["threshold", "quorum", "judges", "w0", "w1", "w2"][i]}
            required
            defaultValue={[r.threshold, r.quorum, r.judges, ...r.weights][i]}
          />
        </label>
      ))}
      <p>Local times · keep all dates within the award year in UTC.</p>
      {keys.map((k) => (
        <label key={k}>
          {dates[k]}
          <input
            type="datetime-local"
            required
            name={k}
            defaultValue={local(r[k])}
          />
        </label>
      ))}
      <button className="primary">
        {create ? "Create draft" : "Save rules"}
      </button>
    </form>
  );
}
export default function Awards({ impact }: { impact: () => void }) {
  const [s, set] = useState<State>(),
    [actor, desk] = useState("Coordinator"),
    [busy, wait] = useState(false),
    [tab, go] = useState(0),
    [message, say] = useState(""),
    [error, fail] = useState(""),
    [pass, grant] = useState<{ token: string; until: number }>();
  async function load(id?: string, who = actor) {
    wait(true);
    fail("");
    say("");
    grant(undefined);
    try {
      const state = await api({ op: "view", id, actor: who });
      set(state);
      desk(who);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  if (!s)
    return (
      <div className="panel">
        {error || "Opening awards…"}
        {error && <button onClick={() => load()}>Retry</button>}
      </div>
    );
  const r = s.config,
    p = s.phase,
    isVote = actor.startsWith("Voter"),
    judge = actor.startsWith("Juror"),
    admin = actor === "Coordinator",
    slate = s.entries.filter((e) => e.status === "Shortlisted"),
    independent =
      "I have reviewed the evidence and declare no conflict of interest.";
  const send: Send = async (op, body) => {
    wait(true);
    fail("");
    say("");
    try {
      const result = await api({ id: s.id, actor, op, ...body });
      if (op === "ticket") {
        grant(result);
        say("Pass issued. Select one initiative and confirm.");
        return;
      }
      grant(undefined);
      set(
        await api({
          op: "view",
          id: op === "create" ? result.id : s.id,
          actor,
        }),
      );
      say(
        op === "vote"
          ? "Ballot recorded. Keep your receipt."
          : "Decision saved in this local round.",
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  };
  const a = (
    op: string,
    title: string,
    fields = {},
    confirm?: string,
    children?: ReactNode,
    note = true,
  ) => <Action {...{ op, title, fields, confirm, children, note, send }} />;
  const juryOpen = p === "Jury & appeals";
  const citation = s.citation;
  return (
    <div className="impact awards">
      <fieldset disabled={busy}>
        <div className="awardscope">
          <label>
            Award round
            <select value={s.id} onChange={(e) => load(e.target.value)}>
              {s.cycles.map((c) => (
                <option value={c.id} key={c.id}>
                  {label(c)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Simulated desk
            <select value={actor} onChange={(e) => load(s.id, e.target.value)}>
              {s.roles.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <button className="quiet" onClick={() => load(s.id)}>
            Refresh
          </button>
        </div>
        <section className="panel result ribbon">
          <Trophy size={42} aria-hidden="true" />
          <div>
            <small>
              {s.year} · {s.area} · Round {s.round}
            </small>
            <h2>{s.category}</h2>
            <small>
              {p} · {slate.length} shortlisted
            </small>
          </div>
          <div className="mix">
            {["Impact", "Jury", "Public vote"].map((l, i) => (
              <div key={l}>
                <b>{r.weights[i]}%</b>
                <small>{l}</small>
              </div>
            ))}
          </div>
        </section>
        <nav className="impactnav">
          {tabs.map((t, i) => {
            const Icon = icons[i];
            return (
              <button
                key={t}
                aria-pressed={tab === i}
                onClick={() => {
                  go(i);
                  say("");
                  fail("");
                }}
              >
                <Icon />
                {t}
              </button>
            );
          })}
        </nav>
        <p className="notice">
          Local rehearsal · Fictional records only. Desks simulate different
          people. No identity verification, paid participation or external
          publication.
        </p>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        {s.stale && (
          <p role="alert">
            Evidence has changed. Voting and approval are blocked. Review the
            assessment and restart the round if needed.
          </p>
        )}
        {s.notice && <p role="alert">{s.notice}</p>}
        <div
          className="impactgrid"
          key={[s.id, actor, tab, p, s.log.length].join("-")}
        >
          {tab === 0 && (
            <>
              <section className="panel">
                <h2>Annual calendar</h2>
                <p>
                  Proposed sequence for 2027 · Discovery in Q1, evidence review
                  in Q2 and eligibility in Q3. The dates below govern this
                  round.
                </p>
                {keys.map((k) => (
                  <div key={k} className="milestone">
                    <strong>{dates[k]}</strong>
                    <div>
                      {when(r[k])}
                      <small>{new Date(r[k]).toUTCString()}</small>
                    </div>
                  </div>
                ))}
                {admin && p === "Draft" && (
                  <>
                    <details>
                      <summary>Edit cycle and weights</summary>
                      <Builder s={s} send={send} create={false} />
                    </details>
                    {a(
                      "schedule",
                      "Freeze and schedule",
                      {},
                      "I approve the saved rules and schedule for this rehearsal.",
                    )}
                  </>
                )}
                {admin && (
                  <details>
                    <summary>New category or annual cycle</summary>
                    <Builder s={s} send={send} create />
                  </details>
                )}
                {actor === "Chair" &&
                  ((p === "Locked" && s.stale) ||
                    [
                      "Draft",
                      "Scheduled",
                      "Nominations",
                      "Voting",
                      "Jury & appeals",
                      "Audit",
                    ].includes(p)) &&
                  a(
                    "cancel",
                    "Cancel round with notice",
                    {},
                    "I understand that this permanently closes this round.",
                  )}
              </section>
              <section className="panel">
                <h2>Recognition rules</h2>
                <h3>Eligibility</h3>
                <p>
                  Minimum ADII {r.threshold} from a current {r.period}{" "}
                  assessment. Only verified non-electoral initiatives can enter.
                  Each geography and category runs independently. No automatic
                  promotion or sponsor preference.
                </p>
                <h3>Public vote</h3>
                <p>
                  One ballot per voter in this round. Minimum {r.quorum} valid
                  votes. Each initiative receives 100 × its valid votes divided
                  by the highest valid count. Totals remain hidden until close.
                </p>
                <h3>Independent jury</h3>
                <p>
                  At least {r.judges} judges per initiative. Each scores
                  delivery, equity and durability equally from 0 to 100. Their
                  mean contributes {r.weights[1]}%. Conflicted judges must
                  recuse.
                </p>
                <h3>Decision</h3>
                <p>
                  No quorum means no award. Ties go to higher ADII, then jury
                  score, then documented agreement by the Chair and Trustee. The
                  Auditor must clear appeals and ballots before approval.
                </p>
                <small>
                  {s.rulesHash
                    ? "Frozen rules · " + s.rulesHash
                    : "Proposed weights and dates await approval."}
                </small>
              </section>
            </>
          )}

          {tab === 1 && (
            <>
              <section className="panel">
                <h2>Eligible assessments</h2>
                <p>
                  Voters and the Coordinator submit nominations. Reviewer
                  confirms consent, evidence and eligibility before voting
                  opens. The shortlist then locks.
                </p>
                {!admin &&
                actor !== "Reviewer" &&
                !(isVote && p === "Nominations") ? (
                  <p>
                    Switch to Coordinator or Reviewer to inspect assessments.
                  </p>
                ) : (
                  <>
                    {!s.candidates.length && (
                      <p>
                        No eligible assessments for this cohort. Save a current{" "}
                        {r.period} scorecard with ADII of at least {r.threshold}
                        .
                      </p>
                    )}
                    {s.candidates.map((c) => (
                      <div className="revision" key={c.id}>
                        <h3>{c.title}</h3>
                        <p>{c.name}</p>
                        {evidence(c)}
                        {(admin || isVote) &&
                          p === "Nominations" &&
                          !s.entries.some((e) => e.card.id === c.id) &&
                          a(
                            "nominate",
                            "Submit nomination",
                            { entry: c.id },
                            "This is an unpaid, non-electoral nomination with permission.",
                            <label>
                              Nomination source
                              <select name="channel">
                                {s.channels
                                  .filter(
                                    (t) => admin || t !== "Research discovery",
                                  )
                                  .map((t) => (
                                    <option key={t}>{t}</option>
                                  ))}
                              </select>
                            </label>,
                          )}
                      </div>
                    ))}
                    <button className="link" onClick={impact}>
                      Open impact assessments →
                    </button>
                  </>
                )}
              </section>
              <section className="panel">
                <h2>Nomination register</h2>
                {!s.entries.length && <p>No nominations in this round.</p>}
                {s.entries.map((e) => (
                  <div className="revision" key={e.card.id}>
                    <h3>
                      {e.card.title} · {e.status}
                    </h3>
                    <p>
                      {e.channel} {e.reason}
                    </p>
                    <p>{e.review}</p>
                    {evidence(e.card)}
                    {actor === "Reviewer" &&
                      p === "Nominations" &&
                      e.status === "Pending" && (
                        <>
                          {a(
                            "shortlist",
                            "Approve shortlist entry",
                            { entry: e.card.id },
                            "I independently confirmed evidence, consent, non-political eligibility and no conflict.",
                          )}
                          <details>
                            <summary>Reject nomination</summary>
                            {a(
                              "reject",
                              "Reject entry",
                              { entry: e.card.id },
                              independent,
                            )}
                          </details>
                        </>
                      )}
                  </div>
                ))}
              </section>
            </>
          )}
          {tab === 2 && (
            <>
              <section className="panel">
                <h2>Public shortlist</h2>
                {!slate.length && (
                  <p>No eligible initiatives have been shortlisted.</p>
                )}
                {slate.map(({ card: c }) => (
                  <div className="revision" key={c.id}>
                    <h3>{c.title}</h3>
                    <p>
                      {c.name} · {c.country}
                    </p>
                    {evidence(c)}
                    {pass &&
                      a(
                        "vote",
                        "Confirm vote for " + c.title,
                        { entry: c.id, token: pass.token },
                        "I reviewed the evidence and confirm my single, final choice.",
                        null,
                        false,
                      )}
                  </div>
                ))}
              </section>
              <section className="panel">
                <h2>Your ballot</h2>
                <p>
                  {when(r.open)} – {when(r.close)}
                </p>
                <p>
                  Choose a Voter desk to rehearse. A temporary pass cannot
                  establish a unique human. A receipt confirms registration
                  without disclosing the choice.
                </p>
                {s.receipt ? (
                  <>
                    <h3>
                      {s.receipt.status} · {when(s.receipt.at)}
                    </h3>
                    <p>Receipt · {s.receipt.reference}</p>
                  </>
                ) : isVote && p === "Voting" && !!slate.length && !s.stale ? (
                  <>
                    {pass && <p>Pass expires {when(pass.until)}</p>}
                    {a(
                      "ticket",
                      pass ? "Renew pass" : "Request voter pass",
                      {},
                      "I am eligible, consent and have received no inducement.",
                      null,
                      false,
                    )}
                  </>
                ) : (
                  <p>
                    {p === "Voting"
                      ? "Select a voter and check shortlist availability."
                      : "Ballot closed."}
                  </p>
                )}
                {isVote &&
                  juryOpen &&
                  !s.appeals.length &&
                  a("appeal", "Submit appeal")}
                {isVote &&
                  s.appeals.map((v) => (
                    <p key={v.id}>Appeal · {v.resolution ?? "Pending"}</p>
                  ))}
              </section>
            </>
          )}
          {tab === 3 && (
            <>
              <section className="panel">
                <h2>Independent judging</h2>
                <p>
                  Each of five simulated jurors is assigned the complete
                  shortlist. Switch to a Juror desk after voting closes. Cite
                  one verified source per initiative or recuse with a reason.
                </p>
                <p>
                  Score each dimension from 0 (unsupported) to 50 (partial
                  delivery) to 100 (fully demonstrated). The decision locks on
                  submission.
                </p>
                <p>Review closes {when(r.appeals)}.</p>
              </section>
              <section className="panel">
                <h2>Jury assignments</h2>
                {!slate.length && <p>Waiting for an approved shortlist.</p>}
                {slate.map(({ card: c }) => {
                  const decision = s.reviews.find((j) => j.entry === c.id);
                  return (
                    <div className="revision" key={c.id}>
                      <h3>{c.title}</h3>
                      {evidence(c)}
                      {decision ? (
                        <p>
                          {decision.recused
                            ? "Recused"
                            : "Assessment submitted"}
                        </p>
                      ) : (
                        judge &&
                        juryOpen && (
                          <>
                            {a(
                              "judge",
                              "Submit assessment",
                              { entry: c.id },
                              independent,
                              <>
                                {["Delivery", "Equity", "Durability"].map(
                                  (t, i) => (
                                    <label key={t}>
                                      {t}
                                      <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        required
                                        name={["first", "second", "third"][i]}
                                      />
                                    </label>
                                  ),
                                )}
                                <label>
                                  Evidence citation
                                  <select name="reference">
                                    {c.evidence.flatMap((e) =>
                                      e.refs.map((id) => (
                                        <option value={id} key={id}>
                                          {e.criterion} · {id.slice(0, 8)}
                                        </option>
                                      )),
                                    )}
                                  </select>
                                </label>
                              </>,
                            )}
                            <details>
                              <summary>Declare a conflict</summary>
                              {a("recuse", "Recuse myself", { entry: c.id })}
                            </details>
                          </>
                        )
                      )}
                    </div>
                  );
                })}
              </section>
            </>
          )}
          {tab === 4 && (
            <>
              <section className="panel">
                <h2>Ballot review</h2>
                <p>
                  Only Integrity and Auditor desks see anonymized receipts after
                  close. Six or more submissions in one minute trigger holds on
                  additional ballots. Review individually before certification.
                </p>
                {s.queue.map((b) => (
                  <div className="revision" key={b.receipt}>
                    <strong>
                      {b.status} · {when(b.at)}
                    </strong>
                    <p>{b.receipt}</p>
                    {actor === "Integrity" &&
                      !s.audit &&
                      (juryOpen || p === "Audit") &&
                      (b.status === "Held" ? (
                        <>
                          {a("release", "Restore ballot", {
                            reference: b.receipt,
                          })}
                          {a("exclude", "Exclude ballot", {
                            reference: b.receipt,
                          })}
                        </>
                      ) : (
                        a("hold", "Suspend for review", {
                          reference: b.receipt,
                        })
                      ))}
                  </div>
                ))}
                <h3>Appeals</h3>
                {!s.appeals.length && <p>No appeals to review.</p>}
                {s.appeals.map((v) => (
                  <div key={v.id}>
                    <p>
                      {v.note} · {v.receipt}
                    </p>
                    {v.resolution ||
                      (actor === "Integrity" &&
                        a("resolve", "Resolve appeal", { reference: v.id }))}
                  </div>
                ))}
              </section>
              <section className="panel">
                <h2>Audit trail</h2>
                <p>
                  Independent audit follows jury review and appeals. The record
                  retains the original ballot and every status change.
                </p>
                {s.jury.map((j) => (
                  <details key={j.actor + j.entry}>
                    <summary>
                      {j.actor} ·{" "}
                      {slate.find((e) => e.card.id === j.entry)?.card.title}
                    </summary>
                    <p>
                      {j.recused ? "Recused" : j.points?.join(" / ")} · {j.note}
                    </p>
                    <small>{j.ref}</small>
                  </details>
                ))}
                {s.audit ? (
                  <small>Audit · {s.audit}</small>
                ) : (
                  actor === "Auditor" &&
                  p === "Audit" &&
                  a("audit", "Certify audit", {}, independent)
                )}
                {!!s.log.length && (
                  <button
                    className="link"
                    onClick={() => download("audit-" + s.id, s)}
                  >
                    Download review packet
                  </button>
                )}
                {s.log
                  .slice()
                  .reverse()
                  .map((e) => (
                    <details key={e.hash}>
                      <summary>
                        {e.op} · {e.actor}
                      </summary>
                      <p>
                        {when(e.at)} · {e.subject}
                      </p>
                      <p>{e.reason}</p>
                      <small>{e.hash}</small>
                    </details>
                  ))}
              </section>
            </>
          )}
          {tab === 5 && (
            <>
              <section className="panel">
                <h2>
                  {s.approvals.length === 2
                    ? "Locked results"
                    : "Provisional results"}
                </h2>
                {!s.result && (
                  <p>
                    Results are hidden during voting. Staff can review
                    provisional totals after close.
                  </p>
                )}
                {s.result?.issue && <p>{s.result.issue}</p>}
                {s.result?.rows?.map((v) => (
                  <div key={v.id} className="revision">
                    <h3>
                      {v.title} · {v.total.toFixed(2)}
                      {s.selected === v.id &&
                        (s.approvals.length === 2
                          ? " · Winner"
                          : " · Proposed")}
                    </h3>
                    <p>
                      ADII {v.impact} · Jury {v.jury.toFixed(2)} · {v.votes}{" "}
                      valid votes ({v.popularity.toFixed(2)} normalized)
                    </p>
                    {p === "Audit" &&
                      s.audit &&
                      ["Chair", "Trustee"].includes(actor) &&
                      !s.approvals.includes(actor) &&
                      (!s.selected || s.selected === v.id) &&
                      s.result?.ties?.includes(v.id) &&
                      a(
                        "approve",
                        "Approve " + v.title,
                        { entry: v.id },
                        independent,
                      )}
                  </div>
                ))}
                <p>
                  Audit {s.audit ? "certified" : "pending"} ·{" "}
                  {s.approvals.length} of 2 approvals
                </p>
                {p === "Locked" &&
                  admin &&
                  a(
                    "publish",
                    "Publish local citation",
                    {},
                    "I checked the ceremony date and justification.",
                  )}
                {citation && (
                  <div className="citation">
                    <Trophy />
                    <p>{label(s)}</p>
                    <h3>
                      {p} · {citation.recipient}
                    </h3>
                    <p>
                      {citation.initiative} · {when(citation.at)}
                    </p>
                    <p>{citation.justification}</p>
                    <small>
                      {citation.issuer} · Independent recognition only. No AU
                      certification.
                    </small>
                    <p>{citation.reference}</p>
                    <small>{citation.evidence}</small>
                    <button className="link" onClick={() => window.print()}>
                      Print citation / save PDF
                    </button>
                    <button
                      className="link"
                      onClick={() =>
                        download(citation.reference, {
                          citation,
                          status: p,
                          notice: s.notice,
                          config: r,
                          results: s.result,
                          slate,
                        })
                      }
                    >
                      Evidence packet
                    </button>
                  </div>
                )}
                {p === "Published" &&
                  actor === "Chair" &&
                  a("revoke", "Revoke citation with notice")}
              </section>
              <section className="panel">
                <h2>Awards archive</h2>
                {s.cycles.some((c) => c.year === s.year && c.citation) && (
                  <button
                    className="link"
                    onClick={() =>
                      download(
                        "awards-" + s.year,
                        s.cycles.filter((c) => c.year === s.year && c.citation),
                      )
                    }
                  >
                    Download {s.year} citation register
                  </button>
                )}
                {!s.cycles.some((c) => c.citation) && (
                  <p>No citations have been issued.</p>
                )}
                {s.cycles
                  .filter((c) => c.citation)
                  .map((c) => (
                    <button
                      className="row"
                      key={c.id}
                      onClick={() => load(c.id)}
                    >
                      {c.citation?.recipient} · {label(c)}
                    </button>
                  ))}
              </section>
            </>
          )}
        </div>
      </fieldset>
    </div>
  );
}
