import { useEffect, useState, type FormEvent } from "react";
import { Bell, CalendarDays, Mail, FileText } from "lucide-react";
import { api, type Run, type Me } from "../packages/shared/src/Portal";
import { useResource, type Catalog } from "./registryClient";
import { countries, regions, metrics } from "./atlasData";
import "./inbox.css";
type Rule = { code: string; mode: string; threshold?: number };
type Subscription = {
  rules: Rule[];
  language: string;
  version: number;
  place: string;
  metric: string;
  cadence: string;
  watch: boolean;
  mailReports: boolean;
  mailAlerts: boolean;
  nextReport: string;
};
type Item = {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  at: string;
  unread: boolean;
  state: string;
};
type Result = {
  items: Item[];
  subscription: Subscription;
  periods: string[];
  unread: number;
  next: string | null;
  worker: boolean;
  email: boolean;
};
const date = (v: string) => new Date(v).toLocaleString();
const days: Record<string, string> = {
  Daily: "Every day",
  Weekly: "Every Monday",
  Monthly: "First day of each month",
  Quarterly: "First day of each quarter",
  Annual: "1 January",
};
function Preferences({ data, run, me }: { data: Result; run: Run; me: Me }) {
  const s = data.subscription;
  const [cadence, period] = useState(s.cadence),
    [alerts, sendAlerts] = useState(s.mailAlerts),
    [reports, sendReports] = useState(s.mailReports),
    [busy, wait] = useState(false);
  const [rules, setRules] = useState<Rule[]>(s.rules);
  const [language, setLanguage] = useState(s.language);
  const catalog = useResource<Catalog>("/api/registry");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    wait(true);
    await run({
      op: "subscribe",
      version: s.version,
      place: f.get("place"),
      metric: rules[0]?.code ?? "all",
      rules,
      language,
      cadence,
      watch: f.has("watch"),
      mailAlerts: alerts,
      mailReports: reports,
      consent: f.has("consent"),
    });
    wait(false);
  }
  return (
    <section className="portalCard">
      <h2>Subscriptions</h2>
      <p>
        Choose one geography and up to three indicators for reports and alerts.
        Account and submission decisions always appear in your inbox.
      </p>
      {me.removal ? (
        <p>Subscriptions are paused during account removal.</p>
      ) : (
        <form onSubmit={save}>
          <label>
            Geography
            <select name="place" defaultValue={s.place}>
              <option value="AFR">Africa</option>
              <optgroup label="Regions">
                {regions.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </optgroup>
              <optgroup label="Countries">
                {countries.map((c) => (
                  <option value={c.code} key={c.code}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <label>
            Delivery language
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option value="">Profile language · {me.locale}</option>
              <option value="en">English</option>
              <option value="fr">Français</option>
              <option value="pt">Português</option>
              <option value="sw">Kiswahili</option>
              <option value="ar">العربية</option>
            </select>
          </label>
          {(rules.length ? rules : [{ code: "all", mode: "Off" } as Rule]).map(
            (r, i) => {
              const update = (change: Rule) => {
                const next = [...rules];
                next[i] = change;
                setRules(next);
              };
              const selected = catalog?.series.find((m) => m.code === r.code);
              return (
                <div key={i} className="watchRule">
                  <label>
                    {i ? "Indicator " + (i + 1) : "Topic"}
                    <select
                      name={i ? "additional" : "metric"}
                      value={r.code}
                      required
                      disabled={!catalog}
                      onChange={(e) => {
                        const code = e.target.value;
                        if (code === "all") setRules([]);
                        else update({ code, mode: "Off" });
                      }}
                    >
                      {!i && rules.length <= 1 && (
                        <option value="all">
                          Access digest · three indicators
                        </option>
                      )}
                      {i > 0 && <option value="">Select indicator</option>}
                      {!catalog && r.code !== "all" && (
                        <option value={r.code}>{r.code}</option>
                      )}
                      {(catalog?.series ?? metrics)
                        .filter(
                          (m) =>
                            !rules.some((v, j) => j !== i && v.code === m.code),
                        )
                        .map((m) => (
                          <option key={m.code} value={m.code}>
                            {m.name} · {m.code}
                          </option>
                        ))}
                    </select>
                  </label>
                  {selected && (
                    <small>
                      {selected.name} · Goal {selected.goal} · {selected.code}
                    </small>
                  )}
                  {r.code && r.code !== "all" && (
                    <>
                      <label>
                        Alert rule {i + 1}
                        <select
                          value={r.mode}
                          onChange={(e) =>
                            update({ code: r.code, mode: e.target.value })
                          }
                        >
                          <option value="Off">No statistical alerts</option>
                          <option value="Change">
                            New year, level or coverage change
                          </option>
                          <option value="Rise">Level rises</option>
                          <option value="Fall">Level falls</option>
                          <option value="Above">Crosses above threshold</option>
                          <option value="Below">Crosses below threshold</option>
                        </select>
                      </label>
                      {["Above", "Below"].includes(r.mode) && (
                        <label>
                          Threshold {i + 1} in source units
                          <input
                            type="number"
                            required
                            step="any"
                            value={r.threshold ?? ""}
                            onChange={(e) =>
                              update({
                                ...r,
                                threshold:
                                  e.target.value === ""
                                    ? undefined
                                    : e.target.valueAsNumber,
                              })
                            }
                          />
                        </label>
                      )}
                    </>
                  )}
                  {i > 0 && (
                    <button
                      type="button"
                      className="plain"
                      onClick={() => setRules(rules.filter((_, j) => j !== i))}
                    >
                      Remove indicator {i + 1}
                    </button>
                  )}
                </div>
              );
            },
          )}
          {catalog === null && (
            <p role="alert">
              Indicator catalogue unavailable. Reload to change indicators.
            </p>
          )}
          {catalog &&
            rules.length > 0 &&
            rules.length < 3 &&
            rules.every((r) => r.code) && (
              <button
                type="button"
                className="plain"
                onClick={() => setRules([...rules, { code: "", mode: "Off" }])}
              >
                Add indicator
              </button>
            )}
          {rules.length > 0 && (
            <p>
              <small>
                Saving sets the comparison baseline. Hourly checks compare the
                latest available national value or the median across reporting
                members. Coverage can change.
              </small>
            </p>
          )}
          <label>
            Report schedule
            <select
              value={cadence}
              onChange={(e) => {
                period(e.target.value);
                if (e.target.value === "Off") sendReports(false);
              }}
            >
              {data.periods.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          {cadence !== "Off" && (
            <small>
              {days[cadence]} at 08:00 UTC. Each selected indicator uses its
              latest available year.
            </small>
          )}
          <label>
            <input type="checkbox" name="watch" defaultChecked={s.watch} />{" "}
            Alert me when matching evidence is released. Checked hourly.
          </label>
          <h3>
            <Mail size={18} /> Email copies
          </h3>
          <label>
            <input
              type="checkbox"
              checked={alerts}
              onChange={(e) => sendAlerts(e.target.checked)}
            />{" "}
            Email statistical alerts and private update reminders
          </label>
          <label>
            <input
              type="checkbox"
              disabled={cadence === "Off"}
              checked={reports}
              onChange={(e) => sendReports(e.target.checked)}
            />{" "}
            Email scheduled reports
          </label>
          {(reports || alerts) && (
            <label>
              <input name="consent" type="checkbox" required /> I agree to
              receive these emails at {me.email} when delivery is enabled.
            </label>
          )}
          <button className="solid" disabled={busy}>
            Save subscriptions
          </button>
        </form>
      )}
      {(s.mailAlerts ||
        s.mailReports ||
        s.watch ||
        s.rules.some((r) => r.mode !== "Off") ||
        s.cadence !== "Off") && (
        <button
          className="plain"
          disabled={busy}
          onClick={async () => {
            wait(true);
            await run({ op: "unsubscribe" });
            wait(false);
          }}
        >
          Unsubscribe from all updates
        </button>
      )}
      <p>
        <small>
          Unsubscribing stops scheduled reports, evidence alerts and optional
          emails. Sign-in codes and private account notices remain available.
        </small>
      </p>
    </section>
  );
}
function Message({ item, run }: { item: Item; run: Run }) {
  const [open, toggle] = useState(false);
  return (
    <article className="inboxMessage">
      <button
        className="noticeSummary"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {item.kind === "Report" ? <FileText size={19} /> : <Bell size={19} />}
        <span>
          <b dir="auto">{item.title}</b>
          <small>
            {date(item.at)} ·{" "}
            {item.state === "Inbox"
              ? "Inbox only"
              : item.state === "Accepted"
                ? "Email submitted to provider"
                : "Email · " + item.state}
          </small>
        </span>
        {item.unread && <span className="newNotice">New</span>}
      </button>
      {open && (
        <div className="noticeBody">
          {item.body.split("\n").map((line, i, lines) =>
            line.startsWith("SHA-256 ") ? (
              <details key={i}>
                <summary>Source fingerprint</summary>
                <small>{line}</small>
              </details>
            ) : (
              <div
                key={i}
                dir="auto"
                className={
                  item.kind === "Report" &&
                  (i === 0 || (!lines[i - 1] && lines[i + 1]))
                    ? "reportHeading"
                    : ""
                }
              >
                {/^https:\/\/(?:data\.worldbank\.org\/indicator\/|unstats\.un\.org\/SDGAPI\/v1\/sdg\/Series\/Data\?seriesCode=)[A-Z0-9._]+$/.test(
                  line,
                ) ? (
                  <a href={line} target="_blank" rel="noreferrer">
                    {line.includes("unstats.un.org")
                      ? "UN SDG · " + line.split("=").at(-1)
                      : "World Bank · " + line.split("/").at(-1)}{" "}
                    ↗
                  </a>
                ) : (
                  line || <br />
                )}
              </div>
            ),
          )}
          <div className="buttons">
            {/^\/(account(?:\/billing)?|admin(?:\/publications)?|library\/[a-f0-9]{36}|institutions|awards|participate|intelligence)(\?|$)/.test(
              item.link,
            ) && (
              <a href={item.link}>
                Open {item.kind === "Report" ? "dashboard" : "record"} →
              </a>
            )}
            {item.unread && (
              <button
                className="plain"
                onClick={() => run({ op: "readNotice", id: item.id })}
              >
                Mark as read
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
export default function Inbox({
  run,
  revision,
  me,
}: {
  run: Run;
  revision: number;
  me: Me;
}) {
  const [stack, page] = useState<string[]>([]),
    [data, set] = useState<Result>(),
    [error, fail] = useState(""),
    [reload, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    fail("");
    api("inbox" + (stack.length ? "/" + stack.at(-1) : ""))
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
  }, [stack, revision, reload]);
  const retry = () => refresh((v) => v + 1);
  if (!data)
    return error ? (
      <p role="alert">
        {error} <button onClick={retry}>Retry</button>
      </p>
    ) : (
      <p>Loading inbox…</p>
    );
  const s = data.subscription;
  return (
    <div className="inboxGrid">
      <div>
        <section className="portalCard">
          <div className="buttons">
            <h2>Inbox · {data.unread} unread</h2>
            <button className="plain" onClick={retry}>
              Refresh inbox
            </button>
          </div>
          <p>
            <CalendarDays size={16} />{" "}
            {s.cadence === "Off"
              ? "No scheduled reports"
              : "Next report · " + date(s.nextReport) + " local time"}
          </p>
          <p className="inboxMode">
            {data.worker ? "Scheduler online" : "No active scheduler reporting"}{" "}
            · {data.email ? "Email enabled" : "Email offline"}
          </p>
          {!data.items.length && (
            <p>
              Your inbox is empty. Account activity, review decisions and
              subscribed reports will appear here.
            </p>
          )}
          {data.items.map((item) => (
            <Message key={item.id} item={item} run={run} />
          ))}
          {(!!stack.length || data.next) && (
            <div className="buttons">
              <button
                className="plain"
                disabled={!stack.length}
                onClick={() => page(stack.slice(0, -1))}
              >
                Newer
              </button>
              <button
                className="plain"
                disabled={!data.next}
                onClick={() => page([...stack, data.next!])}
              >
                Older
              </button>
            </div>
          )}
        </section>
        <p>
          <a href="/account">← My account</a>
        </p>
      </div>
      <Preferences key={s.version} data={data} run={run} me={me} />
    </div>
  );
}
