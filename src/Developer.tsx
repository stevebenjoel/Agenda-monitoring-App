import { useEffect, useState } from "react";
import { api } from "../packages/shared/src/Portal";
import "./billing.css";
import "./developer.css";
type License = {
  account: string;
  version: number;
  state: string;
  scope: string;
  quota: number;
  expires: string;
  hint: string;
  current: boolean;
};
type Data = {
  manage: boolean;
  subscribed: boolean;
  used: number;
  period: string;
  terms: string;
  next: string | null;
  licenses: License[];
  years: number[];
  metrics: { name: string; code: string }[];
  calls: {
    account: string;
    at: string;
    scope: string;
    records: number;
    requestId: string;
  }[];
  partners: {
    id: string;
    name: string;
    metric: string;
    version: number;
    configured: boolean;
    enabled: boolean;
  }[];
  imports: {
    eventId: string;
    partner: string;
    metric: string;
    country: string;
    year: number;
    total: number;
    received: string;
  }[];
};
const format = (s: string) => new Date(s).toLocaleString();
export default function Developer({ admin = false }: { admin?: boolean }) {
  const [d, set] = useState<Data>(),
    [error, fail] = useState(""),
    [token, reveal] = useState(""),
    [busy, wait] = useState(false),
    [indicator, selectIndicator] = useState("SP.POP.TOTL"),
    [cursor, move] = useState("");
  async function load(body?: object, after = cursor) {
    wait(true);
    fail("");
    reveal("");
    try {
      if (body) {
        const result = await api("developer", body);
        if (result.token) reveal(result.token);
      }
      const data = await api(
        (admin ? "admin/" : "") +
          "developer" +
          (after ? "?after=" + encodeURIComponent(after) : ""),
      );
      set(data);
      move(after);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
    const hide = () => reveal("");
    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, []);
  const l = d?.licenses[0],
    root = location.origin + "/api/v1/developer/data/";
  return (
    <div className="billing developer">
      <div className="buttons">
        <h2>{admin ? "API operations" : "Licensed data API"}</h2>
        <button disabled={busy} className="plain" onClick={() => load()}>
          Refresh usage
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {token && (
        <section role="status">
          <b>Save this key now. It appears only once.</b>
          <code>{token}</code>
          <button className="plain" onClick={() => reveal("")}>
            Hide key
          </button>
        </section>
      )}
      {d && (
        <>
          <div className="usage">
            <div>
              <small>SUCCESSFUL REQUESTS · {d.period} UTC</small>
              <h2>
                {d.used}
                {!admin && !!l?.quota ? " / " + l.quota : ""}
              </h2>
              {!admin && !!l?.quota && (
                <progress
                  max={l.quota}
                  value={d.used}
                  aria-label="Daily quota used"
                />
              )}
            </div>
            <div>
              <small>{admin ? "PARTNER FEEDS" : "LICENCE"}</small>
              <h2>
                {admin
                  ? d.partners.filter((p) => p.configured && p.enabled).length +
                    " of " +
                    d.partners.length
                  : !d.subscribed
                    ? "Subscription required"
                    : l?.current
                      ? l.state
                      : "Not requested"}
              </h2>
            </div>
          </div>
          {!admin ? (
            <div className="columns">
              <section className="portalCard">
                <h3>Access &amp; keys</h3>
                <p>
                  Internal research only. Credit each source, respect its terms
                  and do not redistribute data or share keys. Licence {d.terms}{" "}
                  requires administrator approval.
                </p>
                {!d.subscribed ? (
                  <a href="/account/billing">View subscription plans →</a>
                ) : !l?.current || l.state === "Revoked" ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void load({
                        op: "request",
                        version: l?.version ?? 0,
                        scope: new FormData(e.currentTarget).get("scope"),
                        terms: d.terms,
                      });
                    }}
                  >
                    <label>
                      Data scope
                      <select name="scope">
                        <option value="countries">Country directory</option>
                        <option value="indicators">
                          Country directory and indicators
                        </option>
                      </select>
                    </label>
                    <label>
                      <input type="checkbox" required /> I accept the internal
                      research licence.
                    </label>
                    <button disabled={busy} className="solid">
                      Request licence
                    </button>
                  </form>
                ) : (
                  <>
                    <p>Scope · {l.scope}</p>
                    {l.state === "Pending" ? (
                      <p>Your request is awaiting review.</p>
                    ) : (
                      <form
                        key={l.version}
                        onSubmit={(e) => {
                          e.preventDefault();
                          void load({
                            op: "issue",
                            version: l.version,
                            consent: true,
                          });
                        }}
                      >
                        <p>
                          Keys expire after 90 days. Rotation immediately
                          invalidates your previous key.
                        </p>
                        <label>
                          <input type="checkbox" required /> I will keep this
                          key on a private server.
                        </label>
                        <button className="solid" disabled={busy}>
                          {l.hint === "-" ? "Create API key" : "Rotate API key"}
                        </button>
                      </form>
                    )}
                  </>
                )}
                {l && l.hint !== "-" && (
                  <>
                    <p>
                      Key ending in <b>{l.hint}</b> · Expires{" "}
                      {format(l.expires)}
                    </p>
                    <button
                      disabled={busy}
                      className="plain"
                      onClick={() => {
                        if (confirm("Revoke this key immediately?"))
                          void load({ op: "revoke", version: l.version });
                      }}
                    >
                      Revoke key
                    </button>
                  </>
                )}
              </section>
              <section className="portalCard">
                <h3>Make a request</h3>
                <p>
                  Set AGENDA_KEY in your server environment. Never place a key
                  in a URL or client application.
                </p>
                <code>
                  curl -H "Authorization: Bearer $AGENDA_KEY" "{root}
                  countries?limit=10"
                </code>
                <details>
                  <summary>Indicator filters and pagination</summary>
                  <label>
                    Licensed indicator ({d.metrics.length})
                    <select
                      value={indicator}
                      style={{ width: "100%", minWidth: 0 }}
                      onChange={(e) => selectIndicator(e.target.value)}
                    >
                      {d.metrics.map((m) => (
                        <option key={m.code} value={m.code}>
                          {m.code} · {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <code>
                    curl -H "Authorization: Bearer $AGENDA_KEY" "{root}
                    indicators?indicator={indicator}&amp;country=NGA&amp;year=
                    {Math.min(2024, d.years.at(-1)!)}"
                  </code>
                  <p>
                    Choose a year from {d.years[0]} to {d.years.at(-1)}. Read
                    value with its unit and source. Missing values return null.
                    Request <code>indicators?catalog=1</code> for codes and
                    Agenda mappings. Omitting both filters returns the original
                    three access series.
                  </p>
                  <p>
                    Read rows from the JSON response. Pass next as after with
                    the same filters until next is null. Each page holds 1–50
                    records and consumes one request. Limit 60 requests per
                    minute per key.
                  </p>
                </details>
              </section>
            </div>
          ) : (
            <>
              <h3>Licence review</h3>
              {!d.licenses.length && <p>No licence requests yet.</p>}
              {d.licenses.map((r) => (
                <section className="portalCard" key={r.account + r.version}>
                  <b>
                    {r.account} · {r.scope} · {r.state}
                  </b>
                  <p>
                    {r.quota} requests per day ·{" "}
                    {r.hint === "-"
                      ? "No key"
                      : "Key ending in " +
                        r.hint +
                        " · Expires " +
                        format(r.expires)}
                  </p>
                  {d.manage && r.state === "Pending" && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void load({
                          op: "approve",
                          account: r.account,
                          version: r.version,
                          quota: Number(
                            new FormData(e.currentTarget).get("quota"),
                          ),
                          consent: true,
                        });
                      }}
                    >
                      <label>
                        Daily request limit
                        <input
                          type="number"
                          required
                          min="1"
                          max="10000"
                          defaultValue="100"
                          name="quota"
                        />
                      </label>
                      <label>
                        <input required type="checkbox" /> I confirm data rights
                        and scope approval for this account.
                      </label>
                      <button disabled={busy} className="solid">
                        Approve licence
                      </button>
                    </form>
                  )}
                  {d.manage && r.state !== "Revoked" && (
                    <button
                      className="plain"
                      disabled={busy}
                      onClick={() => {
                        if (confirm("Withdraw access and invalidate any key?"))
                          void load({
                            op: "withdraw",
                            account: r.account,
                            version: r.version,
                          });
                      }}
                    >
                      Withdraw licence
                    </button>
                  )}
                </section>
              ))}
              {cursor && (
                <button
                  className="plain"
                  disabled={busy}
                  onClick={() => load(undefined, "")}
                >
                  Latest licences
                </button>
              )}
              {d.next && (
                <button
                  className="plain"
                  disabled={busy}
                  onClick={() => load(undefined, d.next!)}
                >
                  Older licences
                </button>
              )}
            </>
          )}
          <h3>Recent requests</h3>
          {!d.calls.length ? (
            <p>No successful API requests recorded yet.</p>
          ) : (
            <div
              className="billScroll"
              tabIndex={0}
              role="region"
              aria-label="Request history"
            >
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    {admin && <th>Account</th>}
                    <th>Dataset</th>
                    <th>Rows</th>
                    <th>Request ID</th>
                  </tr>
                </thead>
                <tbody>
                  {d.calls.map((r) => (
                    <tr key={r.requestId}>
                      <td>{format(r.at)}</td>
                      {admin && <td>{r.account}</td>}
                      <td>{r.scope}</td>
                      <td>{r.records}</td>
                      <td>{r.requestId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {admin && (
            <>
              <h3>External integrations</h3>
              <p>
                Signed annual country totals stay private for review. They
                cannot change assessments or awards.
              </p>
              <div className="cards">
                {d.partners.map((p) => (
                  <section className="portalCard" key={p.id + p.version}>
                    <b>{p.name}</b>
                    <p>
                      {p.metric} ·{" "}
                      {!p.configured
                        ? "Secret missing"
                        : p.enabled
                          ? "Enabled"
                          : "Disabled"}
                    </p>
                    <code>POST /api/v1/partners/{p.id}</code>
                    {d.manage && (p.configured || p.enabled) && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void load({
                            op: "partner",
                            id: p.id,
                            version: p.version,
                            enabled: !p.enabled,
                            consent: true,
                          });
                        }}
                      >
                        {!p.enabled && (
                          <label>
                            <input required type="checkbox" /> Data sharing,
                            consent and legal review approved.
                          </label>
                        )}
                        <button disabled={busy} className="plain">
                          {p.enabled ? "Disable feed" : "Enable feed"}
                        </button>
                      </form>
                    )}
                  </section>
                ))}
              </div>
              <h3>Private imports</h3>
              {!d.imports.length && <p>No signed aggregates received yet.</p>}
              {d.imports.map((i) => (
                <p key={i.partner + i.eventId}>
                  {format(i.received)} · {i.partner} / {i.eventId} · {i.country}{" "}
                  · {i.year} · {i.metric} · {i.total}
                </p>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
