import { useEffect, useState } from "react";
import { api, type Run } from "../packages/shared/src/Portal";
type Entry = {
  id: string;
  module: string;
  vendor: string;
  model: string;
  country: string;
  host: string;
  basis: string;
  outcome: string;
  state: string;
  cost: number;
  hold: number;
  input: number;
  output: number;
  verified: boolean;
  translation: boolean;
};
type View = {
  month: string;
  now: string;
  next: string;
  paid: boolean;
  paused: boolean;
  queued: number;
  rules: { revision: number; remaining: number; expires: string } & Record<
    string,
    boolean | string | number
  >;
  entries: Entry[];
  quality: { module: string; samples: string; stop: string }[];
  bills: { vendor: string; amount: number; reference: string }[];
  calls: number;
  today: number;
  held: number;
  spent: number;
  reserved: number;
  forecast: number | null;
  searches: number;
  searchesToday: number;
};
const money = (v: number) => "$" + (v / 1e6).toFixed(6);
const total = (
  rows: Entry[],
  field: "cost" | "hold" | "input" | "output" = "cost",
) => rows.reduce((v, r) => v + r[field], 0);
const dimensions = [
  "module",
  "country",
  "host",
  "model",
  "vendor",
  "basis",
  "outcome",
  "state",
] as const;
const labels: Record<string, string> = {
  news: "News excerpts",
  research: "Original research",
  reports: "Reports and briefings",
  questions: "Ask and interpretation",
  feedback: "Feedback",
  surveys: "Questionnaires",
  translations: "Additional news translations",
  tavily: "Tavily search",
  economy: "Economy mode",
};
export default function Expenditure({
  admin,
  run,
}: {
  admin: boolean;
  run: Run;
}) {
  const [month, setMonth] = useState(""),
    [serial, refresh] = useState(0),
    [view, set] = useState<View | null>(),
    [loading, busy] = useState(false),
    [dimension, group] = useState<(typeof dimensions)[number]>("module"),
    [amount, price] = useState(""),
    [vendor, select] = useState("OpenAI"),
    [reference, ref] = useState(""),
    [baseline, compare] = useState(""),
    [count, limit] = useState(1);
  useEffect(() => {
    const controller = new AbortController();
    set(undefined);
    busy(true);
    async function load() {
      const page = (after: string) =>
        api(
          "news?" + new URLSearchParams({ view: "expenditure", month, after }),
          undefined,
          controller.signal,
        );
      const first: View = await page("");
      if (controller.signal.aborted) return;
      set(first);
      let next = first.next;
      const rows = new Map(first.entries.map((e) => [e.id, e]));
      while (next && !controller.signal.aborted) {
        const more: View = await page(next);
        if (controller.signal.aborted) return;
        for (const e of more.entries) rows.set(e.id, e);
        if (next === more.next) throw Error();
        next = more.next;
        set({ ...first, next, entries: [...rows.values()] });
      }
    }
    load()
      .catch(() => {
        if (!controller.signal.aborted) set(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) busy(false);
      });
    return () => controller.abort();
  }, [month, serial]);
  const reload = () => refresh((n) => n + 1);
  async function change(action: string, fields: object, message: string) {
    if (!view || !window.confirm(message)) return;
    if (
      await run({
        op: "director",
        action,
        ...fields,
        revision: view.rules.revision,
        consent: true,
      })
    ) {
      price("");
      ref("");
      reload();
    }
  }
  if (!view)
    return view === null ? (
      <p role="alert">
        Costs unavailable. <button onClick={reload}>Retry</button>
      </p>
    ) : (
      <p role="status">Loading costs…</p>
    );
  const v = view,
    r = v.rules,
    items = v.entries,
    groups = new Map<string, Entry[]>();
  for (const item of items) {
    const k = item[dimension];
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(item);
  }
  const research = items.filter((e) => ["news", "research"].includes(e.module)),
    drafts = research.filter((e) => e.outcome === "Draft").length,
    verified = research.filter((e) => e.verified).length;
  const current = v.now.slice(0, 7),
    active = r.remaining > 0 && r.expires > v.now;
  return (
    <section>
      <h3>AI costs</h3>
      <p>
        Paid AI {v.paid ? "on" : "off"} · Collection{" "}
        {v.paused ? "paused" : "unpaused"} · As of {v.now}
      </p>
      <p>
        Today UTC · {v.calls} calls reserved · {money(v.today)} metered ·{" "}
        {money(v.held)} held · {v.searchesToday} Tavily attempts
      </p>
      <div className="buttons">
        <label>
          Ledger month (UTC){" "}
          <input
            type="month"
            value={v.month}
            max={current}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        <button onClick={reload}>Refresh costs</button>
      </div>
      <p>
        {v.month} · {money(v.spent)} metered · {money(v.reserved)} held ·{" "}
        {v.searches} Tavily attempts (separate billing)
      </p>
      {v.forecast !== null && (
        <p>
          Month-end estimate {money(v.forecast)} at the average daily rate
          including today. Excludes holds and searches.
        </p>
      )}
      {loading ? (
        <p role="status">Reading historical charges · {items.length} loaded</p>
      ) : (
        <>
          <h4>Charge breakdown</h4>
          <p>
            {items.length} records · {total(items, "input")} input and{" "}
            {total(items, "output")} output tokens ·{" "}
            {items.filter((i) => i.translation).length} requests included
            additional translation. Translation shares the request cost.
          </p>
          {(v.spent !== total(items) ||
            v.reserved !== total(items, "hold")) && (
            <p role="alert">
              Ledger and budget totals differ. Refresh and investigate before
              reconciling.
            </p>
          )}
          <label>
            Group charges by{" "}
            <select
              value={dimension}
              onChange={(e) => group(e.target.value as typeof dimension)}
            >
              {dimensions.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <ul
            style={{
              maxHeight: 300,
              overflow: "auto",
              overflowWrap: "anywhere",
            }}
            tabIndex={0}
            aria-label="Charge groups"
          >
            {[...groups]
              .sort((a, b) => total(b[1]) - total(a[1]))
              .map(([k, list]) => (
                <li key={k}>
                  <strong>{k === "-" ? "Unattributed" : k}</strong> ·{" "}
                  {list.length} records · {money(total(list))} metered ·{" "}
                  {money(total(list, "hold"))} held · {total(list, "input")} in
                  / {total(list, "output")} out
                </li>
              ))}
          </ul>
          <h4>Research results</h4>
          <p>
            {money(total(research))} across excerpts and originals · {drafts}{" "}
            drafts · {drafts ? money(total(research) / drafts) : "Unavailable"}{" "}
            per draft · {verified} linked verified leads ·{" "}
            {verified ? money(total(research) / verified) : "Unavailable"} per
            verified lead.
          </p>
          <p>
            Rejected research cost{" "}
            {money(total(research.filter((i) => i.outcome === "Rejected")))}.
            Results use current review states. Historical tags may be
            incomplete. Savings require a comparable baseline.
          </p>
          <label>
            Comparable cost per draft (USD)
            <input
              type="number"
              min="0"
              step="0.000001"
              value={baseline}
              onChange={(e) => compare(e.target.value)}
            />
          </label>
          {Number(baseline) > 0 && (
            <p>
              {drafts &&
              !v.reserved &&
              v.spent === total(items) &&
              !items.some((i) => i.module === "Unknown") &&
              Number.isFinite(Number(baseline) * drafts * 1e6)
                ? "Estimated savings for the same draft count " +
                  money(Number(baseline) * drafts * 1e6 - total(research)) +
                  " (negative means higher cost)."
                : "Savings unavailable. Check drafts, holds and incomplete attribution."}
            </p>
          )}
          <h4>Provider statements</h4>
          <p>
            Compare a closed month with provider records in USD. Estimates and
            usage reports are distinct from invoices. Statements never release
            holds.
          </p>
          {v.bills.map((b) => {
            const list = items.filter((i) => i.vendor === b.vendor);
            return (
              <p key={b.vendor}>
                {b.vendor} · {b.reference} · {money(b.amount)} billed{" "}
                {b.vendor === "Tavily"
                  ? " · " + v.searches + " search attempts"
                  : " · billed minus metered " +
                    money(b.amount - total(list)) +
                    " · unresolved " +
                    money(total(list, "hold"))}
              </p>
            );
          })}
          {admin && v.month < current && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void change(
                  "costBill",
                  {
                    vendor,
                    amount: Math.round(Number(amount) * 1e6),
                    reference,
                    month: v.month,
                  },
                  "Permanently record " +
                    vendor +
                    " " +
                    v.month +
                    " USD " +
                    amount +
                    " using " +
                    reference +
                    "?",
                );
              }}
            >
              <label>
                Provider{" "}
                <select value={vendor} onChange={(e) => select(e.target.value)}>
                  {["OpenAI", "OpenRouter", "Tavily"].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                Statement total USD{" "}
                <input
                  type="number"
                  min="0"
                  max="1000"
                  step="0.000001"
                  required
                  value={amount}
                  onChange={(e) => price(e.target.value)}
                />
              </label>
              <label>
                Statement reference (no secrets){" "}
                <input
                  required
                  pattern="[a-zA-Z0-9_.\-]{3,64}"
                  value={reference}
                  onChange={(e) => ref(e.target.value)}
                />
              </label>
              <button disabled={v.bills.some((b) => b.vendor === vendor)}>
                Record statement
              </button>
            </form>
          )}
        </>
      )}
      <h3>Spending controls</h3>
      <p>
        Stop paid AI in Operations before opening modules, resetting stops or
        granting an allowance. Economy mode limits calls to 20 per day, $0.20
        daily, $3 monthly, $0.10 per user daily and $0.01 per mission. Lower
        worker caps still apply.
      </p>
      {Object.entries(labels).map(([module, label]) => {
        const q = v.quality.find((a) => a.module === module),
          on = !!r[module];
        return (
          <div key={module}>
            <p>
              <strong>{label}</strong> · {on ? "On" : "Off"}{" "}
              {q &&
                " · " +
                  q.samples.length +
                  " recent results · " +
                  q.samples.replaceAll("A", "").length +
                  " invalid"}{" "}
              {q && q.stop !== "-" && <strong>Stopped · {q.stop}</strong>}
            </p>
            {admin && (
              <div className="buttons">
                <button
                  disabled={v.paid && (module === "economy" ? on : !on)}
                  onClick={() =>
                    change(
                      "costSwitch",
                      { module, value: !on },
                      "Change " + label + " to " + (on ? "off" : "on") + "?",
                    )
                  }
                >
                  {on ? "Disable " : "Enable "}
                  {label}
                </button>
                {q && q.stop !== "-" && (
                  <button
                    disabled={v.paid}
                    onClick={() =>
                      change(
                        "costReset",
                        { module },
                        "Have you reviewed the failed results and corrected the cause?",
                      )
                    }
                  >
                    Reset {label}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      <h4>Excerpt quarantine</h4>
      <p>
        {v.queued} queued ·{" "}
        {active
          ? r.remaining + " reservations available until " + r.expires
          : "No active allowance"}
        . New and historical excerpts share one allowance. Interrupted work
        stays separate.
      </p>
      {admin &&
        (active ? (
          <button
            onClick={() =>
              change(
                "costRelease",
                { count: 0 },
                "Revoke remaining excerpt reservations?",
              )
            }
          >
            Revoke allowance
          </button>
        ) : (
          <div className="buttons">
            <label>
              Reservations{" "}
              <input
                type="number"
                min={1}
                max={20}
                value={count}
                onChange={(e) => limit(Number(e.target.value))}
              />
            </label>
            <button
              disabled={
                v.paid ||
                !r.news ||
                !Number.isInteger(count) ||
                count < 1 ||
                count > 20
              }
              onClick={() =>
                change(
                  "costRelease",
                  { count },
                  "Allow up to " +
                    count +
                    " excerpt reservations within 24 hours if paid AI is separately authorized?",
                )
              }
            >
              Grant 24-hour allowance
            </button>
          </div>
        ))}
    </section>
  );
}
