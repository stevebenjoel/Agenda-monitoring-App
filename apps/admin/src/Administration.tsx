import { useEffect, useState } from "react";
import { Activity, ShieldCheck, Users, AlertTriangle } from "lucide-react";
import { api, type Me, type Member, type Run } from "../../../packages/shared/src/Portal";
import type { Monitor } from "./Director";
import "../../../src/administration.css";

export type Operations = {
  at: string;
  storage: boolean;
  recentDenials: number;
  queuedMail: number;
  failedMail: number;
  uncertainMail: number;
  accounts: number;
  suspended: number;
  locked: number;
  removals: number;
  queuedQuestions: number;
  runningQuestions: number;
  pendingSources: number;
  reserved: number;
  releases: number;
};
type Matrix = Record<string, string[]>;
type Account = Member & { registered: string; lock?: string };
type Entry = {
  id: string;
  actor: string;
  subject: string;
  action: string;
  at: string;
  reason?: string;
  prior?: string;
  result?: string;
  revision?: number;
  intact?: boolean;
  digest?: string;
  previous?: string;
};
type Result = { next: string | null; users?: Account[]; events?: Entry[] };
const date = (v: string) => new Date(v).toLocaleString();
const capabilities: Record<string, string> = {
  research: "Run research missions",
  review: "Review evidence and profiles",
  audit: "Read security logs and monitoring",
  manage: "Manage accounts and operations",
  judge: "Score assigned nominations",
  integrity: "Review voting integrity",
};
export function Roles({ access }: { access: Matrix }) {
  return (
    <section className="control">
      <h2>Roles and permissions</h2>
      <p>
        Each account has one role. Staff permissions require verified email and
        a two-factor session. Institutional representation requires a separate
        approval.
      </p>
      <div className="cards">
        {Object.entries(access).map(([role, grants]) => (
          <article className="portalCard" key={role}>
            <ShieldCheck size={20} />
            <h3>{role}</h3>
            {grants.length ? (
              grants.map((g) => <p key={g}>{capabilities[g] ?? g}</p>)
            ) : (
              <p>Personal account and eligible public participation</p>
            )}
          </article>
        ))}
      </div>
      <p>
        Judging and integrity duties are separate from administrator access. Use
        Accounts to assign a role. The server enforces the permission list.
      </p>
    </section>
  );
}
export function Health({ o, d }: { o: Operations; d: Monitor }) {
  const live = d.agents.filter((w) =>
    ["Processing", "Idle"].includes(w.status),
  ).length;
  const alerts = [
    !o.storage &&
      "Private storage could not be verified. Check bucket settings and connectivity.",
    !live && "No current worker heartbeat. Check the worker service.",
    live > 0 &&
      live < d.agents.length &&
      "Some workers are unavailable. Review the heartbeat list.",
    d.paused && "Research processing is paused.",
    o.locked > 0 &&
      o.locked + " session resets need confirmation. Review locked accounts.",
    d.invalidEvidence > 0 && "Evidence integrity requires review.",
    o.recentDenials >= 10 &&
      "Frequent access denials. Review recent security events.",
    o.failedMail + o.uncertainMail > 0 &&
      "Check unresolved email submissions in Appwrite Messaging before any manual follow-up.",
    d.counts.failed + d.counts.expired > 0 &&
      "Review failed or expired jobs in Research Director.",
  ].filter(Boolean);
  return (
    <section className="control">
      <div className="opsBanner">
        <Activity size={27} />
        <div>
          <h2>System monitoring</h2>
          <span>
            Checked {date(o.at)} · Refreshes every 30 seconds while visible
          </span>
        </div>
      </div>
      {alerts.length ? (
        <div className="opsWarning" role="status">
          {alerts.map((a) => (
            <p key={String(a)}>
              <AlertTriangle size={16} /> {a}
            </p>
          ))}
        </div>
      ) : (
        <p>All monitored checks passed.</p>
      )}
      <div className="cards">
        {[
          ["Reporting workers", live + " / " + d.agents.length],
          ["Database", "Responding"],
          ["Private storage", o.storage ? "Verified" : "Check failed"],
          ["Queued research", d.counts.queued],
          ["Running research", d.counts.running],
          ["Failed or expired", d.counts.failed + d.counts.expired],
          ["Sources awaiting review", o.pendingSources],
          ["Public evidence releases", o.releases],
          ["AI questions in progress", o.queuedQuestions + o.runningQuestions],
        ].map(([label, n]) => (
          <div className="portalCard" key={label}>
            <span>{label}</span>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <div className="cards">
        <div className="portalCard">
          <span>Access denials · last 15 min</span>
          <strong>
            {o.recentDenials}
            {o.recentDenials === 100 ? "+" : ""}
          </strong>
        </div>
        <div className="portalCard">
          <span>Suspended accounts</span>
          <strong>{o.suspended}</strong>
        </div>
        <div className="portalCard">
          <span>Pending session resets</span>
          <strong>{o.locked}</strong>
        </div>
      </div>
      <div className="cards">
        <div className="portalCard">
          <span>Queued emails</span>
          <strong>{o.queuedMail}</strong>
        </div>
        <div className="portalCard">
          <span>Submission failures</span>
          <strong>{o.failedMail}</strong>
        </div>
        <div className="portalCard">
          <span>Unconfirmed submissions</span>
          <strong>{o.uncertainMail}</strong>
        </div>
      </div>
      <div className="columns">
        <article className="portalCard">
          <h3>Worker heartbeats</h3>
          {!d.agents.length && <p>Waiting for the first worker.</p>}
          {d.agents.map((a) => (
            <div className="portalEvent" key={a.id}>
              <b>
                {a.status} · {a.errors} errors
              </b>
              <p>{a.id}</p>
              <small>{date(a.seen)}</small>
            </div>
          ))}
        </article>
        <article className="portalCard">
          <h3>AI spending</h3>
          <p>
            Paid processing {d.paid ? "enabled" : "disabled"} · {o.reserved}{" "}
            unsettled reservations
          </p>
          {d.budgets
            .filter((b) => ["daily", "monthly"].includes(b.service))
            .map((b) => (
              <div className="portalEvent" key={b.period}>
                <b>{b.period}</b>
                <p>
                  ${(b.spent / 1e6).toFixed(6)} spent · $
                  {(b.reserved / 1e6).toFixed(6)} reserved
                </p>
              </div>
            ))}
          <small>
            US dollars · Open Research Director for limits and reconciliation.
          </small>
        </article>
      </div>
    </section>
  );
}
function Manage({
  u,
  roles,
  run,
  refresh,
}: {
  u: Account;
  roles: string[];
  run: Run;
  refresh: () => void;
}) {
  const [op, choose] = useState(u.disabled ? "disable" : "role"),
    [busy, wait] = useState(false);
  async function apply(body: Record<string, unknown>) {
    wait(true);
    const ok = await run({
      ...body,
      id: u.id,
      expectedDisabled: u.disabled,
      expectedRole: u.role,
    });
    wait(false);
    if (!ok) refresh();
  }
  if (u.lock)
    return (
      <div className="opsWarning">
        Access blocked until all sessions are revoked.{" "}
        <button
          disabled={busy}
          className="plain"
          onClick={() => apply({ op: "retrySessions", changeId: u.lock })}
        >
          Retry session revocation
        </button>
      </div>
    );
  return (
    <details>
      <summary>Manage access</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          apply({
            op,
            role: f.get("role"),
            disabled: !u.disabled,
            reason: f.get("reason"),
            consent: f.has("consent"),
          });
        }}
      >
        <label>
          Action
          <select value={op} onChange={(e) => choose(e.target.value)}>
            {!u.disabled && <option value="role">Change role</option>}
            <option value="disable">
              {u.disabled ? "Restore" : "Suspend"} account
            </option>
            <option value="revokeSessions">Revoke all sessions</option>
          </select>
        </label>
        <div key={op}>
          {op === "role" && (
            <label>
              New role
              <select name="role" required defaultValue="">
                <option value="" disabled>
                  Choose a role
                </option>
                {roles
                  .filter((r) => r !== u.role)
                  .map((r) => (
                    <option key={r}>{r}</option>
                  ))}
              </select>
            </label>
          )}
          <label>
            Reason for audit
            <input
              name="reason"
              required
              minLength={8}
              maxLength={300}
              placeholder="Decision or approval reference"
            />
          </label>
          <label>
            <input type="checkbox" name="consent" required /> I authorize this
            change and ending all sessions for {u.email}.
          </label>
          <button className="solid" disabled={busy}>
            {busy ? "Applying…" : "Confirm change"}
          </button>
        </div>
      </form>
    </details>
  );
}
function Log({ e }: { e: Entry }) {
  return (
    <article className="adminRow">
      <div className="buttons">
        <b>{e.action}</b>
        <small>{date(e.at)}</small>
      </div>
      <p>
        Actor · {e.actor} <br />
        Subject · {e.subject}
      </p>
      {e.revision !== undefined && (
        <>
          <p>
            {e.prior} → {e.result}
          </p>
          <p>{e.reason}</p>
          <details>
            <summary className={e.intact ? "" : "opsWarning"}>
              Revision {e.revision} ·{" "}
              {e.intact ? "Digest verified" : "Integrity check failed"}
            </summary>
            <p>SHA-256 · {e.digest}</p>
            <p>Previous · {e.previous}</p>
          </details>
        </>
      )}
    </article>
  );
}
export function Records({
  accounts,
  me,
  roles,
  run,
  revision,
  refresh,
}: {
  accounts: boolean;
  me: Me;
  roles: string[];
  run: Run;
  revision: number;
  refresh: () => void;
}) {
  const [kind, change] = useState(accounts ? "users" : "audit"),
    [filter, select] = useState(""),
    [q, search] = useState({ filter: "", value: "" }),
    [stack, page] = useState<string[]>([]),
    [data, set] = useState<Result>(),
    [error, fail] = useState("");
  const fields: Record<string, string> = accounts
    ? {
        email: "Exact email",
        $id: "Account ID",
        role: "Role",
        disabled: "Suspended",
        removal: "Deletion requested",
      }
    : {
        actor: "Actor ID",
        subject: "Subject ID",
        ...(kind === "audit" ? { action: "Exact action" } : {}),
      };
  useEffect(() => {
    let active = true;
    fail("");
    set(undefined);
    api("admin/" + kind, { op: "list", ...q, after: stack.at(-1) })
      .then((r) => {
        if (active) set(r);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [kind, q, stack, revision]);
  const reset = () => {
    page([]);
    search({ filter: "", value: "" });
    select("");
  };
  return (
    <section className="control">
      <h2>{accounts ? "Account management" : "Security audit"}</h2>
      <div className="buttons">
        {(accounts
          ? [
              ["users", "All accounts"],
              ["locks", "Pending session resets"],
            ]
          : [
              ["audit", "Activity"],
              ["changes", "Access decisions"],
            ]
        ).map(([k, t]) => (
          <button
            key={k}
            className={kind === k ? "solid" : "plain"}
            onClick={() => {
              change(k);
              reset();
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {!accounts && (
        <p>
          {kind === "audit"
            ? "Includes sign-ins, denied access and operational events. Anonymous denials omit credentials."
            : "Decisions are ordered by revision. Unfiltered pages also check links between consecutive records. Compare with independently retained exports to investigate changes."}
        </p>
      )}
      <div className="portalCard">
        {kind !== "locks" && (
          <form
            className="adminFilters"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              page([]);
              search({ filter, value: String(f.get("value") ?? "").trim() });
            }}
          >
            <label>
              Filter by
              <select value={filter} onChange={(e) => select(e.target.value)}>
                <option value="">All records</option>
                {Object.entries(fields).map(([k, t]) => (
                  <option value={k} key={k}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            {filter && (
              <label key={filter}>
                {fields[filter]}
                {["role", "disabled", "removal"].includes(filter) ? (
                  <select name="value">
                    {filter === "role" ? (
                      roles.map((r) => <option key={r}>{r}</option>)
                    ) : (
                      <>
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                      </>
                    )}
                  </select>
                ) : (
                  <input name="value" maxLength={180} required />
                )}
              </label>
            )}
            <button className="plain">Apply filter</button>
            <button className="plain" type="button" onClick={reset}>
              Clear
            </button>
          </form>
        )}
        {error ? (
          <p role="alert">{error}</p>
        ) : !data ? (
          <p role="status">Loading records…</p>
        ) : (
          <>
            {!(data.users?.length || data.events?.length) && (
              <p>No matching records.</p>
            )}
            {data.users?.map((u) => (
              <article key={u.id} className="adminRow">
                <div className="buttons">
                  <Users size={18} />
                  <b>{u.name}</b>
                  <span>
                    {u.role} ·{" "}
                    {u.lock ? "Locked" : u.disabled ? "Suspended" : "Enabled"}
                  </span>
                  {u.removal && <b>Deletion requested</b>}
                </div>
                <p>
                  {u.email} · Joined {date(u.registered)}
                </p>
                <small>{u.id}</small>
                {u.id === me.id ? (
                  <p>Your account · self-management restricted</p>
                ) : (
                  <Manage u={u} roles={roles} run={run} refresh={refresh} />
                )}
              </article>
            ))}
            {data.events?.map((e) => (
              <Log key={e.id} e={e} />
            ))}
            <div className="buttons">
              <button
                className="plain"
                disabled={!stack.length}
                onClick={() => page(stack.slice(0, -1))}
              >
                Previous
              </button>
              Page {stack.length + 1}
              <button
                className="plain"
                disabled={!data.next}
                onClick={() => page([...stack, data.next!])}
              >
                Next
              </button>
              {!!data.events?.length && (
                <button
                  className="plain"
                  onClick={() => {
                    const url = URL.createObjectURL(
                      new Blob([JSON.stringify(data.events, null, 2)], {
                        type: "application/json",
                      }),
                    );
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = kind + "-" + Date.now() + ".json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  Export page as JSON
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
