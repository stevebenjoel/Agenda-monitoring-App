import Brand from "../../../src/Brand";
import { CitizenBar, language, words } from "../../../src/citizen";
import { resultURL } from "../../../src/interpretation";
import "../../../src/citizen.css";
const Retrieval = lazy(() => import("../../../src/Retrieval"));
const Interpret = lazy(() => import("../../../src/Interpret"));
const AlignmentMatrix = lazy(() => import("../../../src/AlignmentMatrix"));
import { IndicatorDirectory } from "../../../src/IndicatorDirectory";

import {
  useRef,
  useState,
  useEffect,
  lazy,
  Suspense,
  type ReactNode,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Menu,
  X,
  Landmark,
  Bookmark,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { countries, regions, metrics, nameOf } from "../../../src/atlasData";
import { useResource, type Catalog } from "../../../src/registryClient";
import {
  analyze,
  describe,
  display,
  preferredYear,
  scaleFor,
  type Series,
} from "../../../src/indicatorAnalysis";
import fixtures from "../../../src/portfolio.json";
import framework from "../../../src/publicFramework.json";
import { FrameworkView } from "../../../src/Framework";
import "../../../src/style.css";
import "../../../src/portal.css";
const Registry = lazy(() => import("../../../src/Registry"));
const Help = lazy(() => import("../../../src/Help"));
const IndicatorAtlas = lazy(() => import("../../../src/IndicatorAtlas"));
const Atlas = lazy(() => import("../../../src/Atlas"));
const sandbox = import.meta.env.DEV || import.meta.env.MODE === "sandbox";
const directory: typeof fixtures = sandbox
  ? fixtures
  : { entries: [], title: "", published: "" };
const Workspace = sandbox ? lazy(() => import("../../../src/main")) : null;
const Dashboard = lazy(() => import("../../../apps/admin/src/Dashboard"));
const HostedImpact = lazy(() => import("../../../src/HostedImpact"));
const HostedAwards = lazy(() => import("../../../src/HostedAwards"));
const Dispatches = lazy(() => import("../../../src/Dispatches"));
const PublicIntel = lazy(() => import("../../../src/PublicIntel"));
const Inbox = lazy(() => import("../../../src/Inbox"));
const Developer = lazy(() => import("../../../src/Developer"));
const Billing = lazy(() => import("../../../src/Billing"));
const Publications = lazy(() => import("../../../src/Publications"));
const Press = lazy(() => import("../../../src/Press"));
const Hall = lazy(() => import("../../../src/Hall"));
const Recognition = lazy(() =>
  import("../../../src/Hall").then((m) => ({ default: m.Recognition })),
);
const path = location.pathname.replace(/\/+$/, "") || "/";
const [section, slug] = path.slice(1).split("/");
const callback = path === "/auth/verify" || path === "/auth/reset";
function readLink() {
  if (!callback) return null;
  const params = new URLSearchParams(location.search);
  history.replaceState(null, "", path);
  const userId = params.get("userId"),
    secret = params.get("secret");
  return userId &&
    secret &&
    params.getAll("userId").length === 1 &&
    params.getAll("secret").length === 1
    ? { userId, secret }
    : null;
}
const emailLink = readLink();
const legacy =
  path === "/" &&
  ["#atlas", "#reports", "#ask", "#impact", "#awards"].includes(location.hash);
const consoleRoute = legacy || path === "/admin/research";
import { Participation, Context } from "../../../src/Participation";
type Registration={id:string;title:string;stage:string;date:string;summary:string;source:string};
export type PublicItem = (typeof directory.entries)[number] & {
  alias?: string;
  represented?: boolean;
  bulletinOnly?: boolean;
  registration?:Registration;
  timeline?:Registration[];
  bulletins?: {
    id: string;
    title: string;
    period: number;
    text: string;
    reference: string;
  }[];
  metric?: string;
  year?: number;
  evidence?: {
    year: number;
    stage: string;
    role: string;
    published: string;
    publisher: string;
    url: string;
    locator: string;
    digest: string;
    released: string;
  }[];
};
export type RequestItem = {
  resolution?: string;
  analysis?: {
    state: string;
    model: string;
    alignment?: string;
    theme?: string;
    sentiment?: string;
    check?: string;
  };
  indicator?: {
    actual: number;
    unit: string;
    period: string;
    field: string;
    baseline: number;
    target: number;
  };
  decision?: {
    stage: string;
    note: string;
    proposer: string;
    proposal?: {
      primary: string;
      secondary: string;
      reason: string;
      previous: number;
      reading: { actual: number; unit: string };
    };
  };
  target?: string;
  targetName?: string;
  category?: string;
  reference?: string;
  method?: string;
  capacity?: string;
  applicantEmail?: string;
  institution?: string;
  id: string;
  org: string;
  kind: string;
  body: string;
  state: string;
  reason?: string;
  at: number;
  name?: string;
  account?: string;
  attached?: boolean;
};
export type Member = {
  id: string;
  email: string;
  name: string;
  role: string;
  disabled: boolean;
  removal: boolean;
};
export type Me = Member & {
  applications?:{id:string;title:string;state:string}[];
  unread?: number;
  verified?: boolean;
  mfa?: boolean;
  permissions: string[];
  locale: string;
  country: string;
  updates: boolean;
  requests: RequestItem[];
  saved: string[];
};
type Site = {
  staffSite?:boolean;
  registerEnabled?:boolean;
  records?: PublicItem[];
  assistance?: boolean;
  backend?: string;
  me: Me | null;
  setup: boolean;
  languages: string[];
  updates: { org: string; body: string; decided: number }[];
};
export type Run = (
  body: Record<string, unknown>,
  url?: string,
) => Promise<boolean>;
import {PublicRegister} from "../../../src/PublicRegister";
export async function api(url: string, body?: object, signal?: AbortSignal) {
  const res = await fetch(
    "/api/" + url,
    body
      ? {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(url==="admin/desk"?{...body,op:"desk"}:body),
        }
      : { cache: "no-store", signal },
  );
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Account services unavailable.");
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Request failed. Please try again.");
  return data;
}
export function Form({
  run,
  op,
  children,
  label,
  extra = {},
  url,
}: {
  run: Run;
  op: string;
  children?: ReactNode;
  label: string;
  extra?: object;
  url?: string;
}) {
  return (
    <form
      onSubmit={async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const el = e.currentTarget;
        const f = Object.fromEntries(new FormData(el));
        if (
          await run(
            { ...f, op, ...extra, consent: !!f.consent, updates: !!f.updates },
            url,
          )
        )
          el.reset();
      }}
    >
      {children}
      <button className="solid">
        {label}
        <ArrowRight size={16} />
      </button>
    </form>
  );
}
const swatches = ["#305b52", "#3f8171", "#65ab8f", "#9ed3ad", "#f1cc7e"];
function Home({ hosted }: { hosted: boolean }) {
  const [selected, choose] = useState(
    countries.find((c) => c.code === localStorage.getItem("monitor-place"))
      ?.code ?? "NGA",
  );
  const c = countries.find((c) => c.code === selected)!;
  const catalog = useResource<Catalog>("/api/registry");
  const [series, setSeries] = useState("EG.ELC.ACCS.ZS");
  const metric = catalog?.series.find((m) => m.code === series);
  const data = useResource<Series>("/api/registry/" + series);
  const mapYear = preferredYear(
    data?.values ?? {},
    new Date().getUTCFullYear(),
  );
  const base = Math.max(2000, mapYear - 5);
  const style = describe(metric ?? metrics[0], data?.unit ?? "");
  const model = analyze(
    countries,
    data?.values ?? {},
    mapYear,
    base,
    style.direction,
    style.relative,
  );
  const levels = new Map(model.rows.map((r) => [r.member.code, r.level]));
  const range = scaleFor(
    model.ranked.map((r) => r.level!),
    style.suffix,
  );
  const countryHref = (id: string) =>
    "/countries/" + id + "?series=" + series + "&year=" + mapYear;
  const read = (id: string) =>
    data
      ? display(levels.get(id) ?? null, style.suffix)
      : data === null
        ? "Unavailable"
        : "Loading…";
  return (
    <>
      <div className="land">
        <div className="intro">
          <div className="eyebrow">Continental observatory</div>
          <h1>
            Tracking Africa’s <i>progress.</i>
          </h1>
          <p>
            Explore development indicators across {countries.length} African
            Union members and see how they connect to Agenda 2063.
          </p>
          <div className="buttons">
            <a
              className="gold"
              href={"/countries?series=" + series + "&country=" + selected}
            >
              Explore the atlas <ArrowRight size={18} />
            </a>
            {data && (
              <a href={resultURL(data, selected, mapYear, base)}>
                {words[language()][5]} →
              </a>
            )}
            <a href="/ask">
              Ask Agenda 2063 AI <ArrowUpRight size={16} />
            </a>
          </div>
          {catalog && (
            <label className="coverChoice">
              Map indicator
              <select
                value={series}
                onChange={(e) => setSeries(e.target.value)}
              >
                {catalog.series.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name} · {m.code}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="covermap">
          <svg
            viewBox="0 0 770 624"
            aria-label={
              (metric?.name ?? series) +
              " by country. Use the country selector below for keyboard navigation."
            }
          >
            {countries.map((k) => {
              const v = range.scale(levels.get(k.code) ?? null);
              return (
                <a
                  key={k.code}
                  tabIndex={-1}
                  href={countryHref(k.code)}
                  onMouseEnter={() => choose(k.code)}
                >
                  <title>
                    {k.name} · {read(k.code)}
                  </title>
                  <path
                    d={k.path}
                    fill={
                      v === null
                        ? "#7f9390"
                        : swatches[Math.min(4, Math.floor(v / 20))]
                    }
                    stroke="#0b3d34"
                    strokeWidth="1.6"
                  />
                </a>
              );
            })}
            <circle
              cx={c.x}
              cy={c.y}
              r="16"
              fill="#fff7"
              pointerEvents="none"
            />
            <circle
              cx={c.x}
              cy={c.y}
              r="7"
              stroke="white"
              fill="#103f37"
              strokeWidth="3"
              pointerEvents="none"
            />
          </svg>
          <div className="mapkey">
            <b>
              {style.relative ? "Change since " + base : series} · {mapYear}
            </b>
            <div>
              {swatches.map((color) => (
                <span key={color} style={{ background: color }} />
              ))}
            </div>
            <small>Low to high · Grey means no data</small>
          </div>
          <div className="pin">
            <select
              aria-label="Select country"
              value={selected}
              onChange={(e) => choose(e.target.value)}
            >
              {countries.map((k) => (
                <option value={k.code} key={k.code}>
                  {k.name}
                </option>
              ))}
            </select>
            <a href={countryHref(selected)}>
              {read(selected)}
              <ArrowUpRight size={17} />
            </a>
          </div>
        </div>
      </div>
      <div className="sectionline">
        <div>
          <h2>Continental indicators</h2>
          <a href="/indicators">
            Explore all development indicators <ArrowRight size={16} />
          </a>
        </div>
        <div className="buttons">
          <a href="/intelligence">
            Continental dashboard <ArrowRight size={16} />
          </a>
          <a href="/rankings">
            Country rankings <ArrowRight size={16} />
          </a>
          <a href="/compare">
            Compare countries <ArrowRight size={16} />
          </a>
        </div>
      </div>
      {catalog ? (
        <IndicatorDirectory series={catalog.series} />
      ) : (
        <p role="status">
          {catalog === null
            ? "Indicator catalogue unavailable. Reload to retry."
            : "Loading indicators…"}
        </p>
      )}
      <div className="sectionline">
        <h2>Explore the monitor</h2>
      </div>
      <div className="cards">
        {[
          [
            "institutions",
            "Institution directory",
            hosted
              ? "Explore released institutional profiles, projects and original evidence."
              : "Explore sample institutions and the initiatives they support.",
          ],
          [
            "framework",
            "Agenda 2063 goals",
            "Read the seven aspirations and their twenty goals.",
          ],
          [
            "awards",
            "Annual awards",
            "See how evidence, independent judging and public votes inform recognition.",
          ],
        ].map(([url, t, b]) => (
          <a key={url} href={"/" + url} className="portalCard">
            <h3>{t} ↗</h3>
            <p>{b}</p>
          </a>
        ))}
      </div>
    </>
  );
}
function Directory({
  projects = false,
  records,
}: {
  projects?: boolean;
  records?: PublicItem[];
}) {
  const list: PublicItem[] =
    records?.filter((r) => !projects || !r.bulletinOnly) ?? directory.entries;
  const [q, set] = useState(""),
    [type, filter] = useState(""),
    [region, group] = useState(""),
    [sector, focus] = useState("");
  const filtered = list.filter(
    (x) =>
      (!region ||
        countries.find((c) => c.code === x.country)?.region === region) &&
      (!type || x.type === type) &&
      (!sector || x.topic === sector) &&
      [x.name, x.project, nameOf(x.country), x.topic]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const rows = projects
    ? filtered
    : [...new Map(filtered.map((x) => [x.id, x])).values()];
  return (
    <>
      <div className="filters">
        <input
          type="search"
          aria-label="Search directory"
          placeholder="Institution, initiative or country"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <select
          aria-label="Institution type"
          value={type}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All types</option>
          {[...new Set(list.map((x) => x.type))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label="Region"
          value={region}
          onChange={(e) => group(e.target.value)}
        >
          <option value="">All regions</option>
          {regions.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label="Sector"
          value={sector}
          onChange={(e) => focus(e.target.value)}
        >
          <option value="">All sectors</option>
          {[...new Set(list.map((x) => x.topic))].map((topic) => (
            <option key={topic}>{topic}</option>
          ))}
        </select>
      </div>
      <p>
        {rows.length} results ·{" "}
        {!sandbox || records
          ? "Public evidence reviewed for release"
          : "Fictional records for demonstration only"}
      </p>
      <div className="cards">
        {records && rows.length === 0 && (
          <p role="status">
            {list.length
              ? "No matches. Clear the directory filters."
              : "No records have cleared the public release checks here yet. This does not establish that no projects exist."}
          </p>
        )}
        {rows.map((x) => (
          <a
            className="portalCard"
            key={x.projectId ?? x.id}
            href={
              projects ? "/projects/" + x.projectId : "/institutions/" + x.id
            }
          >
            <div className="lineup">
              <Landmark size={20} />
              {nameOf(x.country)}
              <ArrowUpRight size={18} />
            </div>
            <h3>{projects ? x.project : x.name}</h3>
            {x.represented && <small>Verified representative</small>}
            <p>
              {x.type} · {x.topic}
            </p>
            <small>
              {projects ? x.name : x.project} · {x.stage}
            </small>
          </a>
        ))}
      </div>
      {!rows.length && (
        <p>
          {!list.length
            ? "No records have been released yet."
            : "Try removing a filter or changing your search."}
        </p>
      )}
    </>
  );
}
function Profile({
  item: x,
  site,
  run,
  project,
}: {
  item: PublicItem;
  site: Site;
  run: Run;
  project: boolean;
}) {
  const u = site.me,
    requests = u?.requests.filter((v) => v.org === x.id) ?? [],
    owner = requests.some((t) => t.kind === "Claim" && t.state === "Approved"),
    pending = requests.some((t) => t.kind === "Claim" && t.state === "Pending"),
    saved = u?.saved.includes(x.id),
    edits = site.updates.filter((t) => t.org === x.id);
  return (
    <div className="columns">
      <section className="portalCard">
        <div className="eyebrow">
          {!sandbox || x.registration || x.evidence || x.bulletinOnly
            ? "Published institutional record"
            : "Fictional directory record"}
        </div>
        <h2>{x.name}</h2>
        {!project && x.alias && <Recognition org={x.alias} />}
        {x.represented && (
          <p>
            <strong>Verified representative</strong> · Authority checked by an
            independent reviewer. This does not certify performance.
          </p>
        )}
        <p>
          {x.type} · <a href={"/countries/" + x.country}>{nameOf(x.country)}</a>{" "}
          · {x.registry}
        </p>
        {edits.length > 0 && <p>{edits.at(-1)?.body}</p>}
        {!project &&
          x.bulletins?.map((b) => (
            <article key={b.id}>
              <h3>
                {b.title} · {b.period}
              </h3>
              <p>{b.text}</p>
              <a href={b.reference} rel="noreferrer" target="_blank">
                Source ↗
              </a>{" "}
              · Bulletin {b.id.slice(0, 6)}
            </article>
          ))}
        {x.registration ? <>
          <p>{x.registration.summary}</p>
          <a href={x.registration.source} target="_blank" rel="noreferrer">Institution source</a>
          {site.records?.filter(i=>i.id===x.id&&i.timeline&&(!project||i.projectId===x.projectId)).map(i=><article key={i.projectId}>
            <h3><a href={project?"/institutions/"+i.id:"/projects/"+i.projectId}>{i.project}</a></h3>
            <h4>Implementation history</h4>
            {i.timeline?.map(e=><details key={e.id}><summary>{e.date} / {e.stage} / {e.title}</summary><p>{e.summary}</p><a href={e.source} target="_blank" rel="noreferrer">View source</a></details>)}
          </article>)}
        </> : x.bulletinOnly ? null : x.evidence ? (
          <>
            {site.records
              ?.filter(
                (i) =>
                  i.id === x.id && (!project || i.projectId === x.projectId),
              )
              .map((i) => (
                <article key={i.projectId}>
                  <h3>
                    <a
                      href={
                        project
                          ? "/institutions/" + i.id
                          : "/projects/" + i.projectId
                      }
                    >
                      {project ? i.name : i.project} ↗
                    </a>
                  </h3>
                  <p>
                    {i.topic} · {i.role} · {i.stage} · {i.year}
                  </p>
                  <h3>Evidence timeline</h3>
                  {i.evidence?.map((e) => (
                    <details key={e.digest}>
                      <summary>
                        {e.year} · {e.publisher} · {e.stage}
                      </summary>
                      <p>
                        {e.role} ·{" "}
                        <a target="_blank" rel="noreferrer" href={e.url}>
                          {e.locator} ↗
                        </a>
                      </p>
                      <small>
                        Published {e.published} · Released{" "}
                        {e.released.slice(0, 10)} · SHA-256 {e.digest}
                      </small>
                    </details>
                  ))}
                  <a
                    href={
                      "/intelligence?country=" +
                      i.country +
                      "&metric=" +
                      i.metric +
                      "&year=" +
                      i.year
                    }
                  >
                    View national context ·{" "}
                    {i.year && i.year >= 2015 && i.year <= 2024 ? i.year : 2024}{" "}
                    →
                  </a>
                </article>
              ))}
            <p>
              Reported activities alone do not establish impact. National trends
              cannot be attributed to an individual project.
            </p>
          </>
        ) : (
          <>
            <h3>Development initiative</h3>
            <p>
              <a
                href={
                  project ? "/institutions/" + x.id : "/projects/" + x.projectId
                }
              >
                {project ? x.name : x.project} ↗
              </a>{" "}
              · {x.role}
            </p>
            <p>
              {x.topic} · {x.stage}
            </p>
            <h3>Evidence timeline</h3>
            <p>
              {directory.published} · {directory.title}
            </p>
            <p>
              The directory reports this stage. Its entry alone cannot establish
              outcomes or award eligibility.
            </p>
          </>
        )}
        {edits
          .slice()
          .reverse()
          .map((t, i) => (
            <p key={i}>
              {new Date(t.decided).toLocaleDateString()} · Reviewed profile
              revision
              <br />
              {t.body}
            </p>
          ))}
        <a href="/methodology">How evidence is assessed →</a>
      </section>
      <section className="portalCard">
        <h2>{owner ? "Representative tools" : "Profile participation"}</h2>
        {!u ? (
          <>
            <p>
              Sign in to save this institution, request a correction or
              establish representation.
            </p>
            <a
              className="solid"
              href={"/login?return=" + encodeURIComponent(path)}
            >
              Sign in
            </a>
          </>
        ) : (
          <>
            <button
              className="plain"
              onClick={() => run({ op: "save", org: x.id, saved: !saved })}
            >
              <Bookmark size={16} />
              {saved ? "Remove from saved" : "Save institution"}
            </button>
            {site.backend === "appwrite" && (x.registration || x.evidence || x.bulletinOnly) ? (
              u.verified ? (
                <Participation
                  item={x}
                  records={site.records ?? []}
                  requests={requests}
                  run={run}
                  project={project}
                />
              ) : (
                <p>
                  <a href="/account">Verify your email to participate →</a>
                </p>
              )
            ) : (
              <>
                {pending ? (
                  <p>Claim awaiting review.</p>
                ) : (
                  <Form
                    run={run}
                    op={owner ? "profile" : "claim"}
                    label={
                      owner ? "Submit for review" : "Request representation"
                    }
                    extra={{ org: x.id }}
                  >
                    <label>
                      {owner
                        ? "Proposed public description"
                        : !sandbox || x.evidence
                          ? "Describe your affiliation"
                          : "Describe your fictional affiliation"}
                      <textarea
                        name="body"
                        minLength={12}
                        maxLength={800}
                        required
                      />
                    </label>
                    {site.backend === "appwrite" && (
                      <label>
                        Private supporting evidence · optional UTF-8 text up to
                        8 KiB
                        <input
                          type="file"
                          name="attachment"
                          accept=".txt,text/plain"
                        />
                      </label>
                    )}
                    <small>
                      Use test data only. An independent reviewer must approve
                      changes.
                    </small>
                  </Form>
                )}
                <details>
                  <summary>Request a correction</summary>
                  <Form
                    run={run}
                    op="correction"
                    extra={{ org: x.id }}
                    label="Send correction"
                  >
                    <label>
                      Evidence and proposed correction
                      <textarea
                        name="body"
                        required
                        minLength={12}
                        maxLength={800}
                      />
                    </label>
                  </Form>
                </details>
                <a href="/account">View request history →</a>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function Login({
  site,
  run,
  register,
}: {
  site: Site;
  run: Run;
  register: boolean;
}) {
  const back = location.search;
  return (
    <section className="portalCard compact">
      <h2>
        {register
          ? site.backend
            ? "Create an account"
            : "Create a local account"
          : site.staffSite ? "Administration sign in" : "Sign in"}
      </h2>
      {!sandbox || site.backend ? (
        <p>Use your email address for verification and account recovery.</p>
      ) : (
        <p>
          Local testing only. Use a fictional address and a unique test
          password. Email delivery is disabled.
        </p>
      )}
      {site.backend && (
        <>
          {new URLSearchParams(location.search).get("google") === "failed" && (
            <p role="alert">
              Google sign-in could not be completed. Please try again.
            </p>
          )}
          <a className="plain googleEntry" href={"/auth/google" + back}>
            <span aria-hidden="true">G</span>
            Continue with Google
          </a>
          <p>
            By continuing with Google, you agree to the{" "}
            <a href="/privacy">data policy</a>.
          </p>
        </>
      )}
      <Form
        op={register ? "register" : "login"}
        run={run}
        label={register ? "Create account" : "Sign in"}
      >
        {register && (
          <label>
            Display name
            <input
              name="name"
              autoComplete="nickname"
              required
              minLength={2}
              maxLength={60}
            />
          </label>
        )}
        <label>
          {site.backend ? "Email" : "Test email"}
          <input name="email" type="email" required autoComplete="username" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete={register ? "new-password" : "current-password"}
          />
        </label>
        {register && (
          <>
            <small>Use at least 12 characters.</small>
            {site.setup && (
              <details>
                <summary>First administrator setup</summary>
                <label>
                  One-time code
                  <input type="password" name="code" autoComplete="off" />
                </label>
                <small>
                  Only for the local operator. Find the code in
                  .local/administrator-code.txt in the project folder.
                </small>
              </details>
            )}
            <label>
              <input required type="checkbox" name="consent" />I agree to the{" "}
              <a href="/privacy">data policy</a>.
            </label>
          </>
        )}
      </Form>
      {(register || !site.staffSite) && (
        <a href={(register ? "/login" : "/register") + back}>
          {register ? "Already registered? Sign in" : "Create an account"}
        </a>
      )}
      {!register && site.backend && (
        <details>
          <summary>Forgot your password?</summary>
          <Form op="recover" label="Request reset link" run={run}>
            <label>
              Recovery email
              <input type="email" name="email" required />
            </label>
          </Form>
        </details>
      )}
    </section>
  );
}
function Representation({
  me,
  run,
  list,
}: {
  me: Me;
  run: Run;
  list: PublicItem[];
}) {
  const approved = me.requests.filter(
    (t) => t.kind === "Claim" && t.state === "Approved",
  );
  const pending = me.requests.filter((t) => t.state === "Pending");
  return (
    <>
      <div className="buttons">
        <a className="solid" href="/institutions">
          Find a profile to claim
        </a>
        <a href="/account">Account history →</a>
      </div>
      <div className="columns">
        <section className="portalCard">
          <h2>Represented institutions</h2>
          {!approved.length && (
            <p>
              Once a reviewer approves your claim, the institution will appear
              here.
            </p>
          )}
          {approved.map((t) => {
            const org = list.find((o) => o.id === t.org);
            if (!org) return <p key={t.id}>Profile currently unavailable.</p>;
            return (
              <div className="portalEvent" key={t.id}>
                <h3>{org.name}</h3>
                <p>
                  {org.type} · {nameOf(org.country)}
                </p>
                {!org.bulletinOnly && (
                  <a href={"/projects/" + org.projectId}>
                    {org.project} · {org.stage} ↗
                  </a>
                )}
                <p>
                  <a href={"/institutions/" + org.id}>
                    Review or update profile →
                  </a>
                </p>
                <small>
                  {t.method ? "Verified representative" : "Approved claim"} ·{" "}
                  {t.reason}
                </small>
              </div>
            );
          })}
        </section>
        <section className="portalCard">
          <h2>Awaiting review</h2>
          {!pending.length && (
            <p>All submitted requests have received a decision.</p>
          )}
          {pending.map((t) => (
            <div className="portalEvent" key={t.id}>
              <b>
                {list.find((o) => o.id === t.org)?.name} · {t.kind}
              </b>
              <p>{t.body}</p>
              <small>Submitted {new Date(t.at).toLocaleString()}</small>
              <button
                className="plain"
                onClick={() => run({ op: "withdraw", id: t.id })}
              >
                Withdraw request
              </button>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
function Account({ me: u, site, run }: { me: Me; site: Site; run: Run }) {
  const list = site.records ?? directory.entries;
  return (
    <div className="columns">
      <section className="portalCard">
        <h2>{u.name}</h2>
        <p>
          {u.email} · {u.role} ·{" "}
          {site.backend ? "Appwrite account" : "Local account"}
        </p>
        {site.backend && u.verified && (
          <p>
            <a className="plain" href="/account/notifications">
              Notifications &amp; subscriptions · {u.unread ?? 0} unread
            </a>{" "}
            <a className="plain" href="/account/developer">
              Developer portal
            </a>{" "}
            <a className="plain" href="/account/billing">
              Plans &amp; billing
            </a>{" "}
            <a href="/participate">
              Share project evidence or answer a questionnaire →
            </a>
          </p>
        )}
        {site.registerEnabled&&u.verified&&<details>
          <summary>Apply to register an institution</summary>
          {u.applications?.map(a=><p key={a.id}>{a.title} · {a.state}</p>)}
          <Form op="applyInstitution" run={run} label="Submit application">
          <label>Registered name<input name="title" required maxLength={160}/></label>
          <label>Registration reference<input name="reference" required maxLength={48}/></label>
          <label>Country<select name="country" required><option value="">Select country</option>{countries.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
          <label>Institution category<input name="stage" maxLength={32} required/></label>
          <label>Official evidence URL<input name="source" type="url" required/></label>
          <label>Public summary<textarea name="summary" minLength={10} maxLength={2400} required/></label>
          <label><input type="checkbox" name="consent" required/> I may submit these details for review and possible publication. This does not grant representative access.</label>
          </Form>
        </details>}
        {site.backend && !u.mfa && (
          <details>
            <summary>Enable two-step sign-in</summary>
            <p>
              Staff access requires a second factor. Enabling email codes signs
              you out of all sessions.
            </p>
            <button className="plain" onClick={() => run({ op: "enableMfa" })}>
              Enable email codes and sign out
            </button>
          </details>
        )}
        {site.backend && u.mfa && <p>Two-step sign-in enabled</p>}
        {u.permissions.length > 0 && (
          <a href="/admin" className="plain">
            Open dashboard →
          </a>
        )}
        <Form op="preferences" label="Save preferences" run={run}>
          <label>
            Display name
            <input
              required
              name="name"
              defaultValue={u.name}
              minLength={2}
              maxLength={60}
            />
          </label>
          <label>
            Preferred language
            <select name="locale" defaultValue={u.locale}>
              {site.languages.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            Country (optional)
            <select name="country" defaultValue={u.country}>
              <option value="">Keep private</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {!site.backend && (
            <label>
              <input
                name="updates"
                type="checkbox"
                defaultChecked={u.updates}
              />
              Research updates when email becomes available
            </label>
          )}
        </Form>
        <details>
          <summary>Change password</summary>
          <Form
            run={run}
            op="password"
            label={
              site.backend
                ? "Change password and sign out everywhere"
                : "Change password and close other sessions"
            }
          >
            <label>
              Current password
              <input
                type="password"
                name="current"
                autoComplete="current-password"
                required
              />
            </label>
            <label>
              New password
              <input
                type="password"
                name="password"
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                required
              />
            </label>
          </Form>
        </details>
        <details>
          <summary>Account deletion</summary>
          <p>
            Requests are recorded for administrator review. Records remain until
            removal is completed. If you have a test subscription, cancel
            renewal in <a href="/account/billing">Plans &amp; billing</a> before
            requesting deletion. A deletion request does not cancel billing.
          </p>
          <button
            className="plain"
            onClick={() => run({ op: "removal", request: !u.removal })}
          >
            {u.removal ? "Cancel deletion request" : "Request deletion"}
          </button>
        </details>
        <button className="solid" onClick={() => run({ op: "logout" })}>
          Sign out
        </button>
      </section>
      <div className="stack">
        <section className="portalCard">
          <h2>Saved institutions</h2>
          {!u.saved.length && (
            <p>Save institutions from the directory to follow them here.</p>
          )}
          {u.saved.map((id) => (
            <p key={id}>
              <a href={"/institutions/" + id}>
                {list.find((x) => x.id === id)?.name ?? "Unavailable profile"}
              </a>
            </p>
          ))}
          <a href="/institutions">Browse institutions →</a>
        </section>
        <section className="portalCard">
          <h2>Representation and requests</h2>
          <p>
            <a href="/institution/dashboard">Manage institutions →</a>
          </p>
          {!u.requests.length && (
            <p>
              Open an institution’s profile to request representation or a
              correction.
            </p>
          )}
          {u.requests.map((t) => (
            <details key={t.id}>
              <summary>
                {list.find((x) => x.id === t.org)?.name} · {t.kind} · {t.state}
              </summary>
              <p>{t.body}</p>
              <Context item={t} />
              {t.resolution && <p>Review outcome · {t.resolution}</p>}
              <p>{t.reason}</p>
              {site.backend === "appwrite" &&
                t.kind === "Claim" &&
                t.state === "Approved" && (
                  <button
                    className="plain"
                    onClick={() => {
                      if (
                        confirm(
                          "End representation and cancel pending official submissions?",
                        )
                      )
                        void run({ op: "withdraw", id: t.id });
                    }}
                  >
                    Release representation
                  </button>
                )}
              {t.attached && (
                <p>
                  <a href={"/api/attachment/" + t.id}>
                    Download private attachment
                  </a>
                </p>
              )}
              <a href={"/institutions/" + t.org}>Open profile →</a>
            </details>
          ))}
        </section>
      </div>
    </div>
  );
}
const topics: Record<string, [string, string, string]> = {
  accessibility: [
    "Accessibility",
    "Press Tab to reach Skip to main content. On small screens, open the menu with Enter and close it with Escape. Use Tab to move between map countries and Enter or Space to select one. The country selector provides a shorter route.",
    "Use the atlas tables for exact values. Ask Agenda 2063 includes written answers and optional speech controls where supported. The site follows your device’s reduced motion preference. Accessibility testing is ongoing.",
  ],
  methodology: [
    "Methodology",
    "The atlas shows World Bank and United Nations observations in the units specified for each series. Continental summaries are unweighted medians across members with observations. Missing values stay unreported. Compare the same reporting countries when measuring change. The monitor ranks comparable observations within a year by the direction assigned to each series. Youth literacy parity uses distance from 1. Descriptive indicators have no rank or target gap.",
    "Institutional impact assessments require reviewed evidence across outcomes, alignment, inclusion, sustainability, transparency and scalability. Public votes never change an impact score.",
  ],
  awards: [
    "Annual awards",
    "The proposed 2027 cycle combines evidence-based impact (60%), independent jury review (25%) and normalized public voting (15%). All dates and weights await approval.",
    "The proposed schedule places voting in October, review and appeals in November, and recognition in December. No public ballot or results have been released.",
  ],
  about: [
    "About the monitor",
    "Agenda 2063 Monitor is an independent development intelligence project. It has no official African Union mandate. Framework summaries link to African Union publications.",
    "The atlas uses bundled observations and published updates when available. Hosted profiles show evidence cleared for publication. When hosted records are unavailable the directory stays empty.",
  ],
  privacy: [
    "Privacy and access",
    "In the local sandbox, test accounts and profile requests stay on this computer. In Appwrite mode, the configured Appwrite project processes account data, email verification, sessions, preferences and private supporting files. The sign-in cookie lasts up to eight hours. Your private inbox stores updates and scheduled reports. Optional emails share your verified address and reminders or selected reports with the configured email provider. Manage consent in Notifications.",
    "Authorized reviewers can read submissions. Approved descriptions appear in the public directory. Keep sensitive information out of submissions. Ask keeps question text in this tab. Optional AI requests save the selected places, indicators, language and years with your account and send statistical data to the model provider. Optional test checkout sends your email and order reference to Stripe. We retain subscription terms, payment references and invoice status. Stripe handles card details. You can request deletion from your account.",
  ],
  participate: [
    "Participate",
    "When sign-in is enabled, create an account to save institutions and propose corrections. Authorized representatives can submit profile updates for independent review.",
    "Public ballots remain closed. Private text attachments are available for profile requests in Appwrite mode.",
  ],
};
const nav = [
  ["/", "Overview"],
  ["/countries", "Africa atlas"],
  ["/indicators", "Indicators"],
  ["/interpret", "Interpret Results"],
  ["/intelligence", "Intelligence"],
  ["/library", "Library"],
  ["/institutions", "Institutions"],
  ["/framework", "Framework"],
  ["/awards", "Awards"],
  ["/ask", "Ask AI"],
  ["/faq", "Help"],
];
function AtlasArchive({
  initial,
  metric,
}: {
  initial?: string;
  metric: number;
}) {
  const [open, set] = useState(false);
  return open ? (
    <Atlas initial={initial} initialMetric={metric} />
  ) : (
    <button className="plain" onClick={() => set(true)}>
      Load comparison archive
    </button>
  );
}
export default function Portal({ staffApp = false }: { staffApp?: boolean }) {
  const [site, set] = useState<Site>({
      staffSite: staffApp,
      records: [],
      me: null,
      setup: false,
      languages: [],
      updates: [],
    }),
    [ready, show] = useState(false),
    [offline, down] = useState(false),
    [challenge, setChallenge] = useState(() => {
      const value = new URLSearchParams(location.search).get("challenge") || "";
      return /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(value) ? value : "";
    }),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [error, fail] = useState(""),
    [open, menu] = useState(false),
    [revision, bump] = useState(0);
  const toggle = useRef<HTMLButtonElement>(null);
  const me = site.me;
  const protectedRoute =
    consoleRoute ||
    callback ||
    ["account", "admin", "institution", "review"].includes(section);
  const list: PublicItem[] = site.records ?? directory.entries;
  const item = list.find((x) =>
    section === "institutions"
      ? x.id === slug || (!!slug && x.alias === slug)
      : !x.bulletinOnly && x.projectId === slug,
  );
  const metric = metrics.findIndex((m) => m.code === slug),
    country = countries.find((c) => c.code === slug?.toUpperCase());
  const atlasParams = new URLSearchParams(location.search);
  const countryParam = countries.find(
    (c) => c.code === atlasParams.get("country"),
  )?.code;
  const isAtlas = [
    "countries",
    "compare",
    "indicators",
    "rankings",
    "opportunities",
  ].includes(section);
  const title =
    path === "/interpret"
      ? words[language()][5]
      : path === "/indicators"
        ? "Development indicators"
        : section === "press"
          ? "Press room"
          : section === "hall-of-fame"
            ? slug
              ? "Award verification"
              : "Agenda 2063 Hall of Fame"
            : callback
              ? slug === "verify"
                ? "Verify your email"
                : "Reset password"
              : section === "library"
                ? "Research library"
                : section === "ask"
                  ? "Ask Agenda 2063 AI"
                  : section === "intelligence"
                    ? "Continental intelligence"
                    : consoleRoute
                      ? "Research workspace"
                      : section === "admin" || section === "review"
                        ? "Administration"
                        : section === "institution"
                          ? "Institution dashboard"
                          : section === "account"
                            ? slug === "developer"
                              ? "Developer portal"
                              : slug === "billing"
                                ? "Plans and billing"
                                : slug === "notifications"
                                  ? "Notifications"
                                  : "My account"
                            : section === "institutions"
                              ? slug
                                ? (item?.name ?? "Institution profile")
                                : "Institution directory"
                              : section === "projects"
                                ? slug
                                  ? (item?.project ?? "Project profile")
                                  : "Project directory"
                                : section === "framework"
                                  ? "Agenda 2063 framework"
                                  : isAtlas
                                    ? (country?.name ??
                                      (section === "rankings"
                                        ? "Continental rankings"
                                        : section === "opportunities"
                                          ? "Development gaps"
                                          : "Africa atlas"))
                                    : section === "faq"
                                      ? "Frequently asked questions"
                                      : section === "documentation"
                                        ? "Documentation"
                                        : topics[section]?.[0];
  useEffect(() => {
    api("site")
      .then(set)
      .catch(async () => {
        down(true);
        if (!sandbox) return;
        try {
          const health = await fetch("/health", { cache: "no-store" });
          if (health.ok && (await health.json()).backend === "offline")
            set((old) => ({ ...old, records: undefined }));
        } catch {
          // Keep the directory unavailable if the service mode is unknown.
        }
      })
      .finally(() => show(true));
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  useEffect(() => {
    if (title) document.title = title + " · Agenda 2063 Monitor";
  }, [title]);
  const run: Run = async (body, url = "account") => {
    wait(true);
    say("");
    fail("");
    try {
      if (body.attachment instanceof File) {
        const file = body.attachment;
        if (file.name) {
          if (
            !file.name.toLowerCase().endsWith(".txt") ||
            file.size > 8192 ||
            !file.size
          )
            throw Error("Choose a nonempty .txt file up to 8 KiB.");
          body.attachment = await file.text();
        } else delete body.attachment;
      }
      const result = await api(url, body);
      if (result.challenge) {
        setChallenge(result.challenge);
        return true;
      }
      if (body.op === "recover") {
        say(
          "If the account is eligible, check your email for a password reset link.",
        );
        return true;
      }
      if (body.op === "verify") {
        location.replace("/account");
        return true;
      }
      if (body.op === "reset" || result.signedOut) {
        location.assign("/login");
        return true;
      }
      if (body.op === "logout") {
        location.assign("/");
        return true;
      }
      if (["login", "register", "challenge"].includes(String(body.op))) {
        const back = new URLSearchParams(location.search).get("return");
        const next =
          back &&
          /^\/(?:institutions|projects|admin|account|review|institution|participate|awards)(?:\/[\w-]+)?$/.test(
            back,
          )
            ? back
            : protectedRoute
              ? path + location.hash
              : "/account";
        location.assign(next);
        return true;
      }
      set(await api("site"));
      bump((v) => v + 1);
      say(
        body.op === "sendVerification"
          ? "Check your email for a verification link."
          : site.backend
            ? "Changes saved."
            : "Changes saved locally.",
      );
      return true;
    } catch (e) {
      fail((e as Error).message);
      return false;
    } finally {
      wait(false);
    }
  };
  if (Workspace && consoleRoute && me?.permissions.includes("workspace"))
    return (
      <Suspense fallback={<p>Opening workspace…</p>}>
        <Workspace />
      </Suspense>
    );
  let content: ReactNode;
  if (
    (protectedRoute || ["login", "register", "ask"].includes(section)) &&
    !ready
  )
    content = <p>Checking your session…</p>;
  else if (
    (protectedRoute || ["login", "register"].includes(section)) &&
    offline
  )
    content = (
      <section className="portalCard compact">
        <h2>Account services offline</h2>
        <p>Public resources remain available. Sign-in is currently disabled.</p>
      </section>
    );
  else if (callback)
    content = (
      <section className="portalCard compact">
        {emailLink && site.backend ? (
          <Form
            run={run}
            op={slug}
            extra={emailLink}
            label={slug === "verify" ? "Confirm email" : "Reset password"}
          >
            {slug === "verify" ? (
              <p>
                Confirm the email address associated with this link. You may
                need to sign in again.
              </p>
            ) : (
              <label>
                New password
                <input
                  type="password"
                  name="password"
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                />
              </label>
            )}
          </Form>
        ) : (
          <p>Open the complete link from your email or request a new link.</p>
        )}
        <a href="/login">Return to sign in</a>
      </section>
    );
  else if (
    challenge ||
    (me?.verified === false &&
      (protectedRoute || ["login", "register"].includes(section)))
  )
    content = (
      <section className="portalCard compact">
        <h2>{challenge ? "Two-step sign-in" : "Verify your email"}</h2>
        {challenge ? (
          <Form
            run={run}
            op="challenge"
            extra={{ challenge }}
            label="Confirm code"
          >
            <label>
              Email code
              <input
                required
                name="otp"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
              />
            </label>
          </Form>
        ) : (
          <button
            className="plain"
            onClick={() => run({ op: "sendVerification" })}
          >
            Send verification link
          </button>
        )}
        <button className="plain" onClick={() => run({ op: "logout" })}>
          Cancel and sign out
        </button>
      </section>
    );
  else if (!me && (protectedRoute || ["login", "register"].includes(section)))
    content = <Login register={section === "register"} site={site} run={run} />;
  else if (consoleRoute && site.backend)
    content = (
      <p>
        The simulation workspace is local only.{" "}
        <a href="/admin">Open administration</a>
      </p>
    );
  else if (consoleRoute)
    content = (
      <p>
        Administrator access required.{" "}
        <a href="/account">Return to your account</a>
      </p>
    );
  else if (me && section === "institution")
    content = <Representation me={me} run={run} list={list} />;
  else if (me && path === "/account/developer" && site.backend && me.verified)
    content = <Developer />;
  else if (me && path === "/account/billing" && site.backend && me.verified)
    content = <Billing me={me} />;
  else if (
    me &&
    path === "/account/notifications" &&
    site.backend &&
    me.verified
  )
    content = <Inbox run={run} revision={revision} me={me} />;
  else if (me && ["account", "register", "login"].includes(section))
    content = <Account me={me} site={site} run={run} />;
  else if (
    site.backend &&
    (section === "awards" ||
      (section === "admin" &&
        me?.permissions.some((p) => ["judge", "integrity"].includes(p))))
  )
    content = <HostedAwards me={me} run={run} revision={revision} />;
  else if (me && ["admin", "review"].includes(section))
    content = me.permissions.length ? (
      <Dashboard me={me} run={run} revision={revision} />
    ) : (
      <p>
        Access restricted to authorized staff.{" "}
        <a href="/account">Return to your account</a>
      </p>
    );
  else if (section === "faq" || section === "documentation")
    content = <Help faq={section === "faq"} />;
  else if (section === "press")
    content = <Press locale={me?.locale ?? "English"} />;
  else if (section === "hall-of-fame") content = <Hall citation={slug} />;
  else if (path === "/") content = <Home hosted={!!site.records} />;
  else if (section === "library") content = <Publications slug={slug} />;
  else if (["ask", "intelligence"].includes(section))
    content = (
      <>
        {section === "intelligence" && (
          <>
            <Dispatches />
            {site.registerEnabled&&<PublicRegister kind="Claim"/>}
            <IndicatorAtlas
              initial={countryParam}
              series={atlasParams.get("series") ?? undefined}
            />
          </>
        )}
        <PublicIntel
          ask={section === "ask"}
          records={site.records?.filter((r) => !r.bulletinOnly && !r.registration) ?? []}
          assistance={!!site.assistance}
          locale={me?.locale}
        />
      </>
    );
  else if (!ready && ["institutions", "projects"].includes(section))
    content = <p>Loading directory…</p>;
  else if (
    offline &&
    site.records &&
    ["institutions", "projects"].includes(section)
  )
    content = <p>The public directory is temporarily unavailable.</p>;
  else if (["institutions", "projects"].includes(section))
    content = !slug ? (
      <><Directory projects={section === "projects"} records={site.records} />
      {site.registerEnabled&&<PublicRegister kind={section==="projects"?"Project":"Institution"}/>}
      {site.registerEnabled&&section==="projects"&&<PublicRegister kind="Milestone"/>}</>
    ) : item ? (
      <Profile
        item={item}
        site={site}
        run={run}
        project={section === "projects"}
      />
    ) : (
      <p>Record unavailable.</p>
    );
  else if (path === "/interpret")
    content = <Interpret assistance={!!site.assistance} />;
  else if (path === "/indicators") content = <Registry />;
  else if (isAtlas)
    content =
      (section === "countries" && slug && !country) ||
      (section === "indicators" && !/^[A-Z0-9._]{1,32}$/.test(slug ?? "")) ? (
        <p>Unknown atlas record.</p>
      ) : (
        <>
          {section === "compare" ? (
            <Atlas initialTab={2} />
          ) : (
            <>
              <IndicatorAtlas
                initial={country?.code ?? countryParam}
                series={
                  section === "indicators"
                    ? slug
                    : (atlasParams.get("series") ?? undefined)
                }
                initialTab={
                  section === "opportunities"
                    ? 2
                    : section === "rankings"
                      ? 1
                      : 0
                }
              />
              {country && <Dispatches profile={country.code} />}
              <details>
                <summary>
                  Access indicators · 2015–2024 comparison archive
                </summary>
                <AtlasArchive
                  initial={country?.code}
                  metric={Math.max(metric, 0)}
                />
              </details>
            </>
          )}
        </>
      );
  else if (section === "framework")
    content = (
      <>
        <AlignmentMatrix />
        <FrameworkView framework={framework} />
      </>
    );
  else if (section === "participate" && site.backend)
    content = me?.verified ? (
      <HostedImpact me={me} run={run} revision={revision} />
    ) : (
      <section className="portalCard">
        <h2>Contribute local evidence</h2>
        <p>
          Use a verified account to submit a project observation, correction or
          document excerpt and answer open questionnaires.
        </p>
        <a href={me ? "/account" : "/login?return=/participate"}>
          {me ? "Verify your email" : "Sign in to participate"} →
        </a>
      </section>
    );
  else if (Object.hasOwn(topics, section))
    content = (
      <div className="portalCard prose">
        <p>{topics[section][1]}</p>
        <p>{topics[section][2]}</p>
        <a href={section === "participate" ? "/institutions" : "/framework"}>
          {section === "participate"
            ? "Find an institution"
            : "Explore the framework"}{" "}
          →
        </a>
      </div>
    );
  else
    content = (
      <p>
        Page unavailable. <a href="/">Go home</a>
      </p>
    );
  return (
    <div className="portal">
      <a className="skip" href="#main-content">
        Skip to main content
      </a>
      <header
        className="top"
        onKeyDown={(e) => {
          if (open && e.key === "Escape") {
            menu(false);
            toggle.current?.focus();
          }
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) menu(false);
        }}
      >
        <div className="wrap">
          <a className="wordmark" href="/">
            <Brand />
          </a>
          <button
            ref={toggle}
            className="hamb"
            aria-label="Toggle menu"
            aria-controls="primary-nav"
            aria-expanded={open}
            onClick={() => menu(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <nav
            id="primary-nav"
            aria-label="Main"
            className={"pubnav" + (open ? " expanded" : "")}
          >
            {(site.staffSite?[["/admin","Overview"],["/admin/operations","Research operations"],["/admin/director","Research Director"],["/admin/monitoring","Monitoring"],["/documentation","Guides"]]:nav).map(([href, label]) => (
              <a
                key={href}
                href={href}
                aria-current={
                  (
                    href === "/"
                      ? path === href
                      : path.startsWith(href) ||
                        (href === "/faq" && section === "documentation")
                  )
                    ? "page"
                    : undefined
                }
              >
                {href === "/interpret" ? words[language()][5] : label}
              </a>
            ))}
          </nav>
          <a className="signin" href={me ? "/account" : "/login"}>
            <UserRound size={17} />
            {me ? "My account" : "Sign in"}
            {!!me?.unread && (
              <span
                className="inboxBadge"
                aria-label={me.unread + " unread notifications"}
              >
                {me.unread > 99 ? "99+" : me.unread}
              </span>
            )}
          </a>
        </div>
      </header>
      <main
        className="wrap body"
        id="main-content"
        tabIndex={-1}
        aria-busy={busy}
      >
        {[
          "",
          "interpret",
          "countries",
          "rankings",
          "indicators",
          "intelligence",
          "opportunities",
          "framework",
        ].includes(section) && <CitizenBar staff={staffApp} />}
        {title && (
          <div className="sectionline">
            <h1>{staffApp && section === "login" ? "Administration sign in" : title}</h1>
            {["institutions", "projects"].includes(section) && (
              <a
                href={
                  slug
                    ? "/" + section
                    : section === "projects"
                      ? "/institutions"
                      : "/projects"
                }
              >
                {slug
                  ? "Back to directory"
                  : section === "projects"
                    ? "View institutions"
                    : "View projects"}{" "}
                →
              </a>
            )}
            {me?.permissions.length && section === "account" ? (
              <ShieldCheck />
            ) : null}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {msg && <p role="status">{msg}</p>}
        <fieldset disabled={busy}>
          <Suspense fallback={<p>Loading…</p>}>{content}</Suspense>
          {site.backend &&
            [
              "countries",
              "rankings",
              "compare",
              "opportunities",
              "indicators",
              "ask",
              "interpret",
              "intelligence",
              "projects",
              "institutions",
              "library",
            ].includes(section) && (
              <Suspense fallback={null}>
                <Retrieval section={section} verified={!!me?.verified} />
              </Suspense>
            )}
        </fieldset>
      </main>
      <footer className="foot">
        <div className="wrap">
          <div>
            <a className="wordmark" href="/">
              <Brand />
            </a>
            <small>Independent project</small>
          </div>
          <nav aria-label="Footer">
            {!staffApp && [
              "about",
              "methodology",
              "participate",
              "privacy",
              "accessibility",
            ].map((t) => (
              <a key={t} href={"/" + t}>
                {topics[t][0]}
              </a>
            ))}
            <a href="/faq">FAQ</a>
            <a href="/documentation">Documentation</a>
            {!staffApp && <a href="/press">Press room</a>}
            {!staffApp && <a href="/hall-of-fame">Hall of Fame</a>}
            {staffApp && <a href="/admin">Administration</a>}
          </nav>
        </div>
      </footer>
    </div>
  );
}

