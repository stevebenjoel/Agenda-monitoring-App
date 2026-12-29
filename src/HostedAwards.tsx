import IndicatorField, { IndicatorLabel } from "./IndicatorField";
import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { api, type Me, type Run } from "../packages/shared/src/Portal";
import "./hostedAwards.css";
type Card = {
  series?: string;
  id: string;
  name: string;
  title: string;
  country: string;
  type: string;
  score: number;
  method: number;
  org?: string;
  projects?: number;
  indicators?: number;
  hash: string;
  source: string;
  locator: string;
  criteria: { applicable: boolean; weight: number; value: number | null }[];
};
type Entry = {
  id: string;
  card: Card;
  current: boolean;
  status: string;
  own: boolean;
  canScreen: boolean;
  canJudge: boolean;
  judged?: string;
  mustRecuse: boolean;
  appeal?: string;
  reason?: string;
  note?: string;
  channel?: string;
};
type Receipt = {
  id: string;
  hash: string;
  status: string;
  appeal?: string;
  reason?: string;
};
const steps = ["start", "open", "close", "appeals", "ceremony"] as const;
const labels = [
  "Nominations begin",
  "Voting begins",
  "Jury and appeals begin",
  "Audit begins",
  "Publication opens",
];
type Round = Record<(typeof steps)[number], number> & {
  id: string;
  year: number;
  category: string;
  area: string;
  period: number;
  phase: string;
  weights: number[];
  threshold: number;
  automatic?: boolean;
  series?: string;
  autoAnnounce?: boolean;
  minimumProjects?: number;
  discovery?: { at?: string; qualified?: number; nominated: number };
  quorum: number;
  judges: number;
  notice?: string;
  blocked: boolean;
  entries: Entry[];
  eligible: { id: string; label: string }[];
  receipt?: Receipt;
  token?: string;
  until: number;
  auditor: boolean;
  integrity: boolean;
  issue?: string;
  certified?: boolean;
  approvals?: number;
  canApprove?: boolean;
  canPublish?: boolean;
  picks?: string[];
  holds?: { id: string; receipt: string }[];
  appeals?: { id: string; reference: string; reason: string; state: string }[];
  log?: { action: string; subject: string; note: string }[];
  reviews?: {
    entry: string;
    recused: boolean;
    points: number[];
    note: string;
    citation: string;
  }[];
  results?: {
    id: string;
    title: string;
    votes: number;
    impact: number;
    jury: number;
    popularity: number;
    total: number;
  }[];
  winner?: string;
  citation?: string;
  published?: string;
};
type View = {
  enabled: boolean;
  areas: string[];
  judges?: { id: string; name: string }[];
  rounds: { id: string; title: string; phase: string }[];
  round?: Round;
};
type Send = (action: string, f?: Record<string, unknown>) => Promise<boolean>;
const stamp = (ms: number) =>
  new Date(ms).toLocaleString() +
  " · " +
  new Date(ms).toISOString().slice(0, 16).replace("T", " ") +
  " UTC";
