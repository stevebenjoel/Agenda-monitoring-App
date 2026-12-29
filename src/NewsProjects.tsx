import { useEffect, useState } from "react";
import { api, type Run } from "../packages/shared/src/Portal";
import { Corroboration } from "./Corroboration";
import { countries } from "./atlasData";

type Org = {
  id: string;
  name: string;
  roles: string[];
  aliases: string[];
  registries: string[];
};
type Report = {
  id: string;
  revision: number;
  decision: string;
  stage: string;
  stageQuote: string;
  title: string;
  summary: string;
  url: string;
  publisherUrl: string;
  published: string;
  seen: string;
  feed: string;
  digest: string;
  duplicateOf?: string;
  duplicateType?: string;
  facts: Record<string, string[]>;
  goals: number[];
  also: { name: string; seen: string; url: string }[];
};
type Project = {
  id: string;
  country: string;
  title: string;
  aliases: string[];
  stage: string;
  latest: string;
  institutions: Org[];
  locations: string[];
  warnings: string[];
  publishers: string[];
  duplicates: number;
  related: string[];
  reports: Report[];
};
type Page = {
  projects: Project[];
  next: string | null;
  limitedRegistry: boolean;
  limitedSightings: boolean;
};
const date = (v: string) => v.slice(0, 10);
const scope = (code: string) =>
  countries.find((c) => c.code === code)?.name || "Global";
