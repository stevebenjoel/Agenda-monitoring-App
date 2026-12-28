type Archive = {
  audit?: {
    checked: string;
    reasons: Record<string, number>;
    evidence: Record<string, number>;
    sources: { host: string; count: number; open: number }[];
  };
  checks: { id: string; reason: string; host?: string }[];
  review: string | null;
  checked?: string;
  total: number;
  cycles: number;
  screened: number;
  outcomes: Record<string, number>;
  next: string | null;
  directory: {
    permissions: { host: string; state: string }[];
    agency: string;
    root: string;
    direct: number;
    indirect: number;
  }[];
  leads: {
    brief: { status: string; families: number; summary: string | null };
    url: string;
    host: string;
    country: string;
    topics: string[];
    goals: number[];
    claim: {
      stage: string;
      amounts: string[];
      dates: string[];
      metric?: string;
      value?: string;
      year?: number;
      unit?: string;
    };
    comparisons: {
      agency: string;
      result: string;
      observed: number;
      url: string;
    }[];
  }[];
};
export type { Archive };
function rate(part: number, total: number) {
  return total ? ((100 * part) / total).toFixed(2) + "%" : "Unavailable";
}
export function MetadataReview({
  data: a,
  move,
  after,
}: {
  data: Archive;
  move: (s: string) => void;
  after: string;
}) {
  const indexed = Object.values(a.outcomes).reduce((n, x) => n + x, 0);
  return (
    <section>
      <h3>Research productivity</h3>
      <p>
        {a.checked
          ? "Last worker check · " +
            a.checked +
            " · " +
            a.cycles +
            " complete passes"
          : "Awaiting the first archive scan"}
      </p>
      <div className="pilotNumbers">
        <div>
          Archive coverage
          <strong>
            {indexed} / {a.total}
          </strong>
        </div>
        <div>
          Screened locally<strong>{a.screened}</strong>
        </div>
        <div>
          Potential leads<strong>{a.outcomes.Candidate}</strong>
        </div>
        <div>
          AI spend for screening<strong>$0</strong>
        </div>
      </div>
      <p>
        {a.outcomes.Held} held · {a.outcomes.Excluded} excluded ·{" "}
        {a.outcomes["No signal"]} without a signal. One model call per local
        screen would mean {a.screened} calls. Actual savings are unknown.
      </p>
      <p>
        Indexed to screened · {rate(a.screened, indexed)} · Screened to leads ·{" "}
        {rate(a.outcomes.Candidate, a.screened)}
      </p>
      <details open={a.review ? true : undefined}>
        <summary>Screening review</summary>
        {a.audit ? (
          <>
            <p>
              Last full diagnostic pass · {a.audit.checked}. Current records may
              differ.
            </p>
            <ul>
              {Object.entries(a.audit.reasons).map(([label, n]) => (
                <li key={label}>
                  {label} · {n}
                </li>
              ))}
            </ul>
            <h4>Lead outcomes</h4>
            <ul>
              {Object.entries(a.audit.evidence).map(([label, n]) => (
                <li key={label}>
                  {label} · {n}
                </li>
              ))}
            </ul>
            <h4>Source opportunities</h4>
            {a.audit.sources.length ? (
              a.audit.sources.map((x) => (
                <p key={x.host}>
                  {x.host} · {x.count} references · {x.open} open licence hints
                </p>
              ))
            ) : (
              <p>No new sources identified.</p>
            )}
            <p>
              Up to six direct hosts. Check terms and exceptions in Publisher
              permissions. Hints grant no rights.
            </p>
          </>
        ) : (
          <p>Awaiting a full diagnostic pass.</p>
        )}
        {["Excluded", "Held"].map((k) => (
          <button key={k} className="plain" onClick={() => move(k)}>
            Review {k}
          </button>
        ))}
        {a.review && (
          <>
            <h4>{a.review} · current checks</h4>
            <p>
              Read only. Review reservations in AI costs. No release or retry.
            </p>
            {!a.checks.length && <p>No entries on this page.</p>}
            <ul>
              {a.checks.map((x) => (
                <li key={x.id}>
                  {x.id} · {x.host} {x.reason}
                </li>
              ))}
            </ul>
            {a.next && (
              <button className="plain" onClick={() => move(a.next!)}>
                Older records
              </button>
            )}
            <button className="plain" onClick={() => move("")}>
              Return to leads
            </button>
          </>
        )}
      </details>
      {!a.review && (
        <details open={after ? true : undefined}>
          <summary>Archive leads · {a.leads.length} on this page</summary>
          <p>
            {a.leads.filter((s) => s.comparisons.length).length} leads with
            comparisons ·{" "}
            {
              a.leads.filter((s) =>
                s.comparisons.some((v) => v.result === "Conflict"),
              ).length
            }{" "}
            with conflicts. Rechecked on reload. Dates, figures and stages are
            tentative. Comparisons use current World Bank or UN series and
            reviewed official observations. Check independence and meaning
            before use. No automatic scoring.
          </p>
          {!a.leads.length && (
            <p>No currently permitted candidates on this page.</p>
          )}
          {a.leads.map(
            ({ url, country, topics, goals, claim: c, comparisons, brief }) => (
              <div key={url} className="publisherReview">
                <h4>Evidence brief · {brief.status}</h4>
                {brief.summary && (
                  <p>
                    {brief.summary} · {brief.families} source families · Private
                    review only
                  </p>
                )}
                <a href={url} target="_blank" rel="noreferrer">
                  {url}
                </a>
                <p>
                  {[
                    country,
                    ...topics,
                    ...goals.map((g) => "Goal " + g),
                    ...c.dates,
                    ...c.amounts,
                    c.stage !== "-" ? c.stage : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {c.metric && (
                  <p>
                    {c.metric} · {c.year} · {c.value} {c.unit}
                  </p>
                )}
                {!comparisons.length ? (
                  <p>No independent comparison available</p>
                ) : (
                  comparisons.map((v) => (
                    <p key={v.url + "/" + v.observed}>
                      <a href={v.url} target="_blank" rel="noreferrer">
                        {v.agency}
                      </a>{" "}
                      · {v.observed} {c.unit} · {v.result}
                    </p>
                  ))
                )}
              </div>
            ),
          )}
          {after && (
            <button className="plain" onClick={() => move("")}>
              First leads
            </button>
          )}
          {a.next && (
            <button className="plain" onClick={() => move(a.next!)}>
              Older leads
            </button>
          )}
        </details>
      )}
      <details>
        <summary>Institutional directory</summary>
        <p>
          Feed references can repeat. Institutional domain matches do not grant
          access.
        </p>
        {a.directory.map((s) => (
          <p key={s.agency}>
            <strong>{s.agency}</strong> {s.root} · {s.direct} direct ·{" "}
            {s.indirect} indirect ·{" "}
            {s.permissions
              .map((p) => p.host + " (" + p.state + ")")
              .join(", ") || "No decision"}
          </p>
        ))}
      </details>
    </section>
  );
}
