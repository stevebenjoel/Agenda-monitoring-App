import { useEffect, useState, type FormEvent } from "react";
import { BarChart3, ShieldCheck, Download } from "lucide-react";
import { api, type Me } from "./Portal";
import { fmt, delta } from "./atlasData";
import "./billing.css";
type Plan = {
  plan: string;
  currency: string;
  amount: number;
  interval: string;
  version: number;
  download: boolean;
  enabled: boolean;
};
type Membership = Plan & {
  state: string;
  active: boolean;
  until: string;
  renew: boolean;
  revision: number;
};
type Invoice = {
  reference: string;
  plan: string;
  currency: string;
  amount: number;
  paid: number;
  refunded: number;
  state: string;
  issued: string;
};
type Total = {
  currency: string;
  active: number;
  gross: number;
  refunds: number;
  month: number;
  disputed: number;
  mrr: number;
};
type Data = {
  enabled: boolean;
  plans: Plan[];
  names: string[];
  currencies: string[];
  invoices: Invoice[];
  membership?: Membership;
  portal?: boolean;
  totals?: Total[];
  partial?: boolean;
};
type Action = (x: Record<string, unknown>) => Promise<void>;
type Benchmark = {
  country: string;
  region: string;
  indicator: string;
  level: number | null;
  median: number | null;
  difference: number | null;
  change: number | null;
  gap: number | null;
  reporting: number;
  source: string;
};
const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  }).format(amount / 100);
function Premium({ download }: { download: boolean }) {
  const [data, set] = useState<{
      year: number;
      base: number;
      rows: Benchmark[];
    }>(),
    [error, fail] = useState(""),
    [indicator, pick] = useState(""),
    [region, filter] = useState("");
  useEffect(() => {
    let live = true;
    api("premium")
      .then((d) => {
        if (live) {
          set(d);
          pick(d.rows[0]?.indicator);
        }
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, []);
  if (!data) return <p>{error || "Opening premium intelligence…"}</p>;
  const rows = data.rows
    .filter(
      (r) => r.indicator === indicator && (!region || region === r.region),
    )
    .sort((a, b) => (b.difference ?? -Infinity) - (a.difference ?? -Infinity));
  return (
    <section className="portalCard">
      <h2>Regional benchmarks</h2>
      <p>
        Compare national coverage in {data.year} with the median across
        reporting members in each region. Change and distance from the median
        are shown in percentage points.
      </p>
      <div className="buttons">
        <label>
          Indicator
          <select value={indicator} onChange={(e) => pick(e.target.value)}>
            {[...new Set(data.rows.map((r) => r.indicator))].map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
        <label>
          Region
          <select value={region} onChange={(e) => filter(e.target.value)}>
            <option value="">All regions</option>
            {[...new Set(data.rows.map((r) => r.region))].map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
        {download && (
          <a href="/api/premium.csv" className="plain" download>
            <Download size={16} />
            All benchmarks · CSV
          </a>
        )}
      </div>
      <div
        className="billScroll"
        tabIndex={0}
        role="region"
        aria-label="Regional comparison table"
      >
        <table>
          <thead>
            <tr>
              <th>Country</th>
              <th>Region</th>
              <th>{data.year}</th>
              <th>Median</th>
              <th>Reporting</th>
              <th>vs median</th>
              <th>Change since {data.base}</th>
              <th>Gap to 100%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.country}>
                <th>{r.country}</th>
                <td>{r.region}</td>
                <td>{fmt(r.level)}</td>
                <td>{fmt(r.median)}</td>
                <td>{r.reporting}</td>
                <td>{delta(r.difference)}</td>
                <td>{delta(r.change)}</td>
                <td>{r.gap === null ? "No data" : r.gap.toFixed(1) + " pp"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        <a href={rows[0]?.source} target="_blank" rel="noreferrer">
          World Bank · {indicator} ↗
        </a>{" "}
        · Historical snapshot. Missing values are excluded from medians.
      </p>
    </section>
  );
}
function Configure({
  data,
  plan,
  act,
  busy,
}: {
  data: Data;
  plan: string;
  act: Action;
  busy: boolean;
}) {
  const p = data.plans.find((r) => r.plan === plan);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void act({
      action: "configure",
      plan,
      amount: Math.round(Number(form.get("amount")) * 100),
      currency: form.get("currency"),
      interval: form.get("interval"),
      enabled: form.has("enabled"),
      download: form.has("download"),
      consent: form.has("consent"),
      version: p?.version ?? 0,
    });
  }
  return (
    <section className="portalCard">
      <h3>
        {plan} · {p?.enabled ? "Offered" : "Hidden"}
      </h3>
      <form onSubmit={save} key={p?.version ?? 0}>
        <label>
          Recurring price
          <input
            name="amount"
            type="number"
            min="1"
            max="999999.99"
            step="0.01"
            defaultValue={p && p.amount / 100}
            required
          />
        </label>
        <div className="buttons">
          <label>
            Currency
            <select name="currency" defaultValue={p?.currency ?? ""} required>
              <option disabled value="">
                Select
              </option>
              {data.currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Billing interval
            <select name="interval" defaultValue={p?.interval}>
              <option value="month">Monthly</option>
              <option value="year">Annual</option>
            </select>
          </label>
        </div>
        <label>
          <input name="download" type="checkbox" defaultChecked={p?.download} />{" "}
          Include benchmark CSV
        </label>
        <label>
          <input name="enabled" type="checkbox" defaultChecked={p?.enabled} />{" "}
          Offer this plan
        </label>
        <label>
          <input name="consent" type="checkbox" required /> I approve these
          terms for new checkouts.
        </label>
        <button disabled={busy} className="solid">
          Save {plan} plan
        </button>
      </form>
    </section>
  );
}
function Revenue({
  data,
  manage,
  act,
  busy,
}: {
  data: Data;
  manage: boolean;
  act: Action;
  busy: boolean;
}) {
  return (
    <>
      <h2>Subscription revenue</h2>
      <p>
        Test transactions only. Amounts are grouped by currency. Monthly
        recurring revenue includes active, renewing subscriptions with annual
        prices divided by twelve.
      </p>
      {data.partial && (
        <p role="alert">
          Partial totals. The view is limited to the most recent 2,000 active
          records and 2,000 invoices.
        </p>
      )}
      {!data.totals?.length && <p>No test revenue recorded.</p>}
      {data.totals?.map((t) => (
        <section key={t.currency}>
          <h3>
            {t.currency} · {t.active} active subscription
            {t.active === 1 ? "" : "s"}
          </h3>
          <div className="cards">
            {[
              ["Monthly recurring revenue", t.mrr],
              ["Collected", t.gross],
              ["Refunds", t.refunds],
              ["Disputed balance", t.disputed],
              ["Collected less refunds", t.gross - t.refunds],
              ["This month's invoices less refunds", t.month],
            ].map(([k, n]) => (
              <div className="portalCard" key={k}>
                {k}
                <strong>{money(Number(n), t.currency)}</strong>
              </div>
            ))}
          </div>
        </section>
      ))}
      <p>
        Totals exclude processing fees and settlement adjustments. Monthly
        figures group payments and refunds by invoice issue month in UTC.
      </p>
      {manage && (
        <>
          <h2>Plan settings</h2>
          <p>
            All paid plans include regional benchmarks. Changes apply to new
            checkouts only.
          </p>
          <div className="columns">
            {data.names.map((plan) => (
              <Configure key={plan} {...{ data, plan, act, busy }} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
function Checkout({
  p,
  busy,
  act,
  resume = false,
}: {
  p: Plan;
  busy: boolean;
  act: Action;
  resume?: boolean;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void act({
          action: "checkout",
          plan: p.plan,
          version: p.version,
          consent: true,
        });
      }}
    >
      <label>
        <input required type="checkbox" /> I agree to{" "}
        {money(p.amount, p.currency)} every {p.interval} until canceled in
        Stripe test mode.
      </label>
      <button className="solid" disabled={busy}>
        {resume ? "Resume checkout" : "Start test checkout"}
      </button>
    </form>
  );
}
function Member({
  data,
  act,
  busy,
}: {
  data: Data;
  act: Action;
  busy: boolean;
}) {
  const m = data.membership;
  return (
    <>
      {m && (
        <section className="portalCard">
          <h2>
            {m.plan} · {m.state}
          </h2>
          <p>
            {money(m.amount, m.currency)} / {m.interval}{" "}
            {m.until !== "-" &&
              " · " +
                (m.renew ? "Renewal" : "Period end") +
                " " +
                new Date(m.until).toLocaleDateString()}
          </p>
          {m.state === "Pending" && data.enabled && (
            <>
              <Checkout
                p={{ ...m, version: m.revision }}
                busy={busy}
                act={act}
                resume
              />
              <button
                disabled={busy}
                className="plain"
                onClick={() => act({ action: "expire" })}
              >
                Cancel pending checkout
              </button>
            </>
          )}
          {data.enabled && (
            <button
              className="plain"
              disabled={busy}
              onClick={() => act({ action: "sync" })}
            >
              Verify payment status
            </button>
          )}
          {!m.active && (
            <p>
              Premium access is inactive. Check payment status or manage your
              subscription.
            </p>
          )}
        </section>
      )}
      {data.enabled && data.portal && (
        <p>
          <button
            className="solid"
            disabled={busy}
            onClick={() => act({ action: "portal" })}
          >
            Manage billing, invoices and cancellation ↗
          </button>
        </p>
      )}
      {m?.active && <Premium download={m.download} />}
      <h2>Access plans</h2>
      <div className="cards">
        <section className="portalCard">
          <ShieldCheck />
          <h3>Public</h3>
          <strong>Free</strong>
          <p>
            Essential statistics, published reports, public participation and
            eligible voting.
          </p>
          <a href="/library">Research library →</a>
        </section>
        {data.names.map((n) => {
          const p = data.plans.find((v) => v.plan === n);
          return (
            <section className="portalCard" key={n}>
              <BarChart3 />
              <h3>{n}</h3>
              {p ? (
                <>
                  <strong>{money(p.amount, p.currency)}</strong>per {p.interval}
                  <p>
                    Regional benchmarks across 55 countries
                    {p.download ? " and downloadable comparison data" : ""}.
                  </p>
                  {!m && data.enabled && <Checkout {...{ p, busy, act }} />}
                </>
              ) : (
                <p>Currently unavailable.</p>
              )}
            </section>
          );
        })}
      </div>
      <p>
        Each subscription covers one verified account. Payments have no effect
        on assessments, nominations, votes or award decisions.
      </p>
    </>
  );
}
export default function Billing({
  me,
  admin = false,
  revision = 0,
}: {
  me: Me;
  admin?: boolean;
  revision?: number;
}) {
  const [data, set] = useState<Data>(),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [error, fail] = useState(""),
    [refresh, bump] = useState(0);
  useEffect(() => {
    let live = true;
    api(admin ? "admin/billing" : "billing")
      .then((r) => {
        if (live) set(r);
      })
      .catch((e) => {
        if (live) {
          set(undefined);
          fail(e.message);
        }
      });
    return () => {
      live = false;
    };
  }, [admin, revision, refresh]);
  const act: Action = async (x) => {
    wait(true);
    say("");
    fail("");
    try {
      const result = await api("billing", { op: "billing", ...x });
      if (result.url) {
        location.assign(result.url);
        return;
      }
      say(
        x.action === "configure" ? "Plan saved." : "Billing status refreshed.",
      );
      bump((v) => v + 1);
    } catch (e) {
      fail((e as Error).message);
      bump((v) => v + 1);
    } finally {
      wait(false);
    }
  };
  return (
    <div className="billing">
      <div className="buttons">
        <b>
          {data?.enabled
            ? "Stripe test mode · Test cards only"
            : "Test checkout offline"}
        </b>
        <button
          disabled={busy}
          className="plain"
          onClick={() => {
            fail("");
            bump((v) => v + 1);
          }}
        >
          Refresh billing
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Opening billing…</p>}
      {data && (
        <>
          {admin ? (
            <Revenue
              data={data}
              act={act}
              busy={busy}
              manage={me.permissions.includes("manage")}
            />
          ) : (
            <Member {...{ data, act, busy }} />
          )}
          <section className="portalCard">
            <h2>Recent invoices</h2>
            {!data.invoices.length ? (
              <p>No invoices yet.</p>
            ) : (
              <div
                className="billScroll"
                tabIndex={0}
                role="region"
                aria-label="Invoice table"
              >
                <table>
                  <thead>
                    <tr>
                      <th>Issued</th>
                      <th>Invoice</th>
                      <th>Plan</th>
                      <th>Status</th>
                      <th>Amount</th>
                      <th>Paid</th>
                      <th>Refunded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.invoices.map((i) => (
                      <tr key={i.reference}>
                        <td>{i.issued.slice(0, 10)}</td>
                        <td>{i.reference}</td>
                        <td>{i.plan}</td>
                        <td>{i.state}</td>
                        <td>{money(i.amount, i.currency)}</td>
                        <td>{money(i.paid, i.currency)}</td>
                        <td>{money(i.refunded, i.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
