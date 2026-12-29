import { useEffect, useState, type FormEvent } from "react";
import { api, type Me } from "../../../packages/shared/src/Portal";
import { countries } from "../../../src/atlasData";
import "../../../src/case-desk.css";

type Row = {
  $id: string;
  title: string;
  kind: string;
  summary: string;
  stage: string;
  country: string;
  reference: string;
  parent: string;
  source: string;
  occurred: string;
  revision: number;
  state: string;
  author: string;
  owner: string;
  reviewer: string;
  due: string;
  priority: string;
};
type Hint = {
  source: string;
  country: string;
  id: string;
  host: string;
  date: string;
  agency: string;
};
type View = {
  records?: Row[];
  more?: boolean;
  next?: string;
  kinds?: string[];
  stages?: string[];
  levels?: string[];
  states?: string[];
  items?: Hint[];
  runs?: {
    $id: string;
    task: string;
    argument: string;
    state: string;
    result: string;
    updated: string;
    links?: Hint[];
  }[];
  messages?: {
    id: string;
    kind: string;
    at: string;
    state: string;
    attempts: number;
  }[];
  staff?: { id: string; name: string }[];
};
const tasks = [
  "Search archive",
  "Audit indicators",
  "Refresh indicator",
  "Rescan archive",
  "Reindex drafts",
];
function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
}
const options = (items: string[] = []) =>
  items.map((v) => <option key={v}>{v}</option>);
