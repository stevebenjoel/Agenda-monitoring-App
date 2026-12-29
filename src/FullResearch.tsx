import { useState, useEffect } from "react";
import { api, type Me, type Run } from "../packages/shared/src/Portal";
import { Compare, type Comparison, type Suggestion } from "./Primary";
import { Pilot, type PilotInfo } from "./Pilot";
type Item = {
  credit?: { author: string; title: string; notice: string; license: string };
  comparisons: Comparison[];
  suggestions: Suggestion[];
  id: string;
  title: string;
  country: string;
  caseId?: string;
  url: string;
  sourceHash: string;
  state: string;
  reason: string;
  attempts: number;
  acquired: string;
  lead?: string;
  body: null | {
    headline: string;
    english: string;
    translation: string;
    language: string;
    target: string;
    category: string;
    stage: string;
    citations: { quote: string; paragraph: number }[];
    limitations: string;
    coverage?: string;
    periodEvidence: {
      status: string;
      value: string | null;
      guidance: string;
      quotes: string[];
    };
    facts: Record<string, string[]>;
    goals: { id: number; title: string }[];
  };
};
type Page = {
  pilot: PilotInfo;
  counts: Record<string, number>;
  approved: boolean;
  next?: string;
  items: Item[];
};
export default function FullResearch({ run, me }: { run: Run; me: Me }) {
  const [metadataAfter, pageArchive] = useState("");
  const [sourceAfter, browse] = useState("");
  const [chargeAfter, move] = useState("");
  const [batch, choose] = useState("Pilot"),
    [filter, select] = useState(""),
    [after, more] = useState(""),
    [serial, refresh] = useState(0);
  const [page, set] = useState<Page | null>(),
    can = (p: string) => me.permissions.includes(p);
  useEffect(() => {
    let alive = true;
    set(undefined);
    api(
      "news?" +
        new URLSearchParams({
          view: "full",
          batch,
          filter,
          after,
          chargeAfter,
          metadataAfter,
          sourceAfter,
        }),
    )
      .then((d) => {
        if (alive) set(d);
      })
      .catch(() => {
        if (alive) set(null);
      });
    return () => {
      alive = false;
    };
  }, [batch, filter, after, serial, chargeAfter, sourceAfter, metadataAfter]);
  async function save(action: string, fields: object) {
    if (await run({ op: "director", action, ...fields, consent: true })) {
      if (action === "reconcile") move("");
      refresh((n) => n + 1);
    }
  }
  return (
    <section className="portalCard originalDesk">
      <h2>Original research</h2>
      <p>
        Private working records. Confirm dates, geographic scope and source
        independence in Project histories. An article draft cannot appear in the
        public directory until independent review and release.
      </p>
      {page?.pilot && (
        <Pilot
          metadataAfter={metadataAfter}
          pageArchive={pageArchive}
          data={page.pilot}
          browse={browse}
          sourceAfter={sourceAfter}
          admin={can("manage")}
          save={save}
          after={chargeAfter}
          move={move}
        />
      )}
      <div className="buttons">
        <label>
          Batch
          <select
            value={batch}
            onChange={(e) => {
              choose(e.target.value);
              more("");
            }}
          >
            <option>Pilot</option>
            <option>Backlog</option>
          </select>
        </label>
        <label>
          Outcome
          <select
            value={filter}
            onChange={(e) => {
              select(e.target.value);
              more("");
            }}
          >
            <option value="">All outcomes</option>
            {Object.entries(page?.counts || {}).map(([k, n]) => (
              <option value={k} key={k}>
                {k} · {n}
              </option>
            ))}
          </select>
        </label>
        <button
          className="plain"
          onClick={() => {
            more("");
            refresh((n) => n + 1);
          }}
        >
          Reload batch
        </button>
      </div>
      {!page ? (
        <p role="status">
          {page === null
            ? "Research unavailable. Check migration and access."
            : "Loading research…"}
        </p>
      ) : (
        <>
          <p>
            {Object.values(page.counts).reduce((a, b) => a + b, 0)} selected ·{" "}
            {page.counts.Draft} validated drafts · {page.counts.Partial} partial
            · {page.counts.Unavailable} unavailable · {page.counts.Rejected}{" "}
            rejected · {page.counts.Held + page.counts.Interrupted} require
            reconciliation
          </p>
          {batch === "Pilot" && can("manage") && !page.approved && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save("newsAcceptPilot", {});
              }}
            >
              <label>
                <input type="checkbox" required /> I reviewed the 100 pilot
                outcomes, limitations and charges and authorize backlog
                processing within the configured limits.
              </label>
              <button className="plain">Accept pilot</button>
            </form>
          )}
          {page.approved && (
            <p>
              Pilot accepted. Backlog processing also requires worker backlog
              mode.
            </p>
          )}
          {page.items.map((j) => (
            <details key={j.id}>
              <summary>
                {j.country} · {j.state} · {j.body?.headline || j.title}
              </summary>
              <p>
                {j.reason} · Attempts {j.attempts} · Job {j.id}
              </p>
              <a href={j.url} target="_blank" rel="noreferrer nofollow">
                Original source ↗
              </a>
              {j.credit && (
                <p>
                  Source credit · {j.credit.title} — {j.credit.author} ·{" "}
                  {j.credit.notice !== "-" && j.credit.notice}{" "}
                  <a href={j.credit.license} rel="noreferrer" target="_blank">
                    CC BY 3.0
                  </a>
                  . Research summaries and translations are adaptations. Verify
                  attribution and retain original notices before sharing.
                </p>
              )}
              {j.acquired !== "-" && (
                <p>
                  Acquired {j.acquired} · SHA-256 {j.sourceHash}
                </p>
              )}
              {j.body && (
                <>
                  <h3>{j.body.headline}</h3>
                  <p>{j.body.english}</p>
                  {j.body.target !== "en" && (
                    <p dir="auto">{j.body.translation}</p>
                  )}
                  <p>
                    {j.body.language} · {j.body.category} · {j.body.stage} ·{" "}
                    {j.body.goals
                      .map((g) => "Goal " + g.id + " · " + g.title)
                      .join(", ")}
                  </p>
                  {Object.entries(j.body.facts).map(([field, v]) => (
                    <p key={field}>
                      {field} · {v.join(" / ")}
                    </p>
                  ))}
                  <p>
                    Period · {j.body.periodEvidence.status}{" "}
                    {j.body.periodEvidence.value} ·{" "}
                    {j.body.periodEvidence.guidance}
                  </p>
                  {j.body.coverage && (
                    <p>
                      {j.body.coverage} · Partial evidence. Review the complete
                      original. Excluded from automatic project indexing.
                    </p>
                  )}
                  <p>Limitations · {j.body.limitations}</p>
                  {j.body.citations.map((c, n) => (
                    <p key={n} dir="auto">
                      ¶ {c.paragraph} · {c.quote}
                    </p>
                  ))}
                  {j.state === "Draft" && (
                    <Compare
                      save={save}
                      sources={page.pilot.primary}
                      checks={j.comparisons}
                      suggestions={j.suggestions}
                      job={j.id}
                      country={j.country}
                      year={j.body.periodEvidence.value}
                      research={can("research")}
                    />
                  )}
                  {j.caseId && <p>Project histories · {j.caseId}</p>}
                  {j.lead ? (
                    <p>Evidence · {j.lead}</p>
                  ) : (
                    j.caseId &&
                    can("research") && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void save("newsPromote", {
                            id: j.id,
                            ...Object.fromEntries(
                              new FormData(e.currentTarget),
                            ),
                          });
                        }}
                      >
                        <label>
                          Institution registry ID
                          <input
                            required
                            name="registry"
                            pattern="[A-Za-z0-9_\\-]{1,48}"
                          />
                        </label>
                        <label>
                          Institution type
                          <input name="category" required maxLength={60} />
                        </label>
                        <label>
                          Project registry ID
                          <input required name="projectId" maxLength={48} />
                        </label>
                        <label>
                          Indicator code
                          <input required name="metric" maxLength={32} />
                        </label>
                        <label>
                          <input required type="checkbox" /> I checked the
                          registry identities, geography, publisher rights and
                          independent evidence.
                        </label>
                        <button className="plain">Propose verified lead</button>
                      </form>
                    )
                  )}
                </>
              )}
              {can("review") && ["Unavailable", "Held"].includes(j.state) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void save("newsOriginalURL", {
                      id: j.id,
                      url: new FormData(e.currentTarget).get("url"),
                    });
                  }}
                >
                  <label>
                    Original publisher URL
                    <input type="url" name="url" required />
                  </label>
                  <label>
                    <input type="checkbox" required /> I confirmed the matching
                    article and processing rights.
                  </label>
                  <button className="plain">Queue checked URL</button>
                </form>
              )}
            </details>
          ))}
          {page.next && (
            <button className="plain" onClick={() => more(page.next!)}>
              More research
            </button>
          )}
        </>
      )}
    </section>
  );
}
