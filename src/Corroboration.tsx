import { useState, useEffect, type FormEvent } from "react";
import { Indicators, type Indicator } from "./Development";
import { api, type Run } from "../packages/shared/src/Portal";
type RecordInfo = { version: number; note: string; recorded: string };
type Rating = RecordInfo & {
  kind: string;
  owner: string;
  origin: string;
  period: string;
  checks: string[];
  documented: string[];
  document: string | null;
  score: number;
};
type Source = {
  id: string;
  revision: number;
  title: string;
  feed: string;
  digest: string;
  url: string;
  publisherUrl: string;
  summary: string;
  periodEvidence?: {
    status: string;
    value: string | null;
    guidance: string;
    quotes: string[];
  };
  published: string;
  group: number;
  signals: string[];
  rating: Rating | null;
  stage: string;
  stageQuote: string;
  facts: Record<string, string[]>;
};
type Decision = RecordInfo & {
  status: string;
  reference: string | null;
  choice: number | null;
};
type Claim = {
  id: string;
  field: string;
  period: string;
  conflicting: boolean;
  decision: Decision | null;
  canResolve: boolean;
  variants: { values: string[]; ids: string[] }[];
  selected: number | null;
  groups: number[];
  score: number | null;
  components: Record<string, number>;
  withheld: string | null;
  followUp?: string;
  band: string;
};
type Policy = RecordInfo & {
  weights: Record<string, number>;
  thresholds: number[];
  minimum: number;
};
type Data = {
  indicators: Indicator[];
  title: string;
  reports: Source[];
  policy: Policy;
  claims: Claim[];
};
const checks = {
  identity: "Publisher and owner confirmed",
  editorial: "Editorial standards checked",
  corrections: "Corrections policy checked",
  trackRecord: "Reporting history checked",
  place: "Geographic scope checked",
  time: "Reporting period checked",
  disclosure: "Attribution and interests disclosed",
};
const labels: Record<string, string> = {
  credibility: "Source credibility",
  independence: "Independent support",
  documentation: "Primary documentation",
  agreement: "Agreement",
  context: "Place and period",
  transparency: "Transparency",
  stage: "Delivery stage",
  output: "Output",
  investment: "Investment",
  beneficiaries: "Beneficiaries",
  implementer: "Implementer",
  location: "Location",
  funder: "Funder",
};
const fields = [
  "stage",
  "output",
  "investment",
  "beneficiaries",
  "implementer",
  "location",
  "funder",
];
type Save = (v: Record<string, unknown>) => void;
function note() {
  return (
    <label>
      Review note
      <textarea name="note" required minLength={12} maxLength={400} />
    </label>
  );
}
function form(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return new FormData(e.currentTarget);
}
function Rules({
  policy: p,
  admin,
  save,
}: {
  policy: Policy;
  admin: boolean;
  save: Save;
}) {
  const bands = ["Limited", "Moderate", "High", "Very high"];
  return (
    <details>
      <summary>
        Confidence rules · {p.version ? "version " + p.version : "defaults"}
      </summary>
      <p>
        Each component contributes its weight × rating / 100. Weights must total
        100. Thresholds must increase.
      </p>
      <form
        onSubmit={(e) => {
          const f = form(e);
          save({
            action: "newsPolicy",
            version: p.version,
            note: f.get("note"),
            weights: Object.fromEntries(
              Object.keys(p.weights).map((k) => [k, Number(f.get(k))]),
            ),
            thresholds: bands.map((k) => Number(f.get(k))),
            minimum: Number(f.get("minimum")),
          });
        }}
      >
        <div className="filters">
          {Object.entries(p.weights).map(([k, v]) => (
            <label key={k}>
              {labels[k]} (%)
              <input
                type="number"
                required
                min={1}
                max={95}
                name={k}
                defaultValue={v}
                readOnly={!admin}
              />
            </label>
          ))}
        </div>
        <div className="filters">
          {bands.map((k, i) => (
            <label key={k}>
              {k} from
              <input
                type="number"
                required
                min={1}
                max={100}
                name={k}
                defaultValue={p.thresholds[i]}
                readOnly={!admin}
              />
            </label>
          ))}
        </div>
        <label>
          Minimum independent groups
          <input
            type="number"
            required
            min={2}
            max={10}
            name="minimum"
            defaultValue={p.minimum}
            readOnly={!admin}
          />
        </label>
        {p.note && <p>Last change · {p.note}</p>}
        {admin && (
          <>
            {note()}
            <button className="solid">Save rules for all projects</button>
          </>
        )}
      </form>
    </details>
  );
}
function Appraisal({
  r,
  index,
  review,
  save,
}: {
  r: Source;
  index: number;
  review: boolean;
  save: Save;
}) {
  const a = r.rating;
  return (
    <details className="sourceReview">
      <summary>
        Report {index + 1} · {r.feed} · Group {r.group} ·{" "}
        {a ? "Credibility " + a.score + "/100" : "Unassessed"}
      </summary>
      <a target="_blank" rel="noreferrer nofollow" href={r.url} dir="auto">
        {r.title}
      </a>
      {r.periodEvidence && (
        <p>
          Reporting period · {r.periodEvidence.status} {r.periodEvidence.value}{" "}
          · {r.periodEvidence.quotes.join(" / ")} · {r.periodEvidence.guidance}{" "}
          For unresolved periods, document a primary source and include the
          period in your review note.
        </p>
      )}
      {r.summary !== "-" && <p dir="auto">{r.summary}</p>}
      <small>
        Publisher · {r.publisherUrl} · Published {r.published}
      </small>
      <p>
        {r.signals.length
          ? "Shared signals · " + r.signals.join(", ")
          : "No shared signals detected. Check original reporting."}
      </p>
      {a && (
        <p>
          {a.kind} · {a.owner} · {a.period} · {a.note}
        </p>
      )}
      {review && (
        <form
          onSubmit={(e) => {
            const f = form(e);
            save({
              action: "newsRate",
              id: r.id,
              revision: r.revision,
              digest: r.digest,
              version: a?.version || 0,
              ...Object.fromEntries(f),
              checks: f.getAll("checks"),
              documented: f.getAll("documented"),
            });
          }}
        >
          <div className="filters">
            <label>
              Origin type
              <select name="kind" defaultValue={a?.kind || "Unknown"}>
                {["Unknown", "Original", "Primary", "Syndicated"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Editorial owner
              <input
                required
                name="owner"
                maxLength={120}
                defaultValue={a?.owner}
              />
            </label>
            <label>
              Underlying source URL
              <input
                required
                type="url"
                name="origin"
                placeholder="https://"
                defaultValue={a?.origin}
              />
            </label>
            <label>
              Reporting period
              <input
                required
                name="period"
                placeholder="2026, 2026-Q1 or 2026-01"
                maxLength={7}
                defaultValue={a?.period ?? r.periodEvidence?.value ?? ""}
              />
            </label>
          </div>
          <p>
            Use a consistent period and owner for comparable reports. Credit
            original reporting only after checking the underlying source.
          </p>
          <fieldset>
            <legend>Checks performed</legend>
            {Object.entries(checks).map(([k, v]) => (
              <label key={k}>
                <input
                  type="checkbox"
                  name="checks"
                  value={k}
                  defaultChecked={a?.checks.includes(k)}
                />
                {v}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Claims supported by a primary document</legend>
            {fields
              .filter((k) =>
                k === "stage" ? r.stage !== "Unknown" : r.facts[k]?.length,
              )
              .map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    name="documented"
                    value={k}
                    defaultChecked={a?.documented.includes(k)}
                  />
                  {labels[k]} ·{" "}
                  {k === "stage" ? r.stage : r.facts[k].join(" · ")}
                </label>
              ))}
            <label>
              Primary document URL
              <input
                type="url"
                name="document"
                defaultValue={a?.document || ""}
              />
            </label>
          </fieldset>
          {note()}
          <button className="solid">Save source assessment</button>
        </form>
      )}
      {!review && a && (
        <p>
          Origin · {a.origin} {a.document && " · Document " + a.document}
        </p>
      )}
    </details>
  );
}
function Investigation({
  c,
  reports,
  save,
  review,
}: {
  c: Claim;
  reports: Source[];
  save: Save;
  review: boolean;
}) {
  const [status, set] = useState("Investigating");
  return (
    <article>
      <small>
        {c.period} · {c.groups.length} independent groups supporting the
        selected account
      </small>
      <h4>
        {labels[c.field]} ·{" "}
        {c.score === null ? "Withheld" : c.score + "/100 · " + c.band}
      </h4>
      {c.withheld && <p className="reviewFlag">{c.withheld}</p>}
      {c.followUp && (
        <p>
          <strong>Next review step</strong> · {c.followUp}
        </p>
      )}
      {c.variants.map((v, i) => (
        <div key={i} className="goalMatch">
          <strong dir="auto">{v.values.join(" · ")}</strong>
          <small>
            {c.selected === i && "Selected · "}Reports{" "}
            {v.ids
              .map((id) => reports.findIndex((r) => r.id === id) + 1)
              .join(", ")}
          </small>
        </div>
      ))}
      {c.score !== null && (
        <details>
          <summary>Score breakdown</summary>
          {Object.entries(c.components).map(([k, v]) => (
            <p key={k}>
              {labels[k]} · {v}/100
            </p>
          ))}
        </details>
      )}
      {c.conflicting && (
        <details open={!c.decision || c.decision.status !== "Resolved"}>
          <summary>
            Conflicting accounts · {c.decision?.status || "Open"}
          </summary>
          <p>
            Check the reporting period, units, geography and delivery stage
            against original records. Do not add competing figures.
          </p>
          {c.decision && (
            <p>
              {c.decision.note}{" "}
              {c.decision.reference && (
                <a href={c.decision.reference} target="_blank" rel="noreferrer">
                  Decision source
                </a>
              )}
            </p>
          )}
          {review && (
            <form
              onSubmit={(e) => {
                const f = form(e);
                save({
                  action: "newsInvestigate",
                  id: c.id,
                  version: c.decision?.version || 0,
                  status,
                  note: f.get("note"),
                  choice: Number(f.get("choice")),
                  reference: f.get("reference"),
                });
              }}
            >
              <label>
                Investigation status
                <select value={status} onChange={(e) => set(e.target.value)}>
                  <option>Investigating</option>
                  <option>Disputed</option>
                  {c.canResolve && <option>Resolved</option>}
                </select>
              </label>
              {!c.canResolve && (
                <small>
                  Resolution requires a reporting period and a reviewer who did
                  not assess these reports.
                </small>
              )}
              {status === "Resolved" && (
                <>
                  <label>
                    Supported account
                    <select required name="choice" defaultValue="">
                      <option disabled value="">
                        Choose the documented account
                      </option>
                      {c.variants.map((v, i) => (
                        <option value={i} key={i}>
                          {v.values.join(" · ")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Resolution evidence URL
                    <input required name="reference" type="url" />
                  </label>
                </>
              )}
              {note()}
              <button className="solid">Record investigation</button>
            </form>
          )}
        </details>
      )}
    </article>
  );
}
export function Corroboration({
  caseId,
  admin,
  review,
  run,
  close,
}: {
  caseId: string;
  admin: boolean;
  review: boolean;
  run: Run;
  close: () => void;
}) {
  const [data, set] = useState<Data>(),
    [error, fail] = useState(""),
    [rev, bump] = useState(0),
    [only, filter] = useState(false);
  useEffect(() => {
    let active = true;
    set(undefined);
    fail("");
    api("news?view=confidence&case=" + caseId)
      .then((v) => {
        if (active) set(v);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [caseId, rev]);
  const save: Save = async (v) => {
    if (await run({ ...v, op: "director", caseId })) bump((n) => n + 1);
  };
  const claims = data?.claims.filter((c) => !only || c.conflicting) || [];
  return (
    <section className="portalCard library news projects evidenceDesk">
      <div className="buttons">
        <button className="plain" onClick={close}>
          Back to histories
        </button>
        <button className="plain" onClick={() => bump((n) => n + 1)}>
          Refresh evidence
        </button>
      </div>
      <h2>Evidence review</h2>
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p>Loading reports…</p>
      ) : (
        <>
          <h3 dir="auto">{data.title}</h3>
          <p>
            Exact counts with equivalent translated units can agree. Review the
            original quotes and independent source groups. These scores do not
            verify a project or change its impact assessment.
          </p>
          <div className="queueCounts">
            {[
              [data.reports.length, "Reports"],
              [new Set(data.reports.map((r) => r.group)).size, "Source groups"],
              [
                data.claims.filter(
                  (c) => c.conflicting && c.decision?.status !== "Resolved",
                ).length,
                "Open conflicts",
              ],
            ].map(([v, k]) => (
              <div key={k}>
                <strong>{v}</strong>
                {k}
              </div>
            ))}
          </div>
          <Rules policy={data.policy} admin={admin} save={save} />
          <h3>Source credibility</h3>
          <p>
            Shared reporting, origins and ownership count once. Unassessed or
            syndicated reports cannot independently support a claim.
          </p>
          {data.reports.map((r, i) => (
            <Appraisal key={r.id} index={i} r={r} save={save} review={review} />
          ))}
          <Indicators items={data.indicators} review={review} save={save} />
          <h3>Claim comparisons</h3>
          <label>
            <input
              type="checkbox"
              checked={only}
              onChange={(e) => filter(e.target.checked)}
            />{" "}
            Conflicting accounts only
          </label>
          {!claims.length && <p>No matching claims.</p>}
          {claims.map((c) => (
            <Investigation
              key={c.id}
              c={c}
              reports={data.reports}
              save={save}
              review={review}
            />
          ))}
        </>
      )}
    </section>
  );
}