const criteria = [
  "Outcomes",
  "Alignment",
  "Inclusion",
  "Sustainability",
  "Transparency",
  "Scalability",
];
function Action({
  label,
  save,
  children,
}: {
  label: string;
  save: (f: FormData) => Promise<boolean>;
  children?: ReactNode;
}) {
  const [busy, set] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const el = e.currentTarget;
    set(true);
    try {
      if (await save(new FormData(el))) el.reset();
    } finally {
      set(false);
    }
  }
  return (
    <form onSubmit={submit}>
      {children}
      <button className="solid" disabled={busy}>
        {label}
      </button>
    </form>
  );
}
const Note = ({ label = "Reason" }: { label?: string }) => (
  <label>
    {label}
    <textarea required minLength={12} maxLength={400} name="note" />
  </label>
);
const Confirm = ({ children }: { children: ReactNode }) => (
  <label>
    <input type="checkbox" name="consent" required />
    {children}
  </label>
);
function Builder({ v, send }: { v: View; send: Send }) {
  return (
    <details className="portalCard">
      <summary>Schedule an annual round</summary>
      <p>
        Proposed dates are in UTC. Scheduling freezes this cohort, panel and
        methodology. Assign the Judge role in Accounts before selecting panel
        members.
      </p>
      <Action
        label="Schedule round"
        save={(f) =>
          send("create", {
            ...Object.fromEntries(
              ["year", "period", "threshold", "quorum", "judges"].map((k) => [
                k,
                Number(f.get(k)),
              ]),
            ),
            ...Object.fromEntries(
              steps.map((k) => [k, Date.parse(f.get(k) + "Z")]),
            ),
            area: f.get("area"),
            automatic: f.has("automatic"),
            series: f.get("series"),
            autoAnnounce: f.has("autoAnnounce"),
            minimumProjects: Number(f.get("minimumProjects")),
            category: f.get("category"),
            panel: f.getAll("panel"),
            weights: f.getAll("weight").map(Number),
          })
        }
      >
        <fieldset>
          <legend>Nomination and publication</legend>
          <IndicatorField
            label="Eligibility indicator"
            empty="All verified outcomes"
          />
          <p>
            Choosing an indicator limits this round to linked evidence.
            Automatic nominations recompute annual project scores using only
            that series.
          </p>
          <label>
            <input type="checkbox" name="autoAnnounce" />
            Announce the winner automatically at publication time after
            independent audit and two approvals
          </label>
          <label>
            <input name="automatic" type="checkbox" />
            Automatically nominate institutions from verified annual development
            scores
          </label>
          <p>
            Leave unchecked for individual nominations from assessment
            scorecards. Automatic rounds use one snapshot of published results
            and require independent screening before voting.
          </p>
          <label>
            Minimum verified projects for automatic nominations
            <input
              type="number"
              name="minimumProjects"
              min={1}
              max={300}
              defaultValue={1}
              required
            />
          </label>
        </fieldset>
        <div className="awardGrid">
          <label>
            Award year
            <input required type="number" name="year" defaultValue={2027} />
          </label>
          <label>
            Evidence year
            <input required type="number" name="period" defaultValue={2026} />
          </label>
          <label>
            Geography
            <select name="area">
              {v.areas.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Institution category
            <input
              required
              name="category"
              defaultValue="Development impact"
              maxLength={60}
            />
            <small>
              Use Development impact for all types or the exact registry
              category.
            </small>
          </label>
          {steps.map((k, i) => (
            <label key={k}>
              {labels[i]} (UTC)
              <input
                required
                type="datetime-local"
                name={k}
                defaultValue={
                  "2027-" +
                  ["07-01", "10-01", "11-01", "11-25", "12-15"][i] +
                  "T00:00"
                }
              />
            </label>
          ))}
          <label>
            Minimum impact score
            <input
              type="number"
              min={0}
              max={100}
              defaultValue={60}
              required
              name="threshold"
            />
          </label>
          <label>
            Minimum valid votes
            <input
              type="number"
              min={1}
              max={5000}
              defaultValue={3}
              required
              name="quorum"
            />
          </label>
          <label>
            Minimum judges per nominee
            <input
              type="number"
              min={2}
              max={5}
              defaultValue={2}
              required
              name="judges"
            />
          </label>
          {["Impact", "Jury", "Public vote"].map((s, i) => (
            <label key={s}>
              {s} weight (%)
              <input
                type="number"
                min={1}
                max={98}
                defaultValue={[60, 25, 15][i]}
                required
                name="weight"
              />
            </label>
          ))}
        </div>
        <strong>Independent panel · select up to eight</strong>
        {!v.judges?.length && <p>No judges assigned in Accounts.</p>}
        {v.judges?.map((j) => (
          <label key={j.id}>
            <input type="checkbox" name="panel" value={j.id} />
            {j.name} · {j.id.slice(0, 8)}
          </label>
        ))}
        <Confirm>
          I have checked the rules, deadlines and independence of this panel.
        </Confirm>
      </Action>
    </details>
  );
}
function Appeal({
  id,
  status,
  send,
}: {
  id: string;
  status?: string;
  send: Send;
}) {
  return status ? (
    <p>Appeal · {status}</p>
  ) : (
    <details>
      <summary>Appeal this decision</summary>
      <Action
        label="Submit appeal"
        save={(f) => send("appeal", { id, note: f.get("note") })}
      >
        <Note label="Grounds for review without personal details" />
      </Action>
    </details>
  );
}
function Nominee({ e, r, send }: { e: Entry; r: Round; send: Send }) {
  const { card: c, id } = e;
  return (
    <article className="portalCard">
      <small>
        {e.status} · {c.country} {e.channel && " · " + e.channel}
      </small>
      <h3>{c.name}</h3>
      <p>
        {c.title} {c.series && <IndicatorLabel code={c.series} />}
      </p>
      {e.current ? (
        <details>
          <summary>Impact score {c.score} / 100 · Evidence</summary>
          <p>
            {c.type} · Method v{c.method} · {r.period}
          </p>
          {r.automatic && (
            <>
              <p>
                {c.projects} projects · {c.indicators} indicators · Equal weight
                per project
              </p>
              <a href={"/institutions/" + c.org}>
                Review institutional evidence →
              </a>
            </>
          )}
          {c.criteria.map((row, i) => (
            <p key={i}>
              {criteria[i]} ·{" "}
              {row.applicable
                ? row.value?.toFixed(2) + " / 100 · " + row.weight + "%"
                : "Excluded"}
            </p>
          ))}
          <a href={c.source} target="_blank" rel="noreferrer">
            Source document ↗
          </a>{" "}
          · {c.locator}
          <small>Assessment {c.hash}</small>
        </details>
      ) : (
        <p>Assessment unavailable</p>
      )}
      {e.reason && <p>{e.reason}</p>}
      {e.note && e.note !== "-" && <p>Review · {e.note}</p>}
      {e.canScreen && (
        <Action
          label="Record eligibility decision"
          save={(f) =>
            send("screen", {
              id,
              decision: f.get("decision"),
              note: f.get("note"),
              consent: f.has("consent"),
            })
          }
        >
          <label>
            Eligibility decision
            <select required name="decision" defaultValue="">
              <option value="" disabled>
                Select
              </option>
              <option>Shortlisted</option>
              <option>Rejected</option>
            </select>
          </label>
          <Note />
          <label>
            <input type="checkbox" name="consent" />
            For shortlisting, I verified consent, a non-electoral initiative,
            independent evidence and no conflicts.
          </label>
        </Action>
      )}
      {r.token && e.status === "Shortlisted" && (
        <Action
          label={"Confirm vote for " + c.title}
          save={(f) =>
            send("vote", {
              id,
              until: r.until,
              token: r.token,
              consent: f.has("consent"),
            })
          }
        >
          <Confirm>
            I am eligible and freely choose this{" "}
            {r.automatic ? "institution" : "project"}. This vote is final.
          </Confirm>
        </Action>
      )}
      {e.judged && <p>{e.judged}</p>}
      {e.canJudge && (
        <>
          {!e.mustRecuse && (
            <Action
              label="Submit independent marks"
              save={(f) =>
                send("judge", {
                  id,
                  recused: false,
                  points: f.getAll("points").map(Number),
                  note: f.get("note"),
                  citation: c.hash,
                  consent: f.has("consent"),
                })
              }
            >
              {[
                "Quality of evidence",
                "Durability of benefits",
                "Inclusive delivery",
              ].map((k) => (
                <label key={k}>
                  {k} (0–100)
                  <input
                    type="number"
                    required
                    min={0}
                    max={100}
                    name="points"
                  />
                </label>
              ))}
              <Note label="Rationale and source locator" />
              <Confirm>
                I reviewed the cited assessment and declare no conflict of
                interest.
              </Confirm>
            </Action>
          )}
          <details>
            <summary>Declare a conflict</summary>
            <Action
              label="Recuse from this nominee"
              save={(f) =>
                send("judge", { id, recused: true, note: f.get("note") })
              }
            >
              <Note />
            </Action>
          </details>
        </>
      )}
      {e.own && r.phase === "Jury and appeals" && (
        <Appeal id={id} status={e.appeal} send={send} />
      )}
    </article>
  );
}
function Audit({ r, send }: { r: Round; send: Send }) {
  return (
    <section className="portalCard">
      <h2>Audit and results</h2>
      {r.issue && <p role="alert">{r.issue}</p>}
      {r.holds?.map((b) => (
        <details key={b.id}>
          <summary>Held ballot · {b.id}</summary>
          <p>
            Recent or unconfirmed registration during a burst of votes. Check
            any appeal and corroborating information before deciding. A hold
            alone does not establish fraud.
          </p>
          <small>Receipt {b.receipt}</small>
          {r.integrity && (
            <Action
              label="Record ballot decision"
              save={(f) =>
                send(String(f.get("decision")), {
                  id: b.id,
                  note: f.get("note"),
                })
              }
            >
              <label>
                Decision
                <select required name="decision" defaultValue="">
                  <option value="" disabled>
                    Choose
                  </option>
                  <option>Accept</option>
                  <option>Exclude</option>
                </select>
              </label>
              <Note />
            </Action>
          )}
        </details>
      ))}
      {r.appeals?.map((a) => (
        <details key={a.id}>
          <summary>
            Appeal · {a.state} · {a.reference}
          </summary>
          <p>{a.reason}</p>
          {r.integrity && a.state === "Pending" && (
            <Action
              label="Resolve appeal"
              save={(f) => send("Resolve", { id: a.id, note: f.get("note") })}
            >
              <Note label="Resolution and supporting grounds" />
            </Action>
          )}
        </details>
      ))}
      {r.log?.map((l, i) => (
        <p key={i}>
          {l.action} · {l.subject} · {l.note}
        </p>
      ))}
      {r.reviews?.map((j, i) => (
        <details key={i}>
          <summary>
            Jury record · {j.recused ? "Recused" : j.points.join(" / ")}
          </summary>
          <p>{j.note}</p>
          <small>{j.citation}</small>
        </details>
      ))}
      {r.results?.map((s) => (
        <div className="awardResult" key={s.id}>
          <strong>
            {r.winner === s.id ? "Recipient · " : ""}
            {s.title} · {s.total.toFixed(2)}
          </strong>
          <p>
            Impact {s.impact} · Jury {s.jury.toFixed(2)} · {s.votes} valid votes
            ({s.popularity.toFixed(2)} normalized)
          </p>
        </div>
      ))}
      {r.citation && (
        <>
          <p>Published {stamp(Date.parse(r.published!))}</p>
          <small>Independent citation · {r.citation}</small>
          <a href={"/hall-of-fame/" + r.citation}>
            Verify award and download certificate →
          </a>
        </>
      )}
      {r.auditor && !r.certified && !r.issue && (
        <Action label="Certify independent audit" save={() => send("audit")}>
          <Confirm>
            I have checked original records, jury quorum, holds and appeals.
          </Confirm>
        </Action>
      )}
      {r.certified && (
        <p>Independent audit certified · {r.approvals} of 2 approvals</p>
      )}
      {r.canApprove &&
        r.picks?.map((id) => (
          <Action
            key={id}
            label={"Approve " + r.results?.find((s) => s.id === id)?.title}
            save={(f) => send("approve", { pick: id, note: f.get("note") })}
          >
            <Note label="Panel justification including any tie decision" />
          </Action>
        ))}
      {r.canPublish && (
        <Action label="Publish certified results" save={() => send("publish")}>
          <Confirm>
            Release the recipient and aggregate scores publicly.
          </Confirm>
        </Action>
      )}
    </section>
  );
}
export default function HostedAwards({
  me,
  run,
  revision,
}: {
  me: Me | null;
  run: Run;
  revision: number;
}) {
  const [id, select] = useState(""),
    [data, set] = useState<View>(),
    [error, fail] = useState(""),
    [refresh, reload] = useState(0);
  useEffect(() => {
    let current = true;
    fail("");
    api("awards" + (id ? "/" + id : ""))
      .then((v) => {
        if (current) set(v);
      })
      .catch((e) => {
        if (current) fail(e.message);
      });
    return () => {
      current = false;
    };
  }, [id, revision, refresh]);
  const send: Send = (action, f) =>
    run({ op: "awards", action, round: id, ...f });
  if (error)
    return (
      <p role="alert">
        {error}{" "}
        <button className="plain" onClick={() => reload(refresh + 1)}>
          Retry
        </button>
      </p>
    );
  if (!data) return <p>Loading awards…</p>;
  if (!data.enabled)
    return (
      <section className="portalCard">
        <h2>Annual recognition</h2>
        <p>
          Hosted nominations and voting are offline. No ballots are being
          collected.
        </p>
      </section>
    );
  const r = data.round;
  return (
    <div className="annualDesk">
      <div className="buttons">
        <strong>Independent Agenda 2063 recognition</strong>
        <a className="solid" href="/hall-of-fame">
          Results and Hall of Fame →
        </a>
        <button className="plain" onClick={() => reload(refresh + 1)}>
          Refresh
        </button>
      </div>
      <p>
        Recognition is for development initiatives. No electoral candidates,
        paid nominations or purchased votes. This independent programme has no
        official African Union mandate.
      </p>
      {data.judges && <Builder v={data} send={send} />}
      <section className="portalCard">
        <label>
          Award round
          <select
            value={id}
            onChange={(e) => {
              set(undefined);
              select(e.target.value);
            }}
          >
            <option value="">Choose a year, category and area</option>
            {data.rounds.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} · {s.phase}
              </option>
            ))}
          </select>
        </label>
        {!data.rounds.length && <p>No rounds have been scheduled.</p>}
        {!me?.verified && (
          <a href={me ? "/account" : "/login?return=/awards"}>
            {me ? "Verify your account" : "Sign in to nominate or vote"} →
          </a>
        )}
      </section>
      {r && (
        <div key={r.id}>
          <section className="portalCard">
            <small>
              {r.year} · {r.area} · {r.category}
            </small>
            <h2>{r.phase}</h2>
            {r.series && (
              <p>
                Eligibility limited to <IndicatorLabel code={r.series} />
              </p>
            )}
            {r.autoAnnounce && r.phase !== "Published" && (
              <p>
                Scheduled announcement after audit and two approvals ·{" "}
                {stamp(r.ceremony)}
              </p>
            )}
            {r.automatic && (
              <div className="awardResult">
                <strong>Automatic nominations</strong>
                <p>
                  Published annual scores for {r.period} · at least{" "}
                  {r.minimumProjects} verified{" "}
                  {r.minimumProjects === 1 ? "project" : "projects"} and{" "}
                  {r.threshold} points. Each project counts once. Up to 25
                  nominees enter screening. Ties crossing the limit are held out
                  together.
                </p>
                {r.discovery &&
                  (r.discovery.at ? (
                    <p>
                      Snapshot {new Date(r.discovery.at).toLocaleString()} ·{" "}
                      {r.discovery.qualified} qualified ·{" "}
                      {r.discovery.nominated} nominated
                    </p>
                  ) : r.phase === "Nominations" ? (
                    <p>
                      Waiting for eligible published scores. The system checks
                      every minute.
                    </p>
                  ) : null)}
                <p>
                  Representatives and contributors to shortlisted results cannot
                  vote. Accounts registered during voting require an integrity
                  check.
                </p>
              </div>
            )}
            {r.notice && <p role="alert">{r.notice}</p>}
            {r.blocked && (
              <p role="alert">
                Underlying evidence changed. Voting and results are withheld
                pending review.
              </p>
            )}
            <div className="awardGrid">
              {["Verified impact", "Independent jury", "Public vote"].map(
                (k, i) => (
                  <div key={k} className="awardResult">
                    <strong>{r.weights[i]}%</strong> {k}
                  </div>
                ),
              )}
            </div>
            <details>
              <summary>Schedule and scoring rules</summary>
              {steps.map((k) => (
                <p key={k}>
                  {labels[steps.indexOf(k)]} · {stamp(r[k])}
                </p>
              ))}
              <p>
                Minimum {r.threshold} impact points in {r.period}, {r.quorum}{" "}
                valid votes overall and {r.judges} judges per nominee. Jury
                marks average evidence quality, durability and inclusion. The
                highest vote count receives 100 points and others receive a
                proportional share. Ties use impact, then jury marks, then a
                documented panel decision.
              </p>
              <p>
                One ballot per verified member account per round. Email
                verification cannot prove a unique person. Unusual activity can
                trigger manual review. Live totals remain hidden.
              </p>
            </details>
            {r.token && (
              <small>
                Voting pass expires {stamp(r.until)}. Refresh for a new pass.
              </small>
            )}
            {r.receipt && (
              <div className="awardResult">
                <strong>Ballot recorded · {r.receipt.status}</strong>
                <small>Receipt {r.receipt.hash}</small>
                {r.receipt.reason && <p>Review · {r.receipt.reason}</p>}
                {r.receipt.status === "Held" && (
                  <p>
                    Awaiting independent review. You can appeal during the jury
                    and appeals period.
                  </p>
                )}
                {r.phase === "Jury and appeals" && (
                  <Appeal
                    id={r.receipt.id}
                    status={r.receipt.appeal}
                    send={send}
                  />
                )}
              </div>
            )}
          </section>
          {!r.automatic &&
            r.phase === "Nominations" &&
            (me?.role === "Member" || me?.permissions.includes("research")) && (
              <section className="portalCard">
                <h2>Nominate an institution</h2>
                {r.eligible.length ? (
                  <Action
                    label="Submit nomination"
                    save={(f) =>
                      send("nominate", {
                        assessment: f.get("assessment"),
                        channel: f.get("channel"),
                        note: f.get("note"),
                        consent: f.has("consent"),
                      })
                    }
                  >
                    <label>
                      Eligible project
                      <select name="assessment" required defaultValue="">
                        <option value="" disabled>
                          Choose a verified project
                        </option>
                        {r.eligible.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Nomination channel
                      <select name="channel">
                        <option>Citizen</option>
                        <option>Institution</option>
                        <option>Self-nomination</option>
                        {me?.permissions.includes("research") && (
                          <option>Research discovery</option>
                        )}
                      </select>
                    </label>
                    <Note label="Evidence supporting recognition" />
                    <Confirm>
                      I consent to review and have authority for any
                      representation I claim.
                    </Confirm>
                  </Action>
                ) : (
                  <p>No eligible projects are available for nomination.</p>
                )}
              </section>
            )}
          {r.phase === "Voting" &&
            !r.entries.some((e) => e.status === "Shortlisted") && (
              <p>No eligible nominees were shortlisted.</p>
            )}
          <div className="awardGrid">
            {r.entries.map((e) => (
              <Nominee key={e.id} e={e} r={r} send={send} />
            ))}
          </div>
          {(r.results || r.approvals !== undefined) && (
            <Audit r={r} send={send} />
          )}
          {data.judges && !["Cancelled", "Revoked"].includes(r.phase) && (
            <details className="portalCard">
              <summary>Cancel round or revoke recognition</summary>
              <Action
                label={
                  r.phase === "Published" ? "Revoke citation" : "Cancel round"
                }
                save={(f) => send("cancel", { note: f.get("note") })}
              >
                <Note label="Public notice" />
                <Confirm>I understand this decision is permanent.</Confirm>
              </Action>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
