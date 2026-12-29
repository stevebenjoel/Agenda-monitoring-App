import { useEffect, useState } from "react";
import { api, type Run } from "../packages/shared/src/Portal";
type Choice = Publication & {
  id: string;
  title: string;
  country: string;
  period?: string;
  kind: "Headline" | "Indicator";
  updated: string;
};
export function ReleaseList({ run, revision }: { run: Run; revision: number }) {
  const [open, toggle] = useState(false),
    [list, set] = useState<Choice[]>(),
    [error, fail] = useState(false),
    [query, filter] = useState("");
  useEffect(() => {
    if (!open) return;
    let active = true;
    set(undefined);
    fail(false);
    api("news?view=selections")
      .then((rows) => {
        if (active) set(rows);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [open, revision]);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Manage public releases</summary>
      <p>
        Approved and queued records remain listed here even when source checks
        hide them. Withdraw a record to remove its approval.
      </p>
      <label>
        Search releases
        <input value={query} onChange={(e) => filter(e.target.value)} />
      </label>
      {error ? (
        <p role="alert">Release history unavailable.</p>
      ) : !list ? (
        <p>Loading releases…</p>
      ) : !list.length ? (
        <p>No active releases.</p>
      ) : (
        list
          .filter((r) =>
            [r.country, r.period, r.kind, r.title]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((r) => (
            <article key={r.id}>
              <b>{r.title}</b>
              <small>
                {r.country} · {r.kind} {r.period} ·{" "}
                {new Date(r.updated).toLocaleString()} · {r.id.slice(0, 8)}
              </small>
              <Release
                id={r.id}
                kind={r.kind}
                publication={r}
                eligible={false}
                details={{}}
                save={run}
              />
            </article>
          ))
      )}
    </details>
  );
}
export type Publication = {
  state: string;
  version: number;
  independent?: boolean;
};
export function Release({
  publication: p,
  kind,
  id,
  details,
  save,
  eligible,
}: {
  publication: Publication;
  kind: "Headline" | "Indicator";
  id: string;
  details: Record<string, unknown>;
  save: (v: Record<string, unknown>) => void;
  eligible: boolean;
}) {
  const withdraw = ["Public", "Queued", "Stale"].includes(p.state);
  if (!eligible && !withdraw) return null;
  return (
    <details>
      <summary>Public portal · {p.state}</summary>
      {!withdraw && p.independent === false ? (
        <p>Another reviewer must approve this verified indicator.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({
              op: "director",
              action: "newsRelease",
              kind,
              id,
              version: p.version,
              withdraw,
              consent: true,
              ...details,
            });
          }}
        >
          <label>
            <input type="checkbox" required />{" "}
            {withdraw
              ? "I confirm withdrawal from the public portal."
              : kind === "Headline"
                ? "I checked the publisher, link and rights to release this headline publicly."
                : "I verified public disclosure rights for the measurement, period, target, baseline, reference and any named institution. I approve automatic publication and inclusion in rankings."}
          </label>
          <button className="plain">
            {withdraw
              ? "Withdraw from portal"
              : kind === "Headline"
                ? "Publish headline"
                : "Approve research bulletin"}
          </button>
        </form>
      )}
    </details>
  );
}
