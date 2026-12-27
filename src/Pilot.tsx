import { MetadataReview, type Archive } from "./MetadataReview";
import { Sources, type Source } from "./Primary";
import { useState, useRef, type FormEvent } from "react";
type ResearchRun = {
  token: string;
  maximum: number;
  used: number;
  state: string;
  started: string;
  expires: string;
  estimate: number;
};
type Sample = {
  host: string;
  country: string;
  size: number;
  outcome: string;
  credit: string;
};
type Grant = {
  rights: { access: string; missing: string[]; days: number };
  basis?: string;
  uses?: string;
  host: string;
  authority: string;
  expires: string;
  state: string;
  revision: number;
};
const usd = (n: number) => "$" + (n / 1000000).toFixed(6);
export type PilotInfo = {
  archive?: Archive;
  shortlist?: {
    items: { country: string; url: string }[];
    fingerprint: string | null;
  };
  alternatives?: {
    host: string;
    agency: string | null;
    link?: string;
    signals: string[];
  }[];
  metadata?: {
    host: string;
    country: string;
    url: string;
    topics: string[];
    goals: number[];
  }[];
  guidance?: Record<string, string>;
  runs: {
    skipped?: Record<string, number>;
    benchmark?: {
      metered: number;
      input: number;
      output: number;
      held: number;
      cost: number;
      unknown: number;
      drafts: number;
    };
    Preview?: ResearchRun;
    Pilot?: ResearchRun;
    scope?: string;
    samples?: Sample[];
  };
  open: {
    host: string;
    agency?: string;
    licenses: string[];
    origins?: string[];
    links: string[];
    count: number;
    held: number;
    issues: number;
  }[];
  discovery: {
    next: string | null;
    items: {
      host: string;
      agency: string | null;
      direct: number;
      canonical: number;
      indirect: number;
      held: number;
      links: string[];
      signals: string[];
    }[];
  };
  assessment: {
    simulations?: {
      count: number;
      maximum: number;
      english: number;
      translated: number;
      fits: boolean;
    }[];
    geography: Record<string, number>;
    blockers: string[];
    cost?: {
      ceiling: number;
      projected: number;
      daily: number;
      monthly: number;
      desk: number;
      calls: number;
    };
  };
  history: {
    review?: {
      publications?: string;
      coverage: string;
      attribution: string;
      exceptions: string;
    };
    host: string;
    revision: number;
    state: string;
    expires: string;
    authority: string;
    basis: string;
    purposes: string;
    at?: string;
  }[];
  agencies: string[];
  primary: Source[];
  purposes: string[];
  decisions: {
    url: string;
    host: string;
    license: string;
    reason: string;
    evidence: string;
    checked: string;
    revision: number;
  }[];
  mode: string;
  matching: boolean;
  workers: number;
  paused: boolean;
  paid: boolean;
  eligible: number;
  covered: number;
  selected: number;
  reasons: Record<string, number>;
  grants: Grant[];
  more?: string;
  charges: {
    id: string;
    at: string;
    model: string;
    ceiling: number;
    reason?: string;
    receipt?: {
      reference: string;
      state: string;
      reason: string;
      amount: number;
    };
  }[];
};
export function Pilot({
  data: d,
  metadataAfter,
  pageArchive,
  browse,
  sourceAfter,
  admin,
  save,
  move,
  after,
}: {
  data: PilotInfo;
  metadataAfter: string;
  pageArchive: (v: string) => void;
  browse: (s: string) => void;
  sourceAfter: string;
  admin: boolean;
  save: (action: string, fields: object) => Promise<void>;
  move: (v: string) => void;
  after: string;
}) {
  const approved = (g: Grant) =>
    g.state === "Scoped" || g.state === "Publication";
  const stats = d.runs.benchmark;
  const [maximum, limit] = useState(5);
  const [host, setHost] = useState("");
  const [show, filter] = useState("All");
  const [view, select] = useState("All");
  const panel = useRef<HTMLDetailsElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const review = (name: string) => {
    setHost(name);
    if (panel.current) panel.current.open = true;
    requestAnimationFrame(() => field.current?.focus());
  };
  const status = (g: Grant) =>
    g.state === "Revoked"
      ? "Revoked"
      : g.state === "Approved"
        ? "Legacy"
        : Date.parse(g.expires) <= Date.now()
          ? "Expired"
          : approved(g)
            ? Date.parse(g.expires) - Date.now() <= 30 * 86400000
              ? "Expiring"
              : "Approved"
            : g.state;
  const visible = d.grants.filter((g) => show === "All" || status(g) === show);
  const list = d.discovery.items.filter(
    (x) =>
      view === "All" ||
      (view === "Institutional" && x.agency) ||
      (view === "Licence signals" && x.signals.length) ||
      (view === "Direct links" && x.links.length),
  );
  const { cost, blockers, geography } = d.assessment;
  const skipped = Object.entries(d.runs.skipped || {});
  const samples = d.runs.samples || [];
  const preview = d.runs.Preview,
    pilot = d.runs.Pilot;
  const sizes = samples.filter((s) => s.size > 0);
  const outcomes = [...new Set(samples.map((s) => s.outcome))];
  const available =
    admin && d.matching && !d.paused && !d.paid && !!d.runs.scope;
  const remaining = Math.max(0, 100 - d.selected);
  const ready =
    d.matching &&
    !d.paused &&
    d.paid &&
    blockers.length === 0 &&
    remaining > 0 &&
    d.eligible >= remaining;
  function grant(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = Object.fromEntries(form);
    const host = String(values.host).trim().toLowerCase();
    void save("newsPermission", {
      ...values,
      host,
      purposes: form.getAll("purposes"),
      revision: d.grants.find((v) => v.host === host)?.revision || 0,
    });
  }
  return (
    <section className="pilotPanel">
      <h3>Pilot readiness</h3>
      <p role="status">
        {!remaining
          ? "Pilot selection complete"
          : ready
            ? "Eligible pool meets the pilot threshold"
            : "Pilot prerequisites incomplete"}{" "}
        · {d.eligible} eligible · {remaining} slots left · {d.covered}{" "}
        geographic scopes
      </p>
      <p>
        Worker mode · {d.mode} · {d.workers} live ·{" "}
        {d.matching ? "build matches" : "check worker build in Operations"} ·{" "}
        {d.paused ? "collection paused" : "collection enabled"} ·{" "}
        {d.paid ? "paid AI authorized" : "paid AI disabled"}
      </p>
      <p>
        Preview checks publisher access without a paid research call. Only the
        operator can switch modes. Counts reflect the current worker
        configuration and change as checks run. Spending limits still apply.
      </p>
      <div className="pilotNumbers">
        <div>
          Eligible articles<strong>{d.eligible}</strong>
        </div>
        <div>
          AU country scopes
          <strong>
            {Object.keys(geography).filter((x) => x !== "GLOBAL").length} / 55
          </strong>
        </div>
        <div>
          Remaining call estimate
          <strong>{cost ? usd(cost.projected) : "Unavailable"}</strong>
        </div>
        <div>
          Calls left today<strong>{cost?.calls ?? "Unavailable"}</strong>
        </div>
      </div>
      {cost ? (
        <p>
          One full article call per unselected slot at {usd(cost.ceiling)} each.
          Excludes retries and work already selected. Remaining after holds ·
          daily {usd(cost.daily)} · news desk {usd(cost.desk)} · monthly{" "}
          {usd(cost.monthly)}. UTC windows. Provider funds require separate
          verification.
        </p>
      ) : (
        <p>
          Cost and budget figures require administrative or audit access and a
          configured full research worker.
        </p>
      )}
      {remaining > 0 && blockers.length > 0 && (
        <>
          <h4>Selection blockers and budget warnings</h4>
          <ul>
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </>
      )}
      {d.archive && (
        <MetadataReview
          data={d.archive}
          move={pageArchive}
          after={metadataAfter}
        />
      )}
      <section className="supervised">
        <h3>Controlled preview</h3>
        <p>
          Each check uses a slot, including rejections and interrupted reads.
          The worker stops at the limit or after 24 hours. Reload batch to
          refresh.
        </p>
        {preview && (
          <p role="status">
            {preview.state} · {preview.used} / {preview.maximum} checks ·
            expires {preview.expires}
          </p>
        )}
        {admin && d.mode === "preview" && preview?.state !== "Active" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save("newsStartPreview", {
                scope: d.runs.scope,
                maximum,
                token: preview?.token || "-",
              });
            }}
          >
            <label>
              Preview limit
              <select
                value={maximum}
                onChange={(e) => limit(Number(e.target.value))}
              >
                {[5, 10, 25, 100].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" required /> I reviewed publisher
              permissions and authorize temporary reads and permitted private
              caching.
            </label>
            <button className="plain" disabled={!available}>
              Start preview
            </button>
          </form>
        )}
        {(!available || d.mode !== "preview") && (
          <p>
            Starting a preview requires an administrator, preview mode, one
            matching worker, active collection and paid AI disabled.
          </p>
        )}
        {(["Preview", "Pilot"] as const).map((kind) => {
          const r = d.runs[kind];
          return admin && r?.state === "Active" ? (
            <button
              className="plain"
              key={kind}
              onClick={() => void save("newsStopRun", { kind, token: r.token })}
            >
              {kind === "Preview"
                ? "Stop preview"
                : "Revoke pilot authorization"}
            </button>
          ) : null;
        })}
        <details>
          <summary>Preview quality · {samples.length} checks</summary>
          <h4>Skipped before allocation</h4>
          <p>
            Known holds and duplicate links use no slots. Once claimed, a check
            counts even if the read fails.
          </p>
          {skipped.length ? (
            <ul>
              {skipped.map(([k, n]) => (
                <li key={k}>
                  {k} · {n} — {d.guidance?.[k]}
                </li>
              ))}
            </ul>
          ) : (
            <p>No recorded skips for this run.</p>
          )}
          {!samples.length ? (
            <p>No preview samples recorded.</p>
          ) : (
            <>
              <div className="pilotNumbers">
                <div>
                  Text extracted
                  <strong>
                    {sizes.length} / {samples.length}
                  </strong>
                </div>
                <div>
                  CC BY 3.0 credits saved
                  <strong>
                    {samples.filter((s) => s.credit === "Credit saved").length}
                  </strong>
                </div>
                <div>
                  Country scopes
                  <strong>
                    {
                      new Set(
                        samples
                          .filter((s) => s.country !== "GLOBAL")
                          .map((s) => s.country),
                      ).size
                    }
                  </strong>
                </div>
                <div>
                  Publishers
                  <strong>{new Set(samples.map((s) => s.host)).size}</strong>
                </div>
              </div>
              <p>
                These are screening results. Byte counts measure extracted text
                length. Missing credit data requires review. Current eligibility
                can change.
              </p>
              {outcomes.map((o) => (
                <span className="pilotScope" key={o}>
                  {o} · {samples.filter((s) => s.outcome === o).length} —{" "}
                  {d.guidance?.[o]}
                </span>
              ))}
              <ul>
                {samples.map((s, i) => (
                  <li key={i}>
                    {s.host} · {s.country} · {s.outcome} · {s.size} bytes ·{" "}
                    {s.credit}
                  </li>
                ))}
              </ul>
            </>
          )}
        </details>
        <h3>Research cost simulation</h3>
        {d.assessment.simulations ? (
          <>
            <p>
              USD ceilings for complete requests with English only or a
              translation. Budget checks use the higher planning ceiling and
              include outstanding holds. Access, rights and quality checks still
              apply.
            </p>
            <ul>
              {d.assessment.simulations.map((s) => (
                <li key={s.count}>
                  {s.count} articles · {usd(s.english)} English ·{" "}
                  {usd(s.translated)} translated · {usd(s.maximum)} planning
                  ceiling ·{" "}
                  {s.fits ? "Within budget" : "Insufficient allowance"}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>Administrator or auditor access and worker pricing required.</p>
        )}
        <h3>Five-article benchmark</h3>
        <h4>Candidate shortlist · {d.shortlist?.items.length || 0}/5</h4>
        <ol>
          {d.shortlist?.items.map((s) => (
            <li key={s.url}>
              {s.country} ·{" "}
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.url}
              </a>
            </li>
          ))}
        </ol>
        {!d.shortlist?.fingerprint && (
          <p>
            Five distinct eligible originals are required. Reload batch after
            new checks.
          </p>
        )}
        <p>
          Uses the first five eligible pilot slots. Requires direct Luna,
          economy mode, an empty pilot, and only original research enabled among
          paid modules. Authorization leaves paid AI off. Each claimed attempt
          consumes a slot. Use Revoke pilot authorization to stop the run.
        </p>
        {stats && (
          <p>
            {pilot?.state} · {pilot?.used}/5 claimed · {stats.metered} metered ·{" "}
            {stats.drafts} drafts · {stats.input} input and {stats.output}{" "}
            output tokens · {usd(stats.cost)} metered · {usd(stats.held)} held ·{" "}
            {stats.unknown} unresolved.{" "}
            {stats.metered === 5
              ? "Mean per article " + usd(stats.cost / 5)
              : "Incomplete sample"}
          </p>
        )}
        {admin &&
          d.mode === "pilot" &&
          !d.selected &&
          pilot?.state !== "Active" && (
            <form
              key={d.shortlist?.fingerprint || "waiting"}
              onSubmit={(e) => {
                e.preventDefault();
                void save("newsBenchmark", {
                  fingerprint: d.shortlist?.fingerprint,
                  scope: d.runs.scope,
                  token: pilot?.token || "-",
                  confirmFive: true,
                });
              }}
            >
              <label>
                <input type="checkbox" required />I reviewed rights, funding and
                the five-article ceiling. I authorize only this benchmark.
              </label>
              <button
                disabled={
                  !available ||
                  !d.shortlist?.fingerprint ||
                  d.eligible < 5 ||
                  !d.assessment.simulations?.find((s) => s.count === 5)?.fits
                }
              >
                Authorize five articles
              </button>
            </form>
          )}
        <h3>Pilot authorization</h3>
        <p>
          {pilot
            ? pilot.state + " · expires " + pilot.expires
            : "No authorization recorded"}
          . Approval lasts up to 24 hours and leaves paid AI disabled. Stop paid
          AI separately to suspend all paid work.
        </p>
        {admin && d.mode === "pilot" && pilot?.state !== "Active" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save("newsAuthorizePilot", {
                token: pilot?.token || "-",
                scope: d.runs.scope,
              });
            }}
          >
            <label>
              <input type="checkbox" required /> I reviewed permissions,
              eligible articles, provider funds, pending jobs and spending
              limits for the supervised 100-job pilot.
            </label>
            <button
              disabled={
                !available ||
                blockers.some(
                  (b) =>
                    ![
                      "Paid AI disabled",
                      "Administrator pilot authorization required",
                    ].includes(b),
                )
              }
              className="plain"
            >
              Authorize pilot
            </button>
          </form>
        )}
      </section>
      <details>
        <summary>Metadata signals · {d.metadata?.length || 0}</summary>
        <p>
          Local screening of permitted feed headlines and summaries. These leads
          cannot change scores or verify claims.
        </p>
        {!d.metadata?.length && (
          <p>No matching signal in the latest 100 feed and news records.</p>
        )}
        {d.metadata?.map((s) => (
          <p key={s.url}>
            <a href={s.url} target="_blank" rel="noreferrer">
              {s.host}
            </a>{" "}
            · {s.country} · {s.topics.join(", ")}{" "}
            {s.goals.length > 0 && " · Goals " + s.goals.join(", ")}
          </p>
        ))}
      </details>
      <details>
        <summary>Priority sources · {d.alternatives?.length || 0}</summary>
        <p>
          Check ownership and terms before approval. A match does not grant
          access.
        </p>
        {!d.alternatives?.length && (
          <p>No matching primary sources, institutions or licence leads.</p>
        )}
        {d.alternatives?.map((s) => (
          <div className="publisherReview" key={s.host}>
            <strong>{s.agency || s.host}</strong> · {s.signals.join(", ")}{" "}
            {s.link && (
              <a href={s.link} target="_blank" rel="noreferrer">
                {s.host}
              </a>
            )}{" "}
            {admin && (
              <button className="plain" onClick={() => review(s.host)}>
                Review {s.host}
              </button>
            )}
          </div>
        ))}
      </details>
      <details>
        <summary>Open licence leads · {d.open.length} publishers</summary>
        <p>
          Across up to 250 feed signals and 100 recent article checks, verify
          active sources and direct links. Review exclusions and the exact
          article licence. A signal cannot grant permission.
        </p>
        {!d.open.length && <p>No matching feed or article signals yet.</p>}
        <h4>Publisher policies to review</h4>
        <p>
          These references are independent of live feed matches. Verify each
          work, third-party material and automated access before adding a host.
        </p>
        <ul>
          <li>
            <a
              href="https://globalvoices.org/about/global-voices-attribution-policy/"
              target="_blank"
              rel="noreferrer"
            >
              Global Voices
            </a>{" "}
            · Original reporting and translation. Check author credit and media
            exceptions.
          </li>
          <li>
            <a
              href="https://ourworldindata.org/faqs"
              target="_blank"
              rel="noreferrer"
            >
              Our World in Data
            </a>{" "}
            · Development analysis. Check separate licences for underlying
            datasets.
          </li>
          <li>
            <a
              href="https://journals.plos.org/globalpublichealth/s/licenses-and-copyright"
              target="_blank"
              rel="noreferrer"
            >
              PLOS Global Public Health
            </a>{" "}
            · Public health research. Confirm each article’s licence and reuse
            conditions.
          </li>
        </ul>
        <h4>Live publisher matches</h4>
        {d.open.map((v) => (
          <div className="publisherReview" key={v.host}>
            <strong>{v.host}</strong> · {v.agency || "Publisher"} ·{" "}
            {v.licenses.join(", ")} · {v.origins?.join(", ")}
            <p>
              {v.count} distinct links · {v.held} held or dispatched ·{" "}
              {v.issues} page conflicts or exclusions
            </p>
            <div className="buttons">
              {v.links.map((url, i) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer nofollow"
                >
                  Sample {i + 1} ↗
                </a>
              ))}
              {admin && (
                <button className="plain" onClick={() => review(v.host)}>
                  Review {v.host}
                </button>
              )}
            </div>
          </div>
        ))}
      </details>
      <details>
        <summary>Eligible geography and screening results</summary>
        <p>
          Feed scopes describe discovery locations. Global records do not count
          as AU countries.
        </p>
        {Object.keys(geography).length ? (
          Object.entries(geography)
            .sort()
            .map(([code, n]) => (
              <span className="pilotScope" key={code}>
                {code} · {n}
              </span>
            ))
        ) : (
          <p>No eligible country data yet.</p>
        )}
        <ul>
          {Object.entries(d.reasons).map(([k, n]) => (
            <li key={k}>
              {k} · {n} — {d.guidance?.[k]}
            </li>
          ))}
        </ul>
      </details>
      <details>
        <summary>
          Publisher discovery · {d.discovery.items.length} hosts on this page
        </summary>
        <p>
          Up to 50 story records per page. Active, unchanged sources only.
          Institutional domains appear first. Domain matches and licence hints
          require review. Holds and prior dispatches are excluded from new
          selection.
        </p>
        <label>
          Discovery filter
          <select value={view} onChange={(e) => select(e.target.value)}>
            {["All", "Institutional", "Direct links", "Licence signals"].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
        </label>
        {!list.length && <p>No matching publishers on this page.</p>}
        {list.map((x) => (
          <div key={x.host} className="publisherReview">
            <strong>{x.host}</strong> · {x.agency || "Publisher"} ·{" "}
            {d.grants.find((g) => g.host === x.host)
              ? status(d.grants.find((g) => g.host === x.host)!)
              : "Unreviewed"}
            <p>
              {x.direct} direct · {x.canonical} canonical hints · {x.indirect}{" "}
              indirect · {x.held} held or dispatched
            </p>
            <p>{x.signals.join(" • ") || "No licence signal"}</p>
            <div className="buttons">
              {x.links.map((u, i) => (
                <a key={u} href={u} target="_blank" rel="noreferrer nofollow">
                  Source {i + 1} ↗
                </a>
              ))}
              {admin && (
                <button className="plain" onClick={() => review(x.host)}>
                  Review {x.host}
                </button>
              )}
            </div>
          </div>
        ))}
        <div className="buttons">
          {sourceAfter && (
            <button className="plain" onClick={() => browse("")}>
              Newest publishers
            </button>
          )}
          {d.discovery.next && (
            <button className="plain" onClick={() => browse(d.discovery.next!)}>
              Older publishers
            </button>
          )}
        </div>
      </details>
      <details ref={panel}>
        <summary>Publisher permissions · {d.grants.length}</summary>
        <p>
          Feed discovery does not authorize article processing. Exact hosts also
          require operator approval. Expiry is midnight UTC at the start of the
          date.
        </p>
        <label>
          Filter decisions
          <select value={show} onChange={(e) => filter(e.target.value)}>
            {[
              "All",
              "Requested",
              "Approved",
              "Restricted",
              "Expiring",
              "Expired",
              "Revoked",
              "Legacy",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {!visible.length && <p>No decisions in this view.</p>}
        {visible.map((g) => (
          <div key={g.host}>
            <p>
              {g.host} ·{" "}
              {g.state === "Approved"
                ? "Legacy · renew"
                : !approved(g)
                  ? g.state
                  : Date.parse(g.expires) <= Date.now()
                    ? "Expired"
                    : Date.parse(g.expires) - Date.now() <= 30 * 86400000
                      ? "Expiring within 30 days"
                      : "Approved"}{" "}
              · {g.basis} · {g.uses} · v{g.revision} · {g.expires.slice(0, 10)}{" "}
              ·{" "}
              <a href={g.authority} target="_blank" rel="noreferrer">
                Rights evidence
              </a>
            </p>
            <p>
              {g.rights.access} ·{" "}
              {g.rights.days > 0
                ? g.rights.days + " days until expiry"
                : "Expired"}{" "}
              · Missing uses · {g.rights.missing.join(", ") || "None"}{" "}
            </p>
            {admin && (
              <button className="plain" onClick={() => review(g.host)}>
                Update {g.host}
              </button>
            )}
            {admin && g.state !== "Revoked" && (
              <button
                className="plain"
                onClick={() =>
                  void save("newsPermission", {
                    host: g.host,
                    revision: g.revision,
                    state: "Revoked",
                  })
                }
              >
                Revoke {g.host}
              </button>
            )}
          </div>
        ))}
        {admin && (
          <form key={host} onSubmit={grant}>
            <p>
              Review all uses again. Saving creates a new revision for the
              entered hostname.
            </p>
            <label>
              Permission status
              <select name="state">
                <option>Requested</option>
                <option>Restricted</option>
                <option>Approved</option>
              </select>
            </label>
            <label>
              Required licence
              <select name="basis">
                {[
                  "CC BY 3.0",
                  "CC BY 4.0",
                  "CC BY-SA 4.0",
                  "CC0",
                  "Public Domain Mark",
                  "OGL v3",
                  "Agreement",
                ].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>
            <p>
              Agreement requires documented host-wide rights. For mixed sites
              choose the exact required article licence. Requests only record
              follow-up. Saving the same host supersedes its previous decision.
            </p>
            <fieldset>
              <legend>Permitted uses for original research</legend>
              {d.purposes.map((v) => (
                <label key={v}>
                  <input type="checkbox" name="purposes" value={v} />
                  {v}
                </label>
              ))}
            </fieldset>
            <p>
              Discovery, metadata and retrieval permit a temporary read. All
              eight uses are required to enter the shared research pipeline.
            </p>
            <label>
              Publisher hostname
              <input
                ref={field}
                required
                name="host"
                defaultValue={host}
                maxLength={253}
              />
            </label>
            <label>
              Evidence coverage
              <select name="coverage">
                <option value="Article">Article declarations</option>
                <option value="Publication">Exact publications</option>
                <option value="Publisher">Publisher policy</option>
                <option value="Agreement">Agreement</option>
              </select>
            </label>
            <p>
              Exact publications limits this host to the URLs below. Saving
              replaces the previous host decision. Article checks still apply.
            </p>
            <label>
              Publication URLs (one per line)
              <textarea
                name="publications"
                rows={3}
                maxLength={2600}
                placeholder="Up to five exact HTTPS URLs without queries or fragments"
              />
            </label>
            <p>
              For a publisher policy use a terms page on the exact host. A
              general badge still requires article review. Use Agreement only
              with documented host-wide rights.
            </p>
            <label>
              Attribution requirements
              <input
                required
                name="attribution"
                minLength={8}
                maxLength={400}
              />
            </label>
            <label>
              Exceptions and exclusions
              <input required name="exceptions" minLength={8} maxLength={400} />
            </label>
            <label>
              Rights evidence URL
              <input required name="authority" type="url" maxLength={512} />
            </label>
            <label>
              Permission expiry
              <input required type="date" name="expires" />
            </label>
            <label>
              <input required type="checkbox" /> I checked the evidence and
              exceptions. For approval I confirmed automated access and the
              selected rights, including attribution, downstream obligations and
              third-party AI processing where selected.
            </label>
            <button className="plain">Save permission</button>
          </form>
        )}
      </details>
      <details>
        <summary>Permission history</summary>
        <p>
          Latest 50 revisions. Only the current decision can authorize access.
        </p>
        {d.history.map((h) => (
          <p key={h.host + h.revision}>
            {h.review ? (
              <>
                {h.review.coverage} · Attribution: {h.review.attribution} ·
                Exceptions: {h.review.exceptions} {h.review.publications}
                <br />
              </>
            ) : (
              "No coverage notes · "
            )}
            {h.host} · v{h.revision} ·{" "}
            {h.state === "Scoped" ? "Approved" : h.state} · {h.basis} ·{" "}
            {h.purposes} · {h.at?.slice(0, 10)} · ends {h.expires.slice(0, 10)}{" "}
            ·{" "}
            <a href={h.authority} target="_blank" rel="noreferrer">
              Evidence
            </a>
          </p>
        ))}
      </details>
      <details>
        <summary>Recent article rights decisions</summary>
        <p>
          Latest 30 licence checks. Eligibility also depends on current
          permissions, freshness and duplicate checks.
        </p>
        {d.decisions.map((v, i) => (
          <p key={i}>
            <a href={v.url} rel="noreferrer" target="_blank">
              {v.host}
            </a>{" "}
            · {v.checked} · v{v.revision} · {v.reason} ·{" "}
            <a href={v.evidence} rel="noreferrer" target="_blank">
              {v.license}
            </a>{" "}
            · {d.guidance?.[v.reason]}
          </p>
        ))}
      </details>
      <Sources
        sources={d.primary}
        agencies={d.agencies}
        admin={admin}
        save={save}
      />
      {admin && (
        <details>
          <summary>News reservations</summary>
          <p>
            Use the dispatch time and model to locate an individual provider
            record. Leave ambiguous charges reserved. Never submit an API key. A
            lookup cannot authorize another generation. For direct OpenAI, use
            an individual verified receipt or support reference. Batch lookup is
            for OpenRouter only.
          </p>
          <details>
            <summary>Batch receipt lookup</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save("newsBatchReceipts", {
                  pairs: new FormData(e.currentTarget).get("pairs"),
                });
              }}
            >
              <label>
                Dispatch ID and generation ID, separated by a comma
                <textarea name="pairs" rows={4} maxLength={3500} required />
              </label>
              <p>
                One verified pair per line, up to 20. Use the dispatch IDs below
                and individual OpenRouter generation IDs starting with gen-.
                This only requests metadata. No headers or API keys.
              </p>
              <button className="plain">Queue receipt checks</button>
            </form>
          </details>
          {d.charges.length === 0 && <p>No reservations on this page.</p>}
          {d.charges.map((c) => (
            <details key={c.id}>
              <summary>
                {c.at} · {c.model} · {c.ceiling} micro USD held
              </summary>
              <small>{c.id}</small>
              <p>{c.reason}</p>
              {c.receipt && (
                <p>
                  {c.receipt.state} · {c.receipt.reason}
                </p>
              )}
              <form
                key={c.receipt?.state}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const lookup =
                    (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                      "name",
                    ) === "lookup";
                  if (!lookup && (!f.get("amount") || !f.get("confirm"))) {
                    e.currentTarget.reportValidity();
                    return;
                  }
                  void save(lookup ? "newsReceipt" : "reconcile", {
                    id: c.id,
                    reference: f.get("reference"),
                    amount: Number(f.get("amount")),
                    dispatched: c.at,
                    recover: !lookup && f.has("recover"),
                    noGeneration: !lookup && f.has("recover"),
                  });
                }}
              >
                <label>
                  Generation ID or receipt reference
                  <input
                    name="reference"
                    required
                    minLength={6}
                    maxLength={128}
                    defaultValue={c.receipt?.reference}
                    readOnly={c.receipt?.state === "Matched"}
                  />
                </label>
                {c.model !== "gpt-6-luna" && c.receipt?.state !== "Matched" && (
                  <button
                    type="submit"
                    name="lookup"
                    formNoValidate
                    disabled={c.receipt?.state === "Pending"}
                    className="plain"
                  >
                    Look up OpenRouter generation
                  </button>
                )}
                <label>
                  Confirmed cost in microdollars
                  <input
                    required
                    name="amount"
                    type="number"
                    min={0}
                    max={1000000000}
                    defaultValue={
                      c.receipt?.state === "Matched"
                        ? c.receipt.amount
                        : undefined
                    }
                    readOnly={c.receipt?.state === "Matched"}
                  />
                </label>
                <label>
                  <input required name="confirm" type="checkbox" /> I verified
                  the unique provider receipt, exact dispatch and actual cost.
                  An overrun stops paid AI.
                </label>
                {(!c.receipt || c.receipt.state === "Unmatched") && (
                  <label>
                    <input type="checkbox" name="recover" /> Queue recovery only
                    with independent proof the provider never generated an
                    answer and charged zero. A zero amount alone is
                    insufficient. The next attempt may spend money.
                  </label>
                )}
                <button
                  className="plain"
                  disabled={c.receipt?.state === "Pending"}
                >
                  Confirm news charge
                </button>
              </form>
            </details>
          ))}
          {after && (
            <button className="plain" onClick={() => move("")}>
              First reservations
            </button>
          )}
          {d.more && (
            <button className="plain" onClick={() => move(d.more!)}>
              More reservations
            </button>
          )}
        </details>
      )}
    </section>
  );
}