function RecordHistory({ id, revision }: { id: string; revision: number }) {
  const [rows, set] = useState<
      { actor: string; action: string; at: string; note: string }[]
    >([]),
    [error, fail] = useState("");
  useEffect(() => {
    let ok = true;
    api("admin/desk", { action: "history", id })
      .then((r) => {
        if (ok) set(r.entries);
      })
      .catch((e) => {
        if (ok) fail(e.message);
      });
    return () => {
      ok = false;
    };
  }, [id, revision]);
  return (
    <section>
      <h4>Activity</h4>
      {error}
      <ol>
        {rows.map((r, i) => (
          <li key={i}>
            {r.at.slice(0, 16)} · {r.actor} · {r.action} — {r.note}
          </li>
        ))}
      </ol>
    </section>
  );
}
export default function CaseDesk({ me }: { me: Me }) {
  const [tab, select] = useState("list"),
    [kind, filter] = useState(""),
    [state, status] = useState(""),
    [mine, own] = useState(false),
    [after, page] = useState(""),
    [view, set] = useState<View>({}),
    [rev, reload] = useState(0),
    [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [expanded, open] = useState(""),
    [draft, edit] = useState(""),
    [hint, prefill] = useState<Partial<Hint>>({}),
    [task, choose] = useState(tasks[0]);
  const can = (p: string) => me.permissions.includes(p),
    admin = can("manage"),
    review = can("review"),
    writer = review || can("research") || can("field");
  useEffect(() => {
    let ok = true;
    set({});
    api("admin/desk", { action: tab, after, kind, state, mine })
      .then((v) => {
        if (ok) set(v);
      })
      .catch((e) => {
        if (ok) say(e.message);
      });
    return () => {
      ok = false;
    };
  }, [tab, after, kind, state, mine, rev]);
  function change(t: string) {
    select(t);
    page("");
    open("");
    say("");
    edit("");
    filter("");
    status("");
    own(false);
  }
  async function save(x: object) {
    if (busy) return;
    wait(true);
    say("");
    try {
      const r = await api("admin/desk", x);
      edit("");
      open("");
      page("");
      reload((n) => n + 1);
      say("Saved · " + r.id);
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function start(h: Partial<Hint> = {}) {
    change("list");
    prefill(h);
    edit(can("field") ? "Field visit" : "Investigation");
  }
  function candidate(i: Hint) {
    return (
      <article key={i.id}>
        <a href={i.source} target="_blank" rel="noreferrer">
          {i.host}
        </a>{" "}
        · {i.country} · {i.date} {i.agency}{" "}
        {writer && (
          <button className="plain" onClick={() => start(i)}>
            Investigate
          </button>
        )}
      </article>
    );
  }
  return (
    <section className="caseDesk">
      <h2>Research operations</h2>
      <div className="buttons">
        {[
          ["list", "Cases"],
          ...(can("field")
            ? []
            : [
                ["inbox", "Research inbox"],
                ["runs", "Worker tasks"],
              ]),
          ...(admin || can("audit") ? [["mail", "Email activity"]] : []),
        ].map(([id, name]) => (
          <button
            className={tab === id ? "solid" : "plain"}
            key={id}
            onClick={() => change(id)}
          >
            {name}
          </button>
        ))}
        <button className="plain" onClick={() => reload((n) => n + 1)}>
          Refresh results
        </button>
      </div>
      <p role="status">{busy ? "Saving…" : msg}</p>
      {tab === "list" && (
        <>
          <div className="caseFields">
            <label>
              Record type
              <select
                value={kind}
                onChange={(e) => {
                  filter(e.target.value);
                  page("");
                }}
              >
                <option value="">All types</option>
                {options(view.kinds)}
              </select>
            </label>
            <label>
              Review status
              <select
                value={state}
                onChange={(e) => {
                  status(e.target.value);
                  page("");
                }}
              >
                <option value="">All states</option>
                {options(view.states)}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={mine}
                onChange={(e) => {
                  own(e.target.checked);
                  page("");
                }}
              />{" "}
              Assigned to me
            </label>
            {writer && (
              <button className="solid" onClick={() => start()}>
                New case
              </button>
            )}
          </div>
          {draft && (
            <form
              className="portalCard"
              onSubmit={(e) =>
                save({ ...values(e), action: "create", kind: draft })
              }
            >
              <h3>New case</h3>
              <p>
                Use a public summary and a public evidence link. Keep private
                details in case notes.
              </p>
              <div className="caseFields">
                <label>
                  Type
                  <select value={draft} onChange={(e) => edit(e.target.value)}>
                    {options(
                      can("field")
                        ? ["Field visit", "Investigation"]
                        : view.kinds,
                    )}
                  </select>
                </label>
                <label>
                  Country
                  <select
                    required
                    name="country"
                    defaultValue={hint.country || ""}
                  >
                    <option value="">Select country</option>
                    {countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Name or headline
                  <input name="title" required maxLength={160} />
                </label>
                <label>
                  Unique reference
                  <input
                    name="reference"
                    pattern="[A-Za-z0-9_\-]+"
                    required
                    maxLength={48}
                    defaultValue={hint.id}
                  />
                </label>
                <label>
                  Event date
                  <input
                    type="date"
                    name="occurred"
                    defaultValue={hint.date?.slice(0, 10)}
                    required
                  />
                </label>
                {["Milestone", "Project", "Field visit"].includes(draft) && (
                  <label>
                    Approved {draft === "Project" ? "institution" : "project"}{" "}
                    case ID
                    <input name="parent" required />
                  </label>
                )}
                <label key={draft}>
                  {draft === "Claim"
                    ? "Evidence label"
                    : draft === "Institution"
                      ? "Institution category"
                      : "Stage or purpose"}
                  {["Project", "Milestone", "Claim"].includes(draft) ? (
                    <select name="stage" required>
                      {options(draft === "Claim" ? view.levels : view.stages)}
                    </select>
                  ) : (
                    <input name="stage" maxLength={32} required />
                  )}
                </label>
                <label>
                  Evidence URL
                  <input
                    type="url"
                    required
                    name="source"
                    defaultValue={hint.source}
                    placeholder="https://"
                  />
                </label>
              </div>
              <label>
                Summary
                <textarea
                  name="summary"
                  minLength={10}
                  maxLength={2400}
                  required
                />
              </label>
              <div className="buttons">
                <button disabled={busy} className="solid">
                  Save case
                </button>
                <button
                  type="button"
                  className="plain"
                  onClick={() => edit("")}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          {view.records?.length === 0 && <p>No cases match this view.</p>}
          {view.records?.map((r) => {
            const independent = review && ![r.author, r.owner].includes(me.id),
              active = ["Open", "Investigating"].includes(r.state);
            const actions = [
              ...(admin || review || r.owner === me.id ? ["Note"] : []),
              ...(active && (admin || r.owner === me.id) ? ["Submit"] : []),
              ...(independent && r.state === "Submitted"
                ? ["Approve", "Return", "Reject"]
                : []),
              ...(independent &&
              r.reviewer !== me.id &&
              r.state === "Approved" &&
              ["Institution", "Project", "Claim", "Milestone"].includes(r.kind)
                ? ["Publish"]
                : []),
              ...(review && r.state === "Published" ? ["Withdraw"] : []),
            ];
            return (
              <article key={r.$id}>
                <small>
                  {r.kind} · {r.country} · {r.state} · {r.priority}{" "}
                  {r.due !== "-" ? " · Due " + r.due : ""}
                </small>
                <h3>{r.title}</h3>
                <p>
                  {r.stage} · {r.occurred} · {r.reference}
                </p>
                <button
                  className="plain"
                  onClick={() => open(expanded === r.$id ? "" : r.$id)}
                >
                  {expanded === r.$id ? "Close" : "Open case"}
                </button>
                {expanded === r.$id && (
                  <>
                    <p>{r.summary}</p>
                    <a href={r.source} rel="noreferrer" target="_blank">
                      View evidence
                    </a>
                    <p>
                      Case ID {r.$id} · Parent {r.parent} · Owner {r.owner}
                    </p>
                    {active && review && (
                      <form
                        className="caseFields"
                        onSubmit={(e) =>
                          save({
                            ...values(e),
                            action: "Assign",
                            id: r.$id,
                            revision: r.revision,
                          })
                        }
                      >
                        <label>
                          Assign to
                          <select name="owner" required>
                            <option value="">Choose staff</option>
                            {view.staff?.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} · {s.id}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Priority
                          <select name="priority">
                            {options(["Normal", "High", "Low"])}
                          </select>
                        </label>
                        <label>
                          Deadline
                          <input type="date" name="due" required />
                        </label>
                        <label>
                          Instructions
                          <input name="note" minLength={5} required />
                        </label>
                        <button disabled={busy} className="plain">
                          Assign
                        </button>
                      </form>
                    )}
                    {active && (admin || r.owner === me.id) && (
                      <details>
                        <summary>Revise case</summary>
                        <form
                          key={r.revision}
                          onSubmit={(e) =>
                            save({
                              ...values(e),
                              action: "Revise",
                              id: r.$id,
                              revision: r.revision,
                            })
                          }
                        >
                          <label>
                            Name or headline
                            <input
                              name="title"
                              required
                              defaultValue={r.title}
                              maxLength={160}
                            />
                          </label>
                          <label>
                            Summary
                            <textarea
                              name="summary"
                              required
                              defaultValue={r.summary}
                              maxLength={2400}
                            />
                          </label>
                          <label>
                            Evidence URL
                            <input
                              type="url"
                              name="source"
                              required
                              defaultValue={r.source}
                            />
                          </label>
                          <label>
                            Reason
                            <textarea name="note" required minLength={5} />
                          </label>
                          <button className="solid" disabled={busy}>
                            Save revision
                          </button>
                        </form>
                      </details>
                    )}
                    {actions.length > 0 && (
                      <form
                        onSubmit={(e) => {
                          const data = values(e);
                          save({
                            ...data,
                            id: r.$id,
                            revision: r.revision,
                            confirm: data.confirm === "on",
                          });
                        }}
                      >
                        <label>
                          Decision
                          <select name="action">{options(actions)}</select>
                        </label>
                        <label>
                          Private note
                          <textarea
                            name="note"
                            required
                            minLength={5}
                            maxLength={1400}
                          />
                        </label>
                        <label>
                          <input type="checkbox" name="confirm" /> I checked the
                          evidence and, for publication, the right to share this
                          content.
                        </label>
                        <button className="solid" disabled={busy}>
                          Record decision
                        </button>
                      </form>
                    )}
                    <RecordHistory id={r.$id} revision={r.revision} />
                  </>
                )}
              </article>
            );
          })}
        </>
      )}
      {tab === "inbox" && (
        <>
          <p>Screened candidates require investigation before registration.</p>
          {view.items?.map(candidate)}
          {view.items?.length === 0 && <p>No candidates on this page.</p>}
        </>
      )}
      {tab === "runs" && (
        <>
          {admin && (
            <form
              className="caseFields"
              onSubmit={(e) => save({ ...values(e), task, action: "run" })}
            >
              <label>
                Operation
                <select value={task} onChange={(e) => choose(e.target.value)}>
                  {options(tasks)}
                </select>
              </label>
              {["Search archive", "Refresh indicator"].includes(task) && (
                <label>
                  {task === "Search archive"
                    ? "Topic, country code or publisher"
                    : "Indicator code"}
                  <input name="argument" required maxLength={128} />
                </label>
              )}
              <button className="solid" disabled={busy}>
                Queue task
              </button>
            </form>
          )}
          <p>
            Refresh results to check progress. Archive search returns up to 40
            references.
          </p>
          {view.runs?.map((r) => (
            <article key={r.$id}>
              <b>
                {r.task} · {r.state}
              </b>
              <p>
                {r.updated} · {r.argument}
              </p>
              {r.links ? r.links.map(candidate) : <p>{r.result}</p>}
              {r.links?.length === 0 && <p>No matching references.</p>}
            </article>
          ))}
        </>
      )}
      {view.messages?.map((m) => (
        <article key={m.id}>
          {m.at} · {m.kind} · {m.state} · Attempts {m.attempts}
        </article>
      ))}
      <div className="buttons">
        {after && (
          <button className="plain" onClick={() => page("")}>
            First page
          </button>
        )}
        {(view.more ||
          view.next ||
          view.runs?.length === 30 ||
          view.messages?.length === 30) && (
          <button
            className="plain"
            onClick={() =>
              page(
                view.next ||
                  view.records?.at(-1)?.$id ||
                  view.runs?.at(-1)?.$id ||
                  view.messages?.at(-1)?.id ||
                  "",
              )
            }
          >
            Next page
          </button>
        )}
      </div>
    </section>
  );
}
