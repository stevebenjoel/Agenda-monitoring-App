import { ResearchQuality } from "./ResearchQuality";
import { useState, useEffect } from "react";
import { countries } from "./atlasData";
import { api, Form, type Run } from "../packages/shared/src/Portal";
import { Release, ReleaseList, type Publication } from "./Release";
import { NewsAnalysis, type Analysis } from "./NewsAnalysis";

type Item = {
  publication?: Publication;
  analysis?: Analysis;
  id: string;
  country: string;
  url: string;
  name: string;
  state: string;
  kind: string;
  format: string;
  result: string;
  checked: string;
  wake: string;
  origin?: string;
  publisherUrl?: string;
  title?: string;
  summary: string;
  published: string;
  seen: string;
  digest: string;
  language: string;
  rights?: string;
};
type Page = {
  covered: string[];
  limited: boolean;
  rows: Item[];
  next: string | null;
};
const options = countries.map((c) => (
  <option key={c.code} value={c.code}>
    {c.name}
  </option>
));
const when = (v: string) =>
  v === "-" ? "Unknown" : new Date(v).toLocaleString();
function Rights() {
  return (
    <>
      <label>
        Source language(s)
        <input name="language" required maxLength={40} />
      </label>
      <label>
        Collection rights and terms reference
        <input name="rights" required minLength={8} maxLength={300} />
      </label>
    </>
  );
}
export function News({
  review,
  run,
  admin,
  enabled,
  ai,
}: {
  run: Run;
  admin: boolean;
  review: boolean;
  enabled: boolean;
  ai: boolean;
}) {
  const [country, place] = useState(""),
    [state, status] = useState(""),
    [stories, show] = useState(false),
    [batch, select] = useState(false);
  const [after, cursor] = useState(""),
    [refresh, bump] = useState(0),
    [page, set] = useState<Page>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    const search = new URLSearchParams({
      country,
      state: stories ? "" : state,
      view: stories ? "stories" : "sources",
      after,
    });
    set(undefined);
    fail(false);
    api("news?" + search)
      .then((data) => {
        if (active) set(data);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [country, state, stories, after, refresh]);
  const save: Run = async (body) => {
    const ok = await run(body);
    if (ok) {
      cursor("");
      bump((n) => n + 1);
      if (body.action === "newsRegister") {
        select(false);
        status("");
        place("");
      }
    }
    return ok;
  };
  return (
    <section className="portalCard library news">
      <h2>News & sources</h2>
      <ResearchQuality />
      {review && <ReleaseList run={save} revision={refresh} />}
      <p>
        Private research leads. Reports have not been verified and do not affect
        impact scores. Country labels describe the search scope.
      </p>
      {!enabled && (
        <p>No recent worker has reported news collection enabled.</p>
      )}
      {page && (
        <details>
          <summary>
            {page.covered.length} of 55 countries checked successfully in the
            last 24 hours
          </summary>
          <p>
            Coverage counts active feeds with a successful latest check,
            including unchanged feeds. Global feeds and website scans are
            excluded.
          </p>
          {page.limited && (
            <p>Partial coverage · first 2,000 active sources.</p>
          )}
          <p>
            Coverage gaps ·{" "}
            {countries
              .filter((c) => !page.covered.includes(c.code))
              .map((c) => c.name)
              .join(", ") || "None"}
          </p>
        </details>
      )}
      {admin && (
        <details>
          <summary>Register a source</summary>
          <Form
            op="director"
            extra={{ action: "newsRegister" }}
            run={save}
            label={batch ? "Approve country collection" : "Add for review"}
          >
            <label>
              Publisher or provider
              <input name="name" required minLength={2} maxLength={100} />
            </label>
            <label>
              Source type
              <select name="kind">
                <option value="Feed">RSS or Atom feed</option>
                <option value="Website">Website with advertised feeds</option>
              </select>
            </label>
            <label>
              Collection scope
              <select
                name="country"
                onChange={(e) => select(e.target.value === "AU55")}
              >
                <option value="GLOBAL">Global</option>
                {options}
                <option value="AU55">All 55 AU members · template</option>
              </select>
            </label>
            <label>
              Public HTTPS address
              <input
                type="url"
                required
                name="url"
                maxLength={1024}
                placeholder={
                  batch
                    ? "https://provider.example/feeds/{code}"
                    : "https://publisher.example/feed"
                }
              />
            </label>
            <small>
              Use public URLs without credentials. Only hosts approved on the
              worker can be contacted.
            </small>
            {batch && (
              <>
                <p>
                  Include {"{code}"} for the three-letter member code or{" "}
                  {"{country}"} for its encoded name. Existing registrations
                  keep their current state.
                </p>
                <Rights />
                <label>
                  <input type="checkbox" name="consent" required /> I verified
                  the provider, URL pattern and collection rights for all 55
                  countries.
                </label>
              </>
            )}
          </Form>
        </details>
      )}
      <div className="buttons">
        {["Source registry", "News inbox"].map((v, i) => (
          <button
            key={v}
            className={stories === !!i ? "solid" : "plain"}
            aria-pressed={stories === !!i}
            onClick={() => {
              show(!!i);
              cursor("");
            }}
          >
            {v}
          </button>
        ))}
        <button className="plain" onClick={() => bump((n) => n + 1)}>
          Refresh list
        </button>
      </div>
      <div className="filters">
        <label>
          Country filter
          <select
            value={country}
            onChange={(e) => {
              place(e.target.value);
              cursor("");
            }}
          >
            <option value="">All locations</option>
            <option value="GLOBAL">Global</option>
            {options}
          </select>
        </label>
        {!stories && (
          <label>
            Source status
            <select
              value={state}
              onChange={(e) => {
                status(e.target.value);
                cursor("");
              }}
            >
              <option value="">All statuses</option>
              {["Active", "Pending", "Suspended", "Rejected"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error ? (
        <p role="alert">Unable to load news. Check access and schema v20.</p>
      ) : !page ? (
        <p>Loading…</p>
      ) : !page.rows.length ? (
        <p>No matching {stories ? "news items" : "sources"}.</p>
      ) : (
        page.rows.map((r) => {
          const extra = { id: r.id, state: r.state };
          return (
            <article key={r.id}>
              <small>
                {r.country} · {stories ? r.name : r.kind} · {r.state}
              </small>
              <h3 dir="auto">{r.title || r.name}</h3>
              <small>
                {r.language !== "-" && r.language}{" "}
                {r.rights && r.rights !== "-" && " · " + r.rights}
              </small>
              {stories && r.summary !== "-" && <p dir="auto">{r.summary}</p>}
              <a href={r.url} target="_blank" rel="noreferrer nofollow">
                {r.url}
              </a>
              {r.publisherUrl && (
                <small>
                  Reported publisher or article origin · {r.publisherUrl}
                </small>
              )}
              {r.origin && (
                <small>
                  {stories ? "Collected from" : "Discovered via"} · {r.origin}
                </small>
              )}
              {stories ? (
                <>
                  <p>
                    Published {when(r.published)} · Retrieved {when(r.seen)}
                  </p>
                  <details>
                    <summary>Record fingerprint</summary>
                    {r.digest}
                  </details>
                  {review && r.publication && (
                    <Release
                      publication={r.publication}
                      id={r.id}
                      kind="Headline"
                      eligible={r.state === "Active"}
                      details={{ digest: r.digest }}
                      save={save}
                    />
                  )}
                  {r.state !== "Active" ? (
                    <p>Analysis withheld while this source is inactive.</p>
                  ) : r.analysis ? (
                    <NewsAnalysis job={r.analysis} />
                  ) : admin && ai ? (
                    <Form
                      op="director"
                      run={save}
                      extra={{
                        action: "newsAnalyse",
                        id: r.id,
                        digest: r.digest,
                      }}
                      label="Queue AI analysis"
                    >
                      <label>
                        <input required type="checkbox" name="consent" /> I
                        confirmed that the provider may process this headline
                        and excerpt. AI charges may apply.
                      </label>
                    </Form>
                  ) : (
                    <small>
                      {ai
                        ? "No analysis queued."
                        : "News AI is inactive or paused."}
                    </small>
                  )}
                </>
              ) : (
                <>
                  <p>
                    {r.format !== "-" && r.format + " · "}
                    {r.result}
                  </p>
                  {r.checked !== "-" && (
                    <small>Last attempt {when(r.checked)}</small>
                  )}
                  {r.state === "Active" && (
                    <small>Next check {when(r.wake)}</small>
                  )}
                  {admin && r.state !== "Rejected" && (
                    <>
                      {r.state !== "Active" && (
                        <Form
                          run={save}
                          op="director"
                          extra={{ ...extra, action: "newsApprove" }}
                          label="Approve collection"
                        >
                          <Rights />
                          <label>
                            <input required name="consent" type="checkbox" /> I
                            checked the publisher, scope and collection rights.
                          </label>
                        </Form>
                      )}
                      {r.state !== "Suspended" && (
                        <button
                          className="plain"
                          onClick={() =>
                            save({
                              ...extra,
                              op: "director",
                              action:
                                r.state === "Active"
                                  ? "newsSuspend"
                                  : "newsReject",
                            })
                          }
                        >
                          {r.state === "Active"
                            ? "Suspend collection"
                            : "Reject source"}
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
            </article>
          );
        })
      )}
      <div className="buttons">
        {after && (
          <button className="plain" onClick={() => cursor("")}>
            First page
          </button>
        )}
        {page?.next && (
          <button className="plain" onClick={() => cursor(page.next!)}>
            Next page
          </button>
        )}
      </div>
    </section>
  );
}
