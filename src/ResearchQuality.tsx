import { useState, useEffect } from "react";
import { api } from "../packages/shared/src/Portal";

type Job = {
  id: string;
  state: string;
  reason: string;
  disposition: string;
  local?: {
    reason: string;
    topics: string[];
    institutions?: string[];
    projects?: string[];
    goals: number[];
    quantities: string[];
    measured: boolean;
    event: boolean;
    priority: number;
  };
  reference?: { validated?: boolean; english: string; completed: string };
  country: string | null;
  publisher: string | null;
  title: string | null;
  language?: string;
  target?: string;
  ageHours: number | null;
  wake: string | null;
  charge?: string;
  cost?: number;
};
type Metric = {
  provider: string;
  code: string;
  state: string;
  checkpoint: string | null;
  wake?: string;
  attempts?: number;
};
type Page = {
  counts: Record<string, number>;
  items: Job[];
  next: string | null;
};
function groups(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([k, n]) => k + " · " + n).join(" / ");
}
function Statistics({
  metrics,
  unknown,
}: {
  metrics: Metric[];
  unknown: number;
}) {
  const [filter, choose] = useState("");
  const list = metrics.filter((m) => !filter || filter === m.state);
  const [limit, setLimit] = useState(20);
  return (
    <>
      <h3>Refresh audit · {metrics.length} indicators</h3>
      <p>
        Worker checkpoints only. Unscheduled series may still have bundled data.
        A previous successful refresh can remain available during retries.
      </p>
      {[...new Set(metrics.map((m) => m.provider))].map((name) => (
        <p key={name}>
          <strong>{name}</strong> ·{" "}
          {groups(
            metrics.filter((m) => m.provider === name).map((m) => m.state),
          )}
        </p>
      ))}
      {unknown > 0 && <p>{unknown} jobs outside the catalogue need review.</p>}
      <label>
        Refresh state
        <select
          value={filter}
          onChange={(e) => {
            choose(e.target.value);
            setLimit(20);
          }}
        >
          <option value="">All states</option>
          {[...new Set(metrics.map((m) => m.state))].sort().map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <p>
        Showing {Math.min(limit, list.length)} of {list.length}
      </p>
      {list.slice(0, limit).map((m) => (
        <p key={m.code}>
          <a href={"/indicators?series=" + encodeURIComponent(m.code)}>
            {m.code}
          </a>{" "}
          · {m.provider} · {m.state}
          {m.checkpoint && (
            <> · last data {new Date(m.checkpoint).toLocaleString()}</>
          )}
          {m.wake && (
            <>
              {" "}
              · next check or lease expiry {new Date(m.wake).toLocaleString()}
            </>
          )}
          {!!m.attempts && <> · attempts {m.attempts}</>}
        </p>
      ))}
      {list.length > limit && (
        <button className="plain" onClick={() => setLimit(limit + 20)}>
          Show 20 more
        </button>
      )}
    </>
  );
}
export function ResearchQuality() {
  const [view, select] = useState(""),
    [filter, choose] = useState("Draft"),
    [after, cursor] = useState(""),
    [refresh, bump] = useState(0);
  const [data, set] = useState<Page | { metrics: Metric[]; unknown: number }>(),
    [error, fail] = useState(false);
  useEffect(() => {
    if (!view) return;
    const ctl = new AbortController();
    set(undefined);
    fail(false);
    api(
      "news?" + new URLSearchParams({ view, analysis: filter, after }),
      undefined,
      ctl.signal,
    )
      .then((r) => {
        if (!ctl.signal.aborted) set(r);
      })
      .catch(() => {
        if (!ctl.signal.aborted) fail(true);
      });
    return () => ctl.abort();
  }, [view, filter, after, refresh]);
  const go = (v: string) => {
    set(undefined);
    select(v);
    cursor("");
    bump((n) => n + 1);
  };
  const page = data && "items" in data ? data : null;
  const indexed =
    page?.items.filter((j) => j.disposition.startsWith("Indexed")).length ?? 0;
  const cost = page?.items.reduce((sum, j) => sum + (j.cost ?? 0), 0) ?? 0;
  return (
    <section style={{ overflowWrap: "anywhere" }}>
      <div className="buttons">
        <button
          className={view === "quality" ? "solid" : "plain"}
          aria-pressed={view === "quality"}
          onClick={() => go(view === "quality" ? "" : "quality")}
        >
          Research quality
        </button>{" "}
        <button
          className={view === "refresh" ? "solid" : "plain"}
          aria-pressed={view === "refresh"}
          onClick={() => go(view === "refresh" ? "" : "refresh")}
        >
          Refresh audit
        </button>
        {view && (
          <button className="plain" onClick={() => go(view)}>
            Reload snapshot
          </button>
        )}
      </div>
      {view && (
        <>
          {error ? (
            <p role="alert">Could not load this snapshot. Please reload.</p>
          ) : !data ? (
            <p role="status">Checking records…</p>
          ) : null}
          {data && "metrics" in data && <Statistics {...data} />}
          {page && (
            <>
              <h3>Analysis queue</h3>
              <p>
                Local screening · {page.counts.Screened ?? 0} held for review ·{" "}
                {page.counts.Duplicate ?? 0} repeated excerpts ·{" "}
                {page.counts.Reused ?? 0} draft references. These outcomes
                require no new AI call and add no evidence.
              </p>
              <p>
                {Object.entries(page.counts)
                  .map(([k, n]) => k + " · " + n)
                  .join(" / ")}
              </p>
              <p>
                Counts cover all story versions. Page summaries cover only the
                jobs below, newest first. Indexed leads still require review in
                Project histories.
              </p>
              <label>
                Analysis state
                <select
                  value={filter}
                  onChange={(e) => {
                    choose(e.target.value);
                    cursor("");
                  }}
                >
                  <option value="">All states</option>
                  {Object.keys(page.counts).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <p role="status">
                {page.items.length} {page.items.length === 1 ? "job" : "jobs"}{" "}
                on this page · {indexed} indexed
              </p>
              {page.items.length > 0 && (
                <>
                  <p>{groups(page.items.map((j) => j.disposition))}</p>
                  <p>
                    Country scope ·{" "}
                    {groups(page.items.map((j) => j.country ?? "Unavailable"))}
                  </p>
                  <p>
                    Publisher ·{" "}
                    {groups(
                      page.items.map((j) => j.publisher ?? "Unavailable"),
                    )}
                  </p>
                  <p>
                    Draft languages ·{" "}
                    {groups(
                      page.items
                        .filter((j) => j.language)
                        .map((j) => j.language + " → " + j.target),
                    ) || "None"}
                  </p>
                  {page.items.some((j) => j.charge) && (
                    <p>
                      Recorded page cost USD {(cost / 1e6).toFixed(6)} ·{" "}
                      {indexed
                        ? "USD " +
                          (cost / indexed / 1e6).toFixed(6) +
                          " per indexed finding"
                        : "No indexed findings"}{" "}
                      · open reservations excluded
                    </p>
                  )}
                </>
              )}
              {page.items.map((j) => (
                <details key={j.id}>
                  <summary>
                    {j.state} · {j.title || j.id}
                  </summary>
                  <p>
                    {j.disposition}
                    {j.reason !== j.disposition && " · " + j.reason}
                  </p>
                  {j.local && (
                    <p>
                      Local signals · {j.local.reason} ·{" "}
                      {j.local.topics.join(", ") || "No topic match"} ·{" "}
                      {j.local.quantities.join(", ") ||
                        (j.local.measured
                          ? "Number found"
                          : "No quantity detected")}{" "}
                      · {j.local.event ? "Action found" : "No action detected"}{" "}
                      · Suggested goals {j.local.goals.join(", ") || "none"}.
                      Institution leads ·{" "}
                      {j.local.institutions?.join(", ") || "none"}. Project
                      leads · {j.local.projects?.join(", ") || "none"}. Verify
                      names before use. Unverified.
                    </p>
                  )}
                  {j.state === "Reused" && (
                    <p>
                      {j.reference
                        ? (j.reference.validated
                            ? "Corroborated period, stage and implementer · "
                            : "Prior draft (unverified) · ") +
                          j.reference.english
                        : "Prior draft unavailable or expired."}
                    </p>
                  )}
                  <p>
                    {j.country} {j.publisher}{" "}
                    {j.language && j.language + " → " + j.target}
                  </p>
                  <p>
                    Job {j.id}{" "}
                    {j.ageHours !== null && " · age " + j.ageHours + " h"}{" "}
                    {j.wake &&
                      " · eligible from " + new Date(j.wake).toLocaleString()}
                  </p>
                  {j.charge && (
                    <p>
                      {j.charge}{" "}
                      {j.cost !== undefined &&
                        " · USD " + (j.cost / 1e6).toFixed(6)}
                    </p>
                  )}
                </details>
              ))}
              {page.next && (
                <button className="plain" onClick={() => cursor(page.next!)}>
                  Older jobs
                </button>
              )}
              {after && (
                <button className="plain" onClick={() => cursor("")}>
                  Newest jobs
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
