import { Form, type RequestItem, type Run } from "../packages/shared/src/Portal";

export function FeedbackSummary({ queue }: { queue: RequestItem[] }) {
  const citizen = queue.filter(
    (r) => r.capacity === "Citizen" && r.analysis?.theme,
  );
  if (!citizen.length) return null;
  const counts = new Map<string, number>();
  for (const r of citizen) {
    for (const label of [r.analysis!.theme!, r.analysis!.sentiment!])
      counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return (
    <section className="portalCard">
      <h3>Citizen feedback · {citizen.length} analyzed</h3>
      <p>{Array.from(counts, ([label, n]) => label + " " + n).join(" · ")}</p>
      <small>
        Opted-in submissions in this review list. Counts describe submissions,
        not population sentiment. They carry no scoring weight.
      </small>
    </section>
  );
}
export function Assessment({ item: r }: { item: RequestItem }) {
  const a = r.analysis,
    b = r.indicator;
  return (
    <>
      {b && (
        <p>
          {b.period} · {b.field} · {b.actual} {b.unit} · baseline {b.baseline} ·
          target {b.target}
        </p>
      )}
      {a && (
        <p>
          <strong>AI assistance · {a.state}</strong>
          {a.theme && (
            <>
              <br />
              {a.theme} · {a.sentiment} · {a.alignment} with public record ·
              check {a.check?.toLowerCase()}
              <br />
              <small>
                {a.model} · Text comparison only. Independently check original
                sources and files.
              </small>
            </>
          )}
        </p>
      )}
    </>
  );
}
export function Adjudication({
  item: r,
  account,
  run,
}: {
  item: RequestItem;
  account: string;
  run: Run;
}) {
  const d = r.decision,
    p = d?.proposal;
  const pending = d?.stage === "Proposed";
  return (
    <>
      <p>Accepted for follow-up · {r.reason}</p>
      {d && (
        <p>
          <strong>Decision · {d.stage}</strong>
        </p>
      )}
      {p && (
        <>
          <p>
            {p.previous} → {p.reading.actual} {p.reading.unit} · {p.reason}
          </p>
          {[p.primary, p.secondary].map((url) => (
            <p key={url}>
              <a href={url} target="_blank" rel="noreferrer">
                {url} ↗
              </a>
            </p>
          ))}
        </>
      )}
      {(!d || pending) &&
        (account === r.account || account === d?.proposer ? (
          <p>Another reviewer must decide.</p>
        ) : (
          <>
            <Form
              run={run}
              op="adjudicate"
              extra={{ id: r.id }}
              label="Record outcome"
            >
              <label>
                Outcome
                <select name="stage" required defaultValue="">
                  <option disabled value="">
                    Select an outcome
                  </option>
                  <option value="Declined">Decline</option>
                  {pending ? (
                    <option value="Applied">
                      Confirm correction and recalculate
                    </option>
                  ) : (
                    <>
                      <option value="Inconclusive">
                        Insufficient evidence
                      </option>
                      <option value="Confirmed">
                        Confirm finding without changing scores
                      </option>
                    </>
                  )}
                </select>
              </label>
              <label>
                Reason shared with submitter
                <textarea
                  required
                  minLength={12}
                  maxLength={400}
                  name="reason"
                />
              </label>
              <label>
                <input required name="consent" type="checkbox" />I have no
                conflict and have independently checked the evidence and any
                proposed public sources.
              </label>
            </Form>
            {r.indicator && !pending && (
              <details>
                <summary>Propose a numerical correction</summary>
                <p>
                  Keep the original reporting period, unit, baseline and target.
                  A second reviewer must confirm before rankings change.
                </p>
                <Form
                  run={run}
                  op="adjudicate"
                  extra={{ id: r.id, stage: "Proposed" }}
                  label="Request independent review"
                >
                  <label>
                    Revised {r.indicator.field} in {r.indicator.unit}
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      name="quantity"
                    />
                  </label>
                  <label>
                    Public primary source
                    <input required type="url" name="primary" maxLength={512} />
                  </label>
                  <label>
                    Independent public corroboration
                    <input
                      required
                      type="url"
                      name="secondary"
                      maxLength={512}
                    />
                  </label>
                  <label>
                    Review rationale
                    <textarea
                      name="reason"
                      required
                      minLength={12}
                      maxLength={400}
                    />
                  </label>
                  <label>
                    <input required type="checkbox" name="consent" />I have no
                    conflict. Both sources are independent, support this
                    quantity and can be published.
                  </label>
                </Form>
              </details>
            )}
          </>
        ))}
    </>
  );
}
