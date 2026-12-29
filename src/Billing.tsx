import { useEffect, useState, type FormEvent } from "react";
import { BarChart3, ShieldCheck, Download } from "lucide-react";
import { api, type Me } from "../packages/shared/src/Portal";
import { regions } from "./atlasData";
import { useResource, type Catalog } from "./registryClient";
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
type Grant = { id: string; name: string; goal: number; download: boolean };
type Data = {
  grants?: Grant[];
  sharing?: {
    organizations: { org: string; name: string }[];
    version: number;
    goal: number;
    download: boolean;
    enabled: boolean;
    current: boolean;
  };
  breakdown?: (Total & { plan: string })[];
  activity?: {
    month: string;
    limited: boolean;
    rows: {
      plan: string;
      code: string;
      views: number;
      exports: number;
      api: number;
      shared: number;
    }[];
  };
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
type Comparison = {
  year: number;
  base: number;
  name: string;
  code: string;
  unit: string;
  suffix: string;
  changeUnit: string;
  blocked: boolean;
  publisher: string;
  source: string;
  revision: string;
  updated: string;
  aspiration: number;
  goal: number;
  context: boolean;
  rows: {
    country: string;
    region: string;
    level: number | null;
    median: number | null;
    reporting: number;
    total: number;
    change: number | null;
    difference: number | null;
  }[];
};
const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  }).format(amount / 100);
function Premium({ access }: { access: Grant[] }) {
  const catalog = useResource<Catalog>("/api/registry");
  const [source, choose] = useState(access[0].id),
    [code, pick] = useState(""),
    [region, filter] = useState(""),
    [year, setYear] = useState(2024);
  const grant = access.find((a) => a.id === source) ?? access[0];
  const options =
    catalog?.series.filter((m) => !grant.goal || m.goal === grant.goal) ?? [];
  const selected =
    options.find((m) => m.code === code) ??
    options.find((m) => m.code === "EG.ELC.ACCS.ZS") ??
    options[0];
  const query = selected
    ? new URLSearchParams({
        indicator: selected.code,
        year: String(year),
        ...(grant.id ? { licence: grant.id } : {}),
      }).toString()
    : "";
  const [result, set] = useState<{
    query: string;
    data?: Comparison;
    error?: string;
  }>();
  useEffect(() => {
    if (!query) return;
    let live = true;
    api("premium?" + query)
      .then((data) => {
        if (live) set({ query, data });
      })
      .catch((e) => {
        if (live) set({ query, error: e.message });
      });
    return () => {
      live = false;
    };
  }, [query]);
  const data = result?.query === query ? result.data : undefined;
  const rows = data?.rows
    .filter((r) => !region || region === r.region)
    .sort((a, b) => (b.difference ?? -Infinity) - (a.difference ?? -Infinity));
  const format = (v: number | null, suffix = "") =>
    v === null
      ? "—"
      : v.toLocaleString("en", { maximumSignificantDigits: 9 }) + suffix;
  return (
    <section className="portalCard premiumPanel">
      <h2>Regional benchmarks</h2>
      {access.length > 1 && (
        <label>
          Access through
          <select
            value={grant.id}
            onChange={(e) => {
              choose(e.target.value);
              pick("");
            }}
          >
            {access.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
                {a.goal ? " · Goal " + a.goal : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      <p>
        {grant.name} · {options.length} indicators ·{" "}
        {grant.download ? "CSV included" : "View only"}
      </p>
      <label>
        Benchmark indicator
        <select
          value={selected?.code ?? ""}
          onChange={(e) => pick(e.target.value)}
        >
          {options.map((m) => (
            <option key={m.code} value={m.code}>
              {m.name} · {m.code}
            </option>
          ))}
        </select>
      </label>
      <div className="buttons">
        <label>
          Region
          <select value={region} onChange={(e) => filter(e.target.value)}>
            <option value="">All regions</option>
            {regions.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Benchmark year
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {Array.from(
              { length: new Date().getUTCFullYear() - 1999 },
              (_, i) => (
                <option key={i}>{2000 + i}</option>
              ),
            )}
          </select>
        </label>
      </div>
      {catalog === null ? (
        <p role="alert">Catalogue unavailable. Refresh billing to retry.</p>
      ) : result?.query === query && result.error ? (
        <p role="alert">{result.error}</p>
      ) : !data ? (
        <p role="status">Loading comparison…</p>
      ) : (
        <>
          <h3>{data.name}</h3>
          <p>
            Aspiration {data.aspiration} · Goal {data.goal} · {data.code}{" "}
            {data.context ? " · Context only" : ""}
          </p>
          <p>
            Level in {data.unit}. Changes and differences in {data.changeUnit}.
            Reporting counts exclude missing data (—).{" "}
            {data.blocked
              ? "Local currencies cannot be compared across countries."
              : "The regional median gives each reporting member equal weight."}
          </p>
          {grant.download && (
            <a
              className="plain"
              download
              href={"/api/premium.csv?" + query + "&revision=" + data.revision}
            >
              <Download size={16} /> All 55 members · CSV
            </a>
          )}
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
                  <th>{year}</th>
                  <th>Median</th>
                  <th>Reporting</th>
                  <th>vs median</th>
                  <th>Change since {data.base}</th>
                </tr>
              </thead>
              <tbody>
                {rows?.map((r) => (
                  <tr key={r.country}>
                    <th>{r.country}</th>
                    <td>{r.region}</td>
                    <td>{format(r.level, data.suffix)}</td>
                    <td>{format(r.median, data.suffix)}</td>
                    <td>
                      {r.reporting}/{r.total}
                    </td>
                    <td>{format(r.difference)}</td>
                    <td>{format(r.change)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            <a href={data.source} target="_blank" rel="noreferrer">
              {data.publisher} ↗
            </a>{" "}
            · {data.updated} · Revision {data.revision.slice(0, 12)}
          </p>
        </>
      )}
    </section>
  );
}
function Sharing({
  data,
  act,
  busy,
}: {
  data: Data;
  act: Action;
  busy: boolean;
}) {
  const s = data.sharing!;
  return (
    <section className="portalCard">
      <h2>Institutional licence</h2>
      <p>
        Share benchmarks with currently verified representatives of one
        institution. The first activation binds this subscription to that
        institution. Billing and API keys stay private.
      </p>
      {s.enabled && (
        <p>
          {s.current ? "Sharing active" : "Sharing suspended"} ·{" "}
          {s.goal ? "Goal " + s.goal : "All indicators"} ·{" "}
          {s.download ? "CSV included" : "View only"}
        </p>
      )}
      {s.organizations.length ? (
        <form
          key={s.version}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act({
              action: "share",
              version: s.version,
              enabled: true,
              org: f.get("org"),
              goal: Number(f.get("goal")),
              download: f.has("download"),
              consent: f.has("consent"),
            });
          }}
        >
          <label>
            Verified institution
            <select name="org" required>
              {s.organizations.map((o) => (
                <option key={o.org} value={o.org}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Indicator scope
            <select name="goal" defaultValue={s.goal}>
              <option value="0">All indicators</option>
              {Array.from({ length: 20 }, (_, i) => (
                <option key={i} value={i + 1}>
                  Goal {i + 1}
                </option>
              ))}
            </select>
          </label>
          {data.membership?.download && (
            <label>
              <input
                type="checkbox"
                name="download"
                defaultChecked={s.download}
              />{" "}
              Allow shared CSV downloads
            </label>
          )}
          <label>
            <input type="checkbox" name="consent" required /> I authorize these
            institutional access terms.
          </label>
          <button className="solid" disabled={busy}>
            Save institutional licence
          </button>
        </form>
      ) : (
        <p>Verify your institutional profile claim to activate sharing.</p>
      )}
      {s.enabled && (
        <button
          className="plain"
          disabled={busy}
          onClick={() =>
            act({
              action: "share",
              enabled: false,
              consent: true,
              version: s.version,
            })
          }
        >
          Stop sharing
        </button>
      )}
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
      {data.breakdown?.map((t) => (
        <p key={t.currency + t.plan}>
          <b>
            {t.plan} · {t.currency}
          </b>{" "}
          · {t.active} active · {money(t.mrr, t.currency)} monthly recurring ·{" "}
          {money(t.gross - t.refunds, t.currency)} collected less refunds
        </p>
      ))}
      {data.activity && (
        <section>
          <h3>Indicator usage · {data.activity.month} UTC</h3>
          <p>
            Successful benchmark reads, CSV exports and licensed API pages.
            Shared requests are included in views and exports. Subscription
            revenue is counted once per plan.
          </p>
          {data.activity.limited && (
            <p role="alert">Partial usage limited to 2,000 requests.</p>
          )}
          {!data.activity.rows.length ? (
            <p>No indicator activity this month.</p>
          ) : (
            <div
              className="billScroll"
              tabIndex={0}
              role="region"
              aria-label="Indicator usage"
            >
              <table>
                <thead>
                  <tr>
                    <th>Plan</th>
                    <th>Indicator</th>
                    <th>Views</th>
                    <th>CSV</th>
                    <th>API</th>
                    <th>Shared</th>
                  </tr>
                </thead>
                <tbody>
                  {data.activity.rows.map((r) => (
                    <tr key={r.plan + r.code}>
                      <th>{r.plan}</th>
                      <td>{r.code === "all" ? "Access digest" : r.code}</td>
                      <td>{r.views}</td>
                      <td>{r.exports}</td>
                      <td>{r.api}</td>
                      <td>{r.shared}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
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
      {data.sharing && <Sharing {...{ data, act, busy }} />}
      {(m?.active || !!data.grants?.length) && (
        <Premium
          key={JSON.stringify([m, data.grants])}
          access={[
            ...(m?.active
              ? [
                  {
                    id: "",
                    name: m.plan + " subscription",
                    goal: 0,
                    download: m.download,
                  },
                ]
              : []),
            ...(data.grants ?? []),
          ]}
        />
      )}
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
                    Regional benchmarks for all 827 indicators across 55
                    countries
                    {n === "Institution"
                      ? " with optional verified institutional sharing"
                      : ""}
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
        Each subscription has one billing owner. Payments have no effect on
        assessments, nominations, votes or award decisions.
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
            <Member key={refresh + ":" + revision} {...{ data, act, busy }} />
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
