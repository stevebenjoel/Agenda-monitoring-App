import type { FormEvent } from "react";
type Grant = {
  host: string;
  authority: string;
  expires: string;
  state: string;
  revision: number;
};
export type PilotInfo = {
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
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const host = String(values.host).trim().toLowerCase();
    void save("newsPermission", {
      ...values,
      host,
      state: "Approved",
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
              {g.state === "Approved" && Date.parse(g.expires) <= Date.now()
                ? "Expired"
                : g.state}{" "}
              · {g.expires.slice(0, 10)} ·{" "}
              <a href={g.authority} target="_blank" rel="noreferrer">
                Rights evidence
              </a>
            </p>
            {admin && g.state === "Approved" && (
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
              <input required type="checkbox" /> I confirmed retrieval, private
              caching and AI processing rights across this host, including any
              exceptions.
            </label>
            <button className="plain">Save permission</button>
          </form>
        )}
      </details>
      {admin && (
        <details>
          <summary>News reservations</summary>
          <p>
            Use the dispatch time and model to locate an individual provider
            record. Leave ambiguous charges reserved. Never submit an API key. A
            lookup cannot authorize another generation.
          </p>
          {d.charges.length === 0 && <p>No reservations on this page.</p>}
          {d.charges.map((c) => (
            <details key={c.id}>
              <summary>
                {c.at} · {c.model} · {c.ceiling} micro USD held
              </summary>
              <small>{c.id}</small>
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
                {c.receipt?.state !== "Matched" && (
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