function Review({
  projects,
  project,
  report,
  save,
}: {
  projects: Project[];
  project: Project;
  report: Report;
  save: Run;
}) {
  const [choice, pick] = useState("");
  const targets = projects.filter(
    (p) => p.country === project.country && p.id !== project.id,
  );
  return (
    <details>
      <summary>Review report assignment</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const target = targets.find((p) => p.id === choice)?.reports[0];
          await save({
            op: "director",
            action: "newsIdentity",
            decision: target ? "Link" : choice,
            id: report.id,
            revision: report.revision,
            target: target?.id,
            targetRevision: target?.revision,
            reason: form.get("reason"),
          });
        }}
      >
        <label>
          Assignment
          <select
            required
            value={choice}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Select a decision</option>
            {report.decision !== "Split" && (
              <option value="Split">Keep this report separate</option>
            )}
            {["Split", "Link"].includes(report.decision) && (
              <option value="Reset">Restore automatic match</option>
            )}
            {targets.map((p) => (
              <option key={p.id} value={p.id}>
                Link to {p.title} · {p.locations.join(", ")} ·{" "}
                {p.id.slice(0, 7)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Reason for decision
          <input required name="reason" minLength={8} maxLength={300} />
        </label>
        <button className="solid">Save assignment</button>
      </form>
    </details>
  );
}
function Timeline({
  project,
  projects,
  save,
  review,
}: {
  project: Project;
  projects: Project[];
  save: Run;
  review: boolean;
}) {
  return (
    <ol className="newsTimeline">
      {project.reports.map((r) => (
        <li key={r.id}>
          <small>
            {r.published === "-" ? "Retrieved" : "Published"}{" "}
            {date(r.published === "-" ? r.seen : r.published)} · {r.feed} ·{" "}
            {r.decision}
          </small>
          <strong>{r.stage}</strong>{" "}
          {r.stageQuote && <q dir="auto">{r.stageQuote}</q>}
          <p>
            <a
              href={r.url}
              target="_blank"
              rel="noreferrer nofollow"
              dir="auto"
            >
              {r.title}
            </a>
          </p>
          {r.duplicateOf && (
            <p className="reviewFlag">
              {r.duplicateType} · compare report {r.duplicateOf.slice(0, 7)}
            </p>
          )}
          <dl>
            {Object.entries(r.facts).map(([name, values]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd dir="auto">{values.join(" · ")}</dd>
              </div>
            ))}
          </dl>
          {r.goals.length > 0 && <p>Proposed goals · {r.goals.join(", ")}</p>}
          <details>
            <summary>Source record · {r.id.slice(0, 7)}</summary>
            {r.summary !== "-" && <p dir="auto">{r.summary}</p>}
            <p>Reported origin · {r.publisherUrl}</p>
            <p>Retrieved · {r.seen}</p>
            {r.also.map((s) => (
              <p key={s.url}>
                Same URL listed by {s.name} · {s.url} · {date(s.seen)}
              </p>
            ))}
            <small>Story fingerprint · {r.digest}</small>
          </details>
          {review && (
            <Review
              projects={projects}
              project={project}
              report={r}
              save={save}
            />
          )}
        </li>
      ))}
    </ol>
  );
}
export function NewsProjects({
  run,
  review,
  admin,
}: {
  run: Run;
  review: boolean;
  admin: boolean;
}) {
  const [page, set] = useState<Page>(),
    [error, fail] = useState(false),
    [country, place] = useState(""),
    [after, cursor] = useState(""),
    [focus, open] = useState(""),
    [query, search] = useState(""),
    [revision, refresh] = useState(0),
    [flag, filter] = useState(false),
    [limit, more] = useState(12);
  useEffect(() => {
    let active = true;
    set(undefined);
    fail(false);
    more(12);
    const params = new URLSearchParams({
      view: "projects",
      country,
      after,
      case: focus,
    });
    api("news?" + params)
      .then((v) => {
        if (active) set(v);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [country, after, focus, revision]);
  const projects = page?.projects || [];
  const directory = new Map<
    string,
    {
      names: Set<string>;
      roles: Set<string>;
      projects: number;
      country: string;
    }
  >();
  for (const p of projects)
    for (const o of p.institutions) {
      const record = directory.get(o.id) || {
        names: new Set<string>(),
        roles: new Set<string>(),
        projects: 0,
        country: p.country,
      };
      for (const name of o.aliases) record.names.add(name);
      for (const role of o.roles) record.roles.add(role);
      record.projects++;
      directory.set(o.id, record);
    }
  const [institution, identify] = useState("");
  const [evidence, inspect] = useState("");
  if (evidence)
    return (
      <Corroboration
        caseId={evidence}
        admin={admin}
        review={review}
        run={run}
        close={() => {
          inspect("");
          refresh((n) => n + 1);
        }}
      />
    );
  const visible = projects.filter(
    (p) =>
      focus ||
      ((!institution || p.institutions.some((o) => o.id === institution)) &&
        (!flag || p.related.length || p.warnings.length || p.duplicates) &&
        [
          p.title,
          p.id,
          ...p.aliases,
          ...p.locations,
          ...p.institutions.flatMap((o) => o.aliases),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  );
  const save: Run = async (body) => {
    const ok = await run(body);
    if (ok) {
      open("");
      cursor("");
      refresh((n) => n + 1);
    }
    return ok;
  };
  return (
    <section className="portalCard library news projects">
      <h2>Project histories</h2>
      <p>
        Private news leads · No verified outcomes. Dates refer to reports.
        Repeated coverage does not establish independent confirmation.
      </p>
      <div className="buttons">
        <button className="plain" onClick={() => refresh((n) => n + 1)}>
          Refresh histories
        </button>
        {focus && (
          <button
            className="plain"
            onClick={() => {
              open("");
              cursor("");
            }}
          >
            All projects
          </button>
        )}
      </div>
      {!focus && (
        <>
          <div className="filters">
            <label>
              Collection scope
              <select
                value={country}
                onChange={(e) => {
                  place(e.target.value);
                  identify("");
                  cursor("");
                }}
              >
                <option value="">All locations</option>
                <option value="GLOBAL">Global</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Find project or institution
              <input
                type="search"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              checked={flag}
              onChange={(e) => filter(e.target.checked)}
            />{" "}
            Show only possible matches, duplicates or differences
          </label>
        </>
      )}
      {error ? (
        <p role="alert">
          Could not load project histories. Check your access and schema v20.
        </p>
      ) : !page ? (
        <p>Loading project histories…</p>
      ) : (
        <>
          {!focus && (
            <label>
              Institution candidates
              <select
                value={institution}
                onChange={(e) => {
                  identify(e.target.value);
                  more(12);
                }}
              >
                <option value="">All institution names</option>
                {[...directory]
                  .sort((a, b) =>
                    [...a[1].names][0].localeCompare([...b[1].names][0]),
                  )
                  .map(([id, o]) => (
                    <option key={id} value={id}>
                      {[...o.names][0]} · {o.country} ·{" "}
                      {[...o.roles].join(" / ")} ({o.projects})
                    </option>
                  ))}
              </select>
            </label>
          )}
          <small>
            {focus ? "Timeline" : "Search and counts"} on this page ·{" "}
            {focus ? "100" : "250"} reports maximum.{" "}
            {page.limitedRegistry && "Registry name search is partial."}{" "}
            {page.limitedSightings && "Additional feed listings are partial."}
          </small>
          <div className="queueCounts">
            {[
              [visible.length, "Projects"],
              [
                new Set(visible.flatMap((p) => p.institutions.map((o) => o.id)))
                  .size,
                "Institution names",
              ],
              [
                visible.reduce((n, p) => n + p.duplicates, 0),
                "Possible copies",
              ],
            ].map(([value, label]) => (
              <div key={label}>
                <strong>{value}</strong>
                {label}
              </div>
            ))}
          </div>
          {!visible.length && <p>No matching project reports on this page.</p>}
          {visible.slice(0, limit).map((p) => (
            <article key={p.id}>
              <small>
                {scope(p.country)} · {p.id.slice(0, 7)} · Latest report{" "}
                {date(p.latest)}
              </small>
              <h3 dir="auto">{p.title}</h3>
              {p.aliases.length > 0 && (
                <p>Also reported as {p.aliases.join(" · ")}</p>
              )}
              <p>
                {p.stage} · {p.reports.length}{" "}
                {p.reports.length === 1 ? "report" : "reports"} ·{" "}
                {p.publishers.length} publisher{" "}
                {p.publishers.length === 1 ? "domain" : "domains"} ·{" "}
                {p.duplicates} possible {p.duplicates === 1 ? "copy" : "copies"}
              </p>
              {p.locations.length > 0 && (
                <p>Locations · {p.locations.join(" · ")}</p>
              )}
              {p.institutions.map((o) => (
                <div className="goalMatch" key={o.id}>
                  <strong dir="auto">{o.name}</strong> · {o.roles.join(" / ")}
                  {o.aliases.length > 1 && (
                    <small>
                      Also written as {o.aliases.slice(1).join(" · ")}
                    </small>
                  )}
                  <small>
                    {o.registries.length
                      ? "Possible registry match · " + o.registries.join(", ")
                      : "Unconfirmed institution"}
                  </small>
                </div>
              ))}
              {p.related.map((id) => {
                const q = projects.find((v) => v.id === id);
                return (
                  q && (
                    <p key={id} className="reviewFlag">
                      Possible match · {q.title} · {id.slice(0, 7)}
                    </p>
                  )
                );
              })}
              {p.warnings.map((w) => (
                <p key={w} className="reviewFlag">
                  {w}
                </p>
              ))}
              {!focus && (
                <button
                  className="plain"
                  onClick={() => {
                    open(p.id);
                    cursor("");
                  }}
                >
                  Browse full history
                </button>
              )}
              <button className="plain" onClick={() => inspect(p.id)}>
                Investigate evidence
              </button>
              <details open={!!focus}>
                <summary>Report timeline · newest first</summary>
                <Timeline
                  project={p}
                  projects={projects}
                  review={review}
                  save={save}
                />
              </details>
            </article>
          ))}
          {visible.length > limit && (
            <button className="plain" onClick={() => more(limit + 12)}>
              Show more projects
            </button>
          )}
          <div className="buttons">
            {after && (
              <button className="plain" onClick={() => cursor("")}>
                Latest records
              </button>
            )}
            {page.next && (
              <button
                className="plain"
                onClick={() => {
                  identify("");
                  cursor(page.next!);
                }}
              >
                Older records
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
