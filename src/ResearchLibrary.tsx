import { useState } from "react";
import { Form, type Me, type Run } from "../packages/shared/src/Portal";
import type { Monitor, Job } from "../apps/admin/src/Director";
export type RecordItem = {
  reviewer?: string;
  publishedPublicly?: boolean;
  id: string;
  country: string;
  metric: string;
  year: number;
  institution: string;
  registry: string;
  category: string;
  project: string;
  projectId: string;
  role: string;
  stage: string;
  published: string;
  publisher: string;
  lineage: string;
  url: string;
  digest: string;
  locator: string;
  state: string;
  note?: string;
  actor?: string;
  found: string;
};
type Props = { data: Monitor; me: Me; run: Run; mode: string };
function Source({ item: r, me, run }: { item: RecordItem; me: Me; run: Run }) {
  const pending = r.state === "Pending";
  return (
    <details className="mission">
      <summary>
        {r.publisher} · {r.published}
        <small>
          {r.institution} · {r.role} · {r.stage}
        </small>
      </summary>
      <p>
        {r.project} · {r.projectId}
      </p>
      <p>
        {r.country} · {r.registry} · {r.category} · {r.year} · {r.metric}
      </p>
      <p>
        <a target="_blank" rel="noreferrer" href={r.url}>
          Open source document ↗
        </a>{" "}
        · {r.locator}
      </p>
      <small>
        Origin {r.lineage} · SHA-256 {r.digest}
      </small>
      {r.note && r.note !== "-" && (
        <p>
          {r.state} · {r.note}
        </p>
      )}
      {r.state === "Verified" &&
        me.permissions.includes("review") &&
        (r.publishedPublicly ? (
          <button
            className="plain"
            onClick={() =>
              run({ op: "director", action: "withdrawSource", id: r.id })
            }
          >
            Withdraw from public directory
          </button>
        ) : [r.actor, r.reviewer].includes(me.id) ? (
          <p>A separate editor must authorize public release.</p>
        ) : (
          <Form
            run={run}
            op="director"
            extra={{ action: "publishSource", id: r.id }}
            label="Publish evidence to directory"
          >
            <label>
              <input required type="checkbox" name="consent" />I checked
              publication rights, privacy, attribution and the linked document.
            </label>
          </Form>
        ))}
      {me.permissions.includes("review") &&
        (pending || r.state === "Verified") &&
        (me.id === r.actor ? (
          <p>A different reviewer must decide this record.</p>
        ) : (
          <Form
            op="director"
            run={run}
            extra={{ action: "evidence", id: r.id }}
            label="Record decision"
          >
            <label>
              Evidence decision
              <select required name="decision" defaultValue="">
                <option value="" disabled>
                  Choose a decision
                </option>
                {pending ? (
                  <>
                    <option value="Verified">Verify for internal use</option>
                    <option value="Rejected">Reject</option>
                  </>
                ) : (
                  <option value="Revoked">Revoke</option>
                )}
              </select>
            </label>
            <label>
              Verification note
              <textarea
                required
                minLength={8}
                maxLength={400}
                name="note"
                placeholder="Record identity checks, provenance and limitations"
              />
            </label>
          </Form>
        ))}
    </details>
  );
}
function Draft({ j, me, run }: { j: Job; me: Me; run: Run }) {
  const b = j.report;
  return (
    <details className="mission">
      <summary>
        {b?.title ?? j.objective}
        <small>
          {j.options.country || j.region} · {j.period} ·{" "}
          {j.stale ? "Recheck required" : b?.mode + " · " + j.state}
        </small>
      </summary>
      {j.stale && (
        <p role="alert">
          Evidence changed or report integrity check failed. This edition is
          withheld.
        </p>
      )}
      {b && (
        <>
          <small>
            {j.objective} · {new Date(b.created).toLocaleString()}
          </small>
          <h3>{b.verdict}</h3>
          <p>{b.overview}</p>
          {b.findings.map((f) => (
            <p key={f}>{f}</p>
          ))}
          <h3>Institutional evidence</h3>
          {!b.projects.length && (
            <p>No reviewed project evidence matched this scope.</p>
          )}
          {b.projects.map((g) => (
            <div key={g.claims[0].ref}>
              <b>{g.status}</b>
              {g.claims.map((c) => (
                <p key={c.ref}>
                  {c.name} · {c.role} · {c.title} · {c.stage} [E
                  {1 + b.citations.findIndex((a) => a.id === c.ref)}]
                </p>
              ))}
            </div>
          ))}
          {b.limited && (
            <p>Showing up to six projects and three records per project.</p>
          )}
          <h3>Research priorities</h3>
          <p>{b.question}</p>
          <small>{b.limitation}</small>
          <h3>Sources</h3>
          {j.cp.refs?.map((r) => (
            <p key={r.id}>
              [{r.id}]{" "}
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.provider} · {r.code} · {r.period} ↗
              </a>
              <small>SHA-256 {r.hash}</small>
            </p>
          ))}
          {b.citations.map((r, i) => (
            <p key={r.id}>
              [E{i + 1}]{" "}
              <a target="_blank" rel="noreferrer" href={r.url}>
                {r.publisher} · {r.published} ↗
              </a>{" "}
              · {r.locator}
              <small>SHA-256 {r.digest}</small>
            </p>
          ))}
          <small>Internal report · SHA-256 {b.digest}</small>
          {j.cp.review && <p>Internal review · {j.cp.review.note}</p>}
        </>
      )}
      {me.permissions.includes("research") && (
        <button
          className="plain"
          onClick={() =>
            run(
              {
                op: "create",
                objective: j.objective,
                year: j.period,
                country: j.options.country,
                metric: j.options.metric,
                region: j.region,
              },
              "create",
            )
          }
        >
          Run again with current evidence
        </button>
      )}
    </details>
  );
}
export function Library({ data, me, run, mode }: Props) {
  const [q, set] = useState("");
  const matches = (s: string) =>
    s.toLowerCase().includes(q.trim().toLowerCase());
  const groups = data.institutions.filter((g) =>
    g.items.some((i) =>
      matches(
        [i.institution, i.registry, i.country, i.project, i.publisher].join(
          " ",
        ),
      ),
    ),
  );
  const drafts = data.jobs.filter(
    (j) =>
      (j.report || j.stale) &&
      matches(
        [j.objective, j.options.country, j.region, j.report?.title].join(" "),
      ),
  );
  return (
    <section className="portalCard library">
      {mode === "Evidence" ? (
        <>
          <h2>Evidence review</h2>
          <p>
            Check the original document, registry number, reporting period and
            publisher independence. Matching hashes confirm file integrity only.
          </p>
          <small>
            Up to 50 pending records · Revoke accepted evidence under
            Institutions.
          </small>
          {!data.candidates.length && (
            <p>No documents awaiting verification.</p>
          )}
          {data.candidates.map((item) => (
            <Source key={item.id} {...{ item, me, run }} />
          ))}
          <h3>Recent rejections and revocations</h3>
          {data.historyOfEvidence.map((item) => (
            <Source key={item.id} {...{ item, me, run }} />
          ))}
        </>
      ) : (
        <>
          <h2>
            {mode === "Reports"
              ? "Research reports"
              : "Institutional intelligence"}
          </h2>
          <p>
            {mode === "Reports"
              ? "Internal editions from the latest 50 missions. Review in Missions. Running again uses current records with live checks and paid AI off."
              : "Recent verified projects and, for reviewers, older public releases. Multiple publishers may rely on the same underlying information."}
          </p>
          <label>
            Filter {mode.toLowerCase()}
            <input
              type="search"
              value={q}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {mode === "Reports" ? (
            drafts.length ? (
              drafts.map((j) => <Draft key={j.id} {...{ j, me, run }} />)
            ) : (
              <p>No matching reports.</p>
            )
          ) : groups.length ? (
            groups.map(({ items, status }) => (
              <article key={items[0].id}>
                <h3>{items[0].institution}</h3>
                <small>
                  {items[0].country} · {items[0].registry} · {items[0].category}
                </small>
                <p>
                  {items[0].project} · {items[0].year}
                </p>
                <b>{status}</b>
                {items.map((item) => (
                  <Source key={item.id} {...{ item, me, run }} />
                ))}
              </article>
            ))
          ) : (
            <p>No matching verified records.</p>
          )}
        </>
      )}
    </section>
  );
}
