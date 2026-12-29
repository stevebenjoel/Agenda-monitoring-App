import { Adjudication, Assessment, FeedbackSummary } from "../../../src/Adjudication";
import Developer from "../../../src/Developer";
import { useState, useEffect } from "react";
import {
  api,
  Form,
  type Run,
  type Me,
  type Member,
  type RequestItem,
} from "../../../packages/shared/src/Portal";

import { regions } from "../../../src/atlasData";
import Director, { type Monitor } from "./Director";
import HostedImpact from "../../../src/HostedImpact";
import { Context } from "../../../src/Participation";
import { Health, Records, Roles, type Operations } from "./Administration";
import Publications from "../../../src/Publications";
import Billing from "../../../src/Billing";
import CaseDesk from "./CaseDesk";
const routes: Record<string, string> = {
  desk:"operations",
  director:"director",
  developer: "developer",
  billing: "billing",
  publications: "publications",
  manage: "users",
  audit: "audit",
  roles: "roles",
  monitor: "monitoring",
};
type Data = {
  deskEnabled?:boolean;
  distribution?: {
    channels: string[];
    languages: string[];
    jobs: {
      id: string;
      kind: string;
      source: string;
      channel: string;
      lang: string;
      state: string;
      attempts: number;
      updated: string;
      code: number;
    }[];
  };
  operations?: Operations;
  access?: Record<string, string[]>;
  director?: Monitor;
  hosted?: boolean;
  summary: {
    missions: number;
    reviewed: number;
    projects: number;
    backlog: number;
    profiles: number;
    sourceCount: number;
    allowed: number;
    failures: number;
    remaining: number;
    model: boolean;
  };
  queue: RequestItem[];
  users: Member[];
  roles: string[];
  events: { at: number; actor: string; action: string; subject: string }[];
  missions: { id: string; objective: string; status: string }[];
};
export default function Dashboard({
  me,
  run,
  revision,
}: {
  me: Me;
  run: Run;
  revision: number;
}) {
  const [data, set] = useState<Data>(),
    [error, fail] = useState(""),
    [page, go] = useState(
      location.pathname === "/review" && me.permissions.includes("review")
        ? "review"
        : (Object.keys(routes).find(
            (k) => location.pathname === "/admin/" + routes[k],
          ) ?? "Overview"),
    ),
    [refresh, bump] = useState(0);
  useEffect(() => {
    let ok = true;
    api("dashboard")
      .then((d) => {
        if (ok) {
          set(d);
          fail("");
        }
      })
      .catch((e) => {
        if (ok) {
          set(undefined);
          fail(e.message);
        }
      });
    return () => {
      ok = false;
    };
  }, [revision, refresh]);
  useEffect(() => {
    if (!data?.hosted || !["director", "monitor", "Overview"].includes(page))
      return;
    const timer = setInterval(() => {
      if (!document.hidden) bump((v) => v + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, [data?.hosted, page]);
  if (!data)
    return error ? (
      <div role="alert">
        {error}{" "}
        <button
          className="plain"
          onClick={() => {
            fail("");
            bump((v) => v + 1);
          }}
        >
          Retry dashboard
        </button>
      </div>
    ) : (
      <p>Opening dashboard…</p>
    );
  const { summary: s, users, queue, events, missions } = data;
  const tabs: Record<string, string> = {
    Overview: "Overview",
    desk:"Research operations",
    manage: "Accounts",
    review: "Profile reviews",
    audit: data.hosted ? "Security audit" : "Access log",
    roles: "Roles",
    monitor: "Monitoring",
    developer: "Data API",
    billing: "Revenue",
    publications: "Publications",
    research: "Research",
    director: "Research Director",
    impact: "Impact assessments",
  };
  return (
    <>
      <div className="buttons">
        <b>
          {me.name} · {me.role}
        </b>
        <button className="plain" onClick={() => bump(refresh + 1)}>
          Refresh
        </button>
        {me.permissions.includes("workspace") && (
          <a className="solid" href="/admin/research">
            Research Director ↗
          </a>
        )}
      </div>
      <div className="buttons subnav">
        {data.hosted && (
          <a className="plain" href="/awards">
            Awards desk →
          </a>
        )}
        {[
          "Overview",
          ...(data.deskEnabled?["desk"]:[]),
          ...(data.operations
            ? ["monitor", "roles", "billing", "developer"]
            : []),
          ...(data.director ? ["director"] : []),
          ...(data.hosted &&
          me.permissions.some((p) => ["research", "review"].includes(p))
            ? ["impact", "publications"]
            : []),
          ...me.permissions.filter(
            (k) => k !== "field" && k !== "workspace" && !(data.director && k === "research"),
          ),
        ].map((t) => (
          <button
            className={page === t ? "solid" : "plain"}
            onClick={() => {
              go(t);
              if (data.hosted)
                history.replaceState(
                  null,
                  "",
                  routes[t] ? "/admin/" + routes[t] : "/admin",
                );
            }}
            key={t}
          >
            {tabs[t]}
          </button>
        ))}
      </div>
      {page==="desk"&&data.deskEnabled?<CaseDesk me={me}/>:page === "publications" && data.hosted ? (
        me.permissions.some((p) => ["research", "review"].includes(p)) ? (
          <>
            {data.distribution && (
              <details className="portalCard">
                <summary>Press and social distribution</summary>
                <p>
                  {data.distribution.channels.length
                    ? data.distribution.channels.join(" · ") +
                      " / " +
                      data.distribution.languages.join(", ")
                    : "External publishing is disabled."}
                </p>
                <a href="/press">Preview public press releases →</a>
                <p>
                  Latest 50 deliveries. Accepted means the destination received
                  the request. Check unconfirmed deliveries at the destination
                  before sending anything manually.
                </p>
                {data.distribution.jobs.map((j) => (
                  <article key={j.id}>
                    <a href={"/press/" + j.lang + "/" + j.source}>
                      {j.kind} · {j.lang} · {j.source.slice(0, 10)}
                    </a>
                    <p>
                      {j.channel} · {j.state} · {j.attempts} attempts{" "}
                      {j.code ? " · HTTP " + j.code : ""} ·{" "}
                      {new Date(j.updated).toLocaleString()}
                    </p>
                    {["Queued", "Retry"].includes(j.state) && (
                      <button
                        className="plain"
                        onClick={() => run({ op: "cancelDelivery", id: j.id })}
                      >
                        Cancel delivery
                      </button>
                    )}
                  </article>
                ))}
              </details>
            )}
            <Publications staff={{ me, run, revision: revision + refresh }} />
          </>
        ) : (
          <p>Publication access restricted.</p>
        )
      ) : data.hosted &&
        routes[page] &&
        (!data.access ||
          (page === "manage" && !me.permissions.includes("manage"))) ? (
        <p>Access restricted to authorized staff.</p>
      ) : (
        data.hosted &&
        data.access && (
          <>
            {page === "monitor" && data.operations && data.director && (
              <Health o={data.operations} d={data.director} />
            )}
            {page === "roles" && <Roles access={data.access} />}
            {page === "developer" && <Developer admin />}
            {page === "billing" && (
              <Billing me={me} admin revision={revision + refresh} />
            )}
            {["manage", "audit"].includes(page) && (
              <Records
                key={page}
                accounts={page === "manage"}
                me={me}
                roles={data.roles}
                run={run}
                revision={revision + refresh}
                refresh={() => bump((v) => v + 1)}
              />
            )}
          </>
        )
      )}
      {page === "impact" && data.hosted && (
        <HostedImpact staff me={me} run={run} revision={revision + refresh} />
      )}
      {page === "director" && data.director && (
        <Director data={data.director} run={run} me={me} />
      )}
      {page === "Overview" && (
        <>
          <div className="cards">
            {[
              ["Research missions", s.missions],
              ["Awaiting review", s.backlog],
              ["Identities reviewed", s.reviewed],
              ["Projects in registry", s.projects],
              ["Authorized sources", s.allowed + " / " + s.sourceCount],
              data.hosted
                ? ["Published institutions", s.profiles]
                : ["AI calls remaining today", s.remaining + " / 10"],
            ].map(([t, v]) => (
              <div className="portalCard" key={t}>
                <span>{t}</span>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className="portalCard">
            <h3>Operations</h3>
            {data.hosted ? (
              <p>
                Appwrite connected ·{" "}
                {data.director?.paused
                  ? "Processing paused"
                  : data.director?.agents.some((a) =>
                        ["Idle", "Processing"].includes(a.status),
                      )
                    ? "Worker online"
                    : "No healthy worker reporting"}{" "}
                · {data.director?.counts.review ?? 0} research reviews pending
              </p>
            ) : (
              <p>
                Discovery failures · {s.failures} · Local model{" "}
                {s.model ? "enabled" : "disabled"} · Paid inference disabled
              </p>
            )}
            {me.permissions.includes("review") && (
              <p>
                {queue.filter((r) => r.state === "Pending").length} pending
                requests · {s.profiles} {data.hosted ? "published" : "sample"}{" "}
                profiles
              </p>
            )}
            {data.operations && (
              <p>
                {data.operations.accounts} accounts ·{" "}
                {data.operations.suspended} suspended · {data.operations.locked}{" "}
                pending session resets · {data.operations.removals} deletion
                requests
              </p>
            )}
            {!!users.length && (
              <p>
                {users.filter((u) => !u.disabled).length} active accounts ·{" "}
                {users.filter((u) => u.removal).length} deletion requests
              </p>
            )}
            {!data.hosted && (
              <small>
                Local workspace only. The Research Director contains simulated
                assessment and awards desks.
              </small>
            )}
          </div>
        </>
      )}
      {!data.hosted && page === "manage" && (
        <>
          <p>
            Changing a role or suspending an account ends its active sessions.
            Representation is granted per institution in Profile reviews.
          </p>
          <div className="cards">
            {users.map((u) => (
              <section className="portalCard" key={u.id + u.role}>
                <h3>{u.name}</h3>
                <p>{u.email}</p>
                <small>{u.id}</small>
                <p>
                  {u.disabled ? "Suspended" : "Active"} · {u.role}
                </p>
                {u.removal && <b>Deletion requested</b>}
                {u.id !== me.id && (
                  <>
                    <Form
                      run={run}
                      op="role"
                      label="Assign role"
                      extra={{ id: u.id }}
                    >
                      <label>
                        Role for {u.name}
                        <select name="role" defaultValue={u.role}>
                          {data.roles.map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </select>
                      </label>
                    </Form>
                    <button
                      className="plain"
                      onClick={() =>
                        run({ op: "disable", id: u.id, disabled: !u.disabled })
                      }
                    >
                      {u.disabled ? "Restore" : "Suspend"} account
                    </button>
                  </>
                )}
              </section>
            ))}
          </div>
        </>
      )}
      {page === "review" && (
        <>
          <p>
            Review affiliations separately from profile text. Only approved
            descriptions appear in the directory. Decline requests involving a
            conflict of interest.
          </p>
          <FeedbackSummary queue={queue} />
          {!queue.length && <p>No requests to review.</p>}
          <div className="cards">
            {queue.map((r) => (
              <section key={r.id} className="portalCard">
                <h3>
                  {r.kind} · {r.state}
                </h3>
                <a href={"/institutions/" + r.org}>{r.institution ?? r.org}</a>
                <p>
                  {r.name} · {new Date(r.at).toLocaleDateString()}
                </p>
                {r.applicantEmail && (
                  <p>Applicant email · {r.applicantEmail}</p>
                )}
                <Context item={r} />
                <Assessment item={r} />
                <p>{r.body}</p>
                {r.capacity &&
                  ["Evidence", "Correction", "Observation"].includes(
                    r.kind,
                  ) && (
                    <small>
                      Approval accepts this for research follow-up only.
                      Publication and scoring require separate review.
                    </small>
                  )}
                {r.attached && (
                  <a href={"/api/attachment/" + r.id}>
                    Download private attachment
                  </a>
                )}
                {r.state === "Approved" &&
                !["Profile", "Claim"].includes(r.kind) ? (
                  <Adjudication item={r} account={me.id} run={run} />
                ) : r.account === me.id ? (
                  <small>Independent review required.</small>
                ) : (
                  <Form
                    op="decide"
                    run={run}
                    extra={{ id: r.id }}
                    label="Record decision"
                  >
                    <label>
                      Decision
                      <select name="state">
                        {(r.state === "Pending"
                          ? ["Rejected", "Approved"]
                          : ["Revoked"]
                        ).map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {r.kind === "Claim" &&
                        r.state === "Pending" &&
                        r.capacity && (
                          <>
                            Independently verified authority via
                            <select name="method">
                              <option value="">Unverified · reject only</option>
                              <option>Official register</option>
                              <option>Independent callback</option>
                              <option>Authorization letter</option>
                            </select>
                          </>
                        )}
                    </label>
                    <label>
                      Reason
                      <textarea
                        name="reason"
                        minLength={8}
                        maxLength={400}
                        required
                      />
                    </label>
                    <label>
                      <input type="checkbox" required name="consent" />I declare
                      no conflict of interest.
                    </label>
                  </Form>
                )}
              </section>
            ))}
          </div>
        </>
      )}
      {!data.hosted && page === "audit" && (
        <div className="portalCard">
          <h3>Latest 100 access and review events</h3>
          {events.map((e, i) => (
            <div key={i} className="portalEvent">
              <b>{e.action}</b>
              <p>{new Date(e.at).toLocaleString()}</p>
              <small>
                Actor · {e.actor} {e.subject && " · Subject " + e.subject}
              </small>
            </div>
          ))}
        </div>
      )}
      {page === "research" && (
        <div className="columns">
          <section className="portalCard">
            <h2>
              {data.hosted ? "Queue a rapid mission" : "Launch a rapid mission"}
            </h2>
            {!(import.meta.env.DEV || import.meta.env.MODE === "sandbox") ||
            data.hosted ? (
              <p>
                Requests remain queued until a hosted research worker is
                connected.
              </p>
            ) : (
              <p>
                Fictional objectives only. The local worker enforces a
                20-request ceiling.
              </p>
            )}
            <Form
              op="create"
              url="create"
              run={run}
              label={data.hosted ? "Queue request" : "Launch research"}
              extra={{
                year: new Date().getFullYear(),
                depth: "Rapid",
                cap: 20,
              }}
            >
              <label>
                Objective
                <input
                  name="objective"
                  required
                  minLength={4}
                  maxLength={180}
                />
              </label>
              <label>
                Region
                <select name="region">
                  {regions.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            </Form>
          </section>
          <section className="portalCard">
            <h2>Mission status</h2>
            {missions.map((m) => (
              <div className="portalEvent" key={m.id}>
                {m.objective}
                <small>{m.status}</small>
              </div>
            ))}
          </section>
        </div>
      )}
    </>
  );
}
