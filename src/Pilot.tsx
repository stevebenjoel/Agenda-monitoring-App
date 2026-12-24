import { Sources, type Source } from "./Primary";
import type { FormEvent } from "react";
type Grant = {
  basis?: string;
  uses?: string;
  host: string;
  authority: string;
  expires: string;
  state: string;
  revision: number;
};
export type PilotInfo = {
  agencies: string[];
  primary: Source[];
  purposes: string[];
  decisions: {
    url: string;
    host: string;
    license: string;
    reason: string;
    evidence: string;
    checked: string;
    revision: number;
  }[];
  mode: string;
  matching: boolean;
  workers: number;
  paused: boolean;
  paid: boolean;
  eligible: number;
  covered: number;
  selected: number;
  reasons: Record<string, number>;
  grants: Grant[];
  more?: string;
  charges: {
    id: string;
    at: string;
    model: string;
    ceiling: number;
    reason?: string;
    receipt?: {
      reference: string;
      state: string;
      reason: string;
      amount: number;
    };
  }[];
};
export function Pilot({
  data: d,
  admin,
  save,
  move,
  after,
}: {
  data: PilotInfo;
  admin: boolean;
  save: (action: string, fields: object) => Promise<void>;
  move: (v: string) => void;
  after: string;
}) {
  const remaining = Math.max(0, 100 - d.selected);
  const ready =
    d.matching &&
    !d.paused &&
    d.paid &&
    d.mode !== "off" &&
    remaining > 0 &&
    d.eligible >= remaining;
  function grant(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = Object.fromEntries(form);
    const host = String(values.host).trim().toLowerCase();
    void save("newsPermission", {
      ...values,
      host,
      purposes: form.getAll("purposes"),
      revision: d.grants.find((v) => v.host === host)?.revision || 0,
    });
  }
  return (
    <section className="pilotPanel">
      <h3>Pilot readiness</h3>
      <p role="status">
        {!remaining
          ? "Pilot selection complete"
          : ready
            ? "Eligible pool meets the pilot threshold"
            : "Pilot prerequisites incomplete"}{" "}
        · {d.eligible} eligible · {remaining} slots left · {d.covered}{" "}
        geographic scopes
      </p>
      <p>
        Worker mode · {d.mode} · {d.workers} live ·{" "}
        {d.matching ? "build matches" : "check worker build in Operations"} ·{" "}
        {d.paused ? "collection paused" : "collection enabled"} ·{" "}
        {d.paid ? "paid AI authorized" : "paid AI disabled"}
      </p>
      <p>
        Preview checks publisher access without a paid research call. Only the
        operator can switch modes. Counts reflect the current worker
        configuration and change as checks run. Spending limits still apply.
      </p>
      <ul>
        {Object.entries(d.reasons).map(([k, n]) => (
          <li key={k}>
            {k} · {n}
          </li>
        ))}
      </ul>
      <details>
        <summary>Publisher permissions · {d.grants.length}</summary>
        <p>
          Feed discovery does not authorize article processing. Exact hosts also
          require operator approval. Expiry is midnight UTC at the start of the
          date.
        </p>
        {d.grants.map((g) => (
          <div key={g.host}>
            <p>
              {g.host} ·{" "}
              {g.state === "Approved"
                ? "Legacy · renew"
                : g.state !== "Scoped"
                  ? g.state
                  : Date.parse(g.expires) <= Date.now()
                    ? "Expired"
                    : Date.parse(g.expires) - Date.now() <= 30 * 86400000
                      ? "Expiring within 30 days"
                      : "Approved"}{" "}
              · {g.basis} · {g.uses} · v{g.revision} · {g.expires.slice(0, 10)}{" "}
              ·{" "}
              <a href={g.authority} target="_blank" rel="noreferrer">
                Rights evidence
              </a>
            </p>
            {admin && g.state !== "Revoked" && (
              <button
                className="plain"
                onClick={() =>
                  void save("newsPermission", {
                    host: g.host,
                    revision: g.revision,
                    state: "Revoked",
                  })
                }
              >
                Revoke {g.host}
              </button>
            )}
          </div>
        ))}
        {admin && (
          <form onSubmit={grant}>
            <label>
              Permission status
              <select name="state">
                <option>Requested</option>
                <option>Restricted</option>
                <option>Approved</option>
              </select>
            </label>
            <label>
              Required licence
              <select name="basis">
                {[
                  "CC BY 4.0",
                  "CC BY-SA 4.0",
                  "CC0",
                  "Public Domain Mark",
                  "OGL v3",
                  "Agreement",
                ].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>
            <p>
              Agreement requires documented host-wide rights. For mixed sites
              choose the exact required article licence. Requests only record
              follow-up. Saving the same host supersedes its previous decision.
            </p>
            <fieldset>
              <legend>Permitted uses for original research</legend>
              {d.purposes.map((v) => (
                <label key={v}>
                  <input type="checkbox" name="purposes" value={v} />
                  {v}
                </label>
              ))}
            </fieldset>
            <p>
              Discovery, metadata and retrieval permit a temporary read. All
              eight uses are required to enter the shared research pipeline.
            </p>
            <label>
              Publisher hostname
              <input required name="host" maxLength={253} />
            </label>
            <label>
              Rights evidence URL
              <input required name="authority" type="url" maxLength={512} />
            </label>
            <label>
              Permission expiry
              <input required type="date" name="expires" />
            </label>
            <label>
              <input required type="checkbox" /> I checked the evidence and
              exceptions. For approval I confirmed automated access and the
              selected rights, including attribution, downstream obligations and
              third-party AI processing where selected.
            </label>
            <button className="plain">Save permission</button>
          </form>
        )}
      </details>
      <details>
        <summary>Recent article rights decisions</summary>
        <p>
          Latest 30 licence checks. Eligibility also depends on current
          permissions, freshness and duplicate checks.
        </p>
        {d.decisions.map((v, i) => (
          <p key={i}>
            <a href={v.url} rel="noreferrer" target="_blank">
              {v.host}
            </a>{" "}
            · {v.checked} · v{v.revision} · {v.reason} ·{" "}
            <a href={v.evidence} rel="noreferrer" target="_blank">
              {v.license}
            </a>
          </p>
        ))}
      </details>
      <Sources
        sources={d.primary}
        agencies={d.agencies}
        admin={admin}
        save={save}
      />
      {admin && (
        <details>
          <summary>News reservations</summary>
          <p>
            Use the dispatch time and model to locate an individual provider
            record. Leave ambiguous charges reserved. Never submit an API key. A
            lookup cannot authorize another generation. For direct OpenAI, use
            an individual verified receipt or support reference. Batch lookup is
            for OpenRouter only.
          </p>
          <details>
            <summary>Batch receipt lookup</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save("newsBatchReceipts", {
                  pairs: new FormData(e.currentTarget).get("pairs"),
                });
              }}
            >
              <label>
                Dispatch ID and generation ID, separated by a comma
                <textarea name="pairs" rows={4} maxLength={3500} required />
              </label>
              <p>
                One verified pair per line, up to 20. Use the dispatch IDs below
                and individual OpenRouter generation IDs starting with gen-.
                This only requests metadata. No headers or API keys.
              </p>
              <button className="plain">Queue receipt checks</button>
            </form>
          </details>
          {d.charges.length === 0 && <p>No reservations on this page.</p>}
          {d.charges.map((c) => (
            <details key={c.id}>
              <summary>
                {c.at} · {c.model} · {c.ceiling} micro USD held
              </summary>
              <small>{c.id}</small>
              <p>{c.reason}</p>
              {c.receipt && (
                <p>
                  {c.receipt.state} · {c.receipt.reason}
                </p>
              )}
              <form
                key={c.receipt?.state}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const lookup =
                    (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                      "name",
                    ) === "lookup";
                  if (!lookup && (!f.get("amount") || !f.get("confirm"))) {
                    e.currentTarget.reportValidity();
                    return;
                  }
                  void save(lookup ? "newsReceipt" : "reconcile", {
                    id: c.id,
                    reference: f.get("reference"),
                    amount: Number(f.get("amount")),
                    dispatched: c.at,
                    recover: !lookup && f.has("recover"),
                    noGeneration: !lookup && f.has("recover"),
                  });
                }}
              >
                <label>
                  Generation ID or receipt reference
                  <input
                    name="reference"
                    required
                    minLength={6}
                    maxLength={128}
                    defaultValue={c.receipt?.reference}
                    readOnly={c.receipt?.state === "Matched"}
                  />
                </label>
                {c.model !== "gpt-6-luna" && c.receipt?.state !== "Matched" && (
                  <button
                    type="submit"
                    name="lookup"
                    formNoValidate
                    disabled={c.receipt?.state === "Pending"}
                    className="plain"
                  >
                    Look up OpenRouter generation
                  </button>
                )}
                <label>
                  Confirmed cost in microdollars
                  <input
                    required
                    name="amount"
                    type="number"
                    min={0}
                    max={1000000000}
                    defaultValue={
                      c.receipt?.state === "Matched"
                        ? c.receipt.amount
                        : undefined
                    }
                    readOnly={c.receipt?.state === "Matched"}
                  />
                </label>
                <label>
                  <input required name="confirm" type="checkbox" /> I verified
                  the unique provider receipt, exact dispatch and actual cost.
                  An overrun stops paid AI.
                </label>
                {(!c.receipt || c.receipt.state === "Unmatched") && (
                  <label>
                    <input type="checkbox" name="recover" /> Queue recovery only
                    with independent proof the provider never generated an
                    answer and charged zero. A zero amount alone is
                    insufficient. The next attempt may spend money.
                  </label>
                )}
                <button
                  className="plain"
                  disabled={c.receipt?.state === "Pending"}
                >
                  Confirm news charge
                </button>
              </form>
            </details>
          ))}
          {after && (
            <button className="plain" onClick={() => move("")}>
              First reservations
            </button>
          )}
          {d.more && (
            <button className="plain" onClick={() => move(d.more!)}>
              More reservations
            </button>
          )}
        </details>
      )}
    </section>
  );
}
