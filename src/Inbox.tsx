import { useEffect, useState, type FormEvent } from "react";
import { Bell, CalendarDays, Mail, FileText } from "lucide-react";
import { api, type Run, type Me } from "./Portal";
import { useResource, type Catalog } from "./registryClient";
import { countries, regions, metrics } from "./atlasData";
import "./inbox.css";
type Subscription = {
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
  const catalog = useResource<Catalog>("/api/registry");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    wait(true);
    await run({
      op: "subscribe",
      version: s.version,
      place: f.get("place"),
      metric: f.get("metric"),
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
        Choose one area and topic for reports and evidence alerts. Account and
        submission decisions always appear in your inbox.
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
            Topic
            <select
              key={catalog ? "ready" : "loading"}
              name="metric"
              defaultValue={s.metric}
              disabled={!catalog && s.metric !== "all"}
            >
              <option value="all">Access digest · three indicators</option>
              {(catalog?.series ?? metrics).map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name} · {m.code}
                </option>
              ))}
            </select>
          </label>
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
              {days[cadence]} at 08:00 UTC · Statistical summary in {me.locale}.
              Single-series reports use the latest available year.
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
            Send private update reminders and evidence alerts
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
      {(s.mailAlerts || s.mailReports || s.watch || s.cadence !== "Off") && (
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
          <b>{item.title}</b>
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
                {/^https:\/\/data\.worldbank\.org\/indicator\/[A-Z0-9.]+$/.test(
                  line,
                ) ? (
                  <a href={line} target="_blank" rel="noreferrer">
                    World Bank · {line.split("/").at(-1)} ↗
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
