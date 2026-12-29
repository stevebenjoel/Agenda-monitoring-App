import { useEffect, useState } from "react";
import { countries, regions } from "./atlasData";
import { useResource, type Catalog } from "./registryClient";
import {
  analyze,
  describe,
  preferredYear,
  labels,
  type Series,
  type Metric,
} from "./indicatorAnalysis";
import {
  difference,
  extract,
  mapping,
  matchingRevision,
  planFor,
  resultURL,
} from "./interpretation";
import { Reader } from "./ReadAloud";
import { api } from "../packages/shared/src/Portal";
import { language, langs, professional, views, words } from "./citizen";
const q = new URLSearchParams(location.search);
const current = new Date().getUTCFullYear();
const i = language(),
  lang = langs[i],
  t = words[i];
const validYear = (s: string | null, fallback: number) =>
  s && Number.isInteger(+s) && +s >= 2000 && +s <= current ? +s : fallback;
const format = (v: number) =>
  v.toLocaleString(lang, { maximumSignificantDigits: 10 });
const electricity = "EG.ELC.ACCS.ZS";
const member = (code: string) => countries.find((c) => c.code === code)!;
const questions = [
  "Which local records could confirm this finding? Check coverage, dates and differences between communities.",
  "Quelles sources locales confirment ce constat ? Vérifiez les dates et les écarts entre communautés.",
  "Que fontes locais confirmam este resultado? Verifique as datas e as diferenças entre comunidades.",
  "Ni vyanzo gani vya eneo vinavyothibitisha matokeo haya? Angalia tarehe na tofauti kati ya jamii.",
  "ما المصادر المحلية التي تؤكد هذه النتيجة؟ تحقق من التواريخ والفروق بين المجتمعات.",
];
function Paste({ data, metric }: { data?: Series | null; metric?: Metric }) {
  const [text, set] = useState(""),
    [submitted, show] = useState(false),
    [same, confirm] = useState(false);
  const rows = extract(text);
  return (
    <details className="paste">
      <summary>{t[8]}</summary>
      <p>{t[21]}</p>
      <label>
        {t[8]}
        <textarea
          dir="auto"
          maxLength={8000}
          rows={5}
          value={text}
          onChange={(e) => {
            set(e.target.value);
            show(false);
            confirm(false);
          }}
        />
      </label>
      <p lang="en">
        Use one percentage per line with its place and year. Keep names and
        private records out. Other text is preserved for your review.
      </p>
      <button
        className="solid"
        disabled={!text.trim()}
        onClick={() => show(true)}
      >
        {t[20]}
      </button>
      {submitted && (
        <article aria-live="polite">
          <h3>{t[11]}</h3>
          <p>{t[28]}</p>
          {!rows.length && <p>{t[25]}</p>}
          {rows.map((r, n) => {
            const places = countries.filter((c) =>
              r.line.toLowerCase().includes(c.name.toLowerCase()),
            );
            const code = places.length === 1 ? places[0].code : "";
            const observed =
              code && r.year ? data?.values[code]?.[r.year] : undefined;
            return (
              <article key={n}>
                <bdi>{r.line}</bdi> → {format(r.value)}%{" "}
                {r.year === null && "· Year unknown"}
                {metric &&
                data &&
                observed != null &&
                describe(metric, data.unit).raw === "%" ? (
                  <p lang="en">
                    For comparison only · {metric.name}, {places[0].name},{" "}
                    {r.year} · {format(observed)}%. Supplied minus published ·{" "}
                    {format(difference(r.value, observed))} pp. Check the
                    definitions before comparing.{" "}
                    <a href={mapping(metric).url}>Source</a>
                  </p>
                ) : (
                  <p lang="en">
                    No automatic match. Confirm the indicator, country and year.
                  </p>
                )}
              </article>
            );
          })}
          {rows.length === 2 &&
            rows[0].year !== null &&
            rows[0].year === rows[1].year && (
              <>
                <label lang="en">
                  <input
                    type="checkbox"
                    checked={same}
                    onChange={(e) => confirm(e.target.checked)}
                  />{" "}
                  I confirm both percentages measure the same thing for
                  comparable populations.
                </label>
                {same && (
                  <p>
                    {t[27]} (1 − 2) ·{" "}
                    {format(difference(rows[0].value, rows[1].value))}
                  </p>
                )}
              </>
            )}
          <p>{questions[i]}</p>
        </article>
      )}
    </details>
  );
}
function Highlights({
  data,
  country,
  peer,
  year,
  base,
  mode,
  metric,
}: {
  metric: Metric;
  data: Series;
  country: string;
  peer: string;
  year: number;
  base: number;
  mode: number;
}) {
  const [state, set] = useState(""),
    [picks, show] = useState<string[]>([]);
  useEffect(() => {
    if (state !== "pending") return;
    let disposed = false;
    async function poll() {
      try {
        const places = [country, ...(peer ? [peer] : [])];
        const { id } = await api("account", {
          op: "ask",
          consent: true,
          spec: {
            places,
            code: data.code,
            year,
            base,
            lang,
            revision: data.revision,
            interpretation: mode,
          },
        });
        for (let n = 0; n < 40 && !disposed; n++) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
          if (disposed) return;
          const res = await api("ask/" + id);
          if (disposed) return;
          if (res.state === "Fallback") break;
          if (res.state !== "Ready") continue;
          const units = describe(metric, data.unit);
          const lines = places.flatMap((c) =>
            ["level", "change"].flatMap((kind) => {
              const row = data.values[c],
                a = row?.[year],
                b = row?.[base];
              if (
                !res.claims.includes(c + "-" + data.code + ":" + kind) ||
                a == null ||
                (kind === "change" && b == null)
              )
                return [];
              return [
                member(c).name +
                  " · " +
                  (kind === "level"
                    ? t[26] + " " + year + " · " + format(a) + units.raw
                    : t[15] +
                      " " +
                      base +
                      "–" +
                      year +
                      " · " +
                      format(difference(a, b)) +
                      units.difference),
              ];
            }),
          );
          if (lines.length) {
            show(lines);
            set("ready");
            return;
          }
          break;
        }
      } catch {}
      if (!disposed) set("unavailable");
    }
    void poll();
    return () => {
      disposed = true;
    };
  }, [state]);
  return (
    <section lang="en">
      <h3>AI highlights</h3>
      <p>
        One metered request selects highlights from this public series. Pasted
        text stays private.
      </p>
      {!state && (
        <button className="plain" onClick={() => set("pending")}>
          Request AI highlights
        </button>
      )}
      <div role="status">
        {state === "pending"
          ? "Selecting highlights…"
          : state === "unavailable"
            ? "AI unavailable. Keep the calculated result below or check the current edition."
            : picks.map((line) => <p key={line}>{line}</p>)}
      </div>
    </section>
  );
}
export default function Interpret({ assistance }: { assistance: boolean }) {
  const catalog = useResource<Catalog>("/api/registry");
  const [code, choose] = useState(q.get("series") ?? electricity);
  const metric = catalog?.series.find((m) => m.code === code);
  const data = useResource<Series>(
    metric ? "/api/registry/" + metric.code : "",
  );
  return (
    <div className="insight" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      <Paste data={data} metric={metric} />
      {catalog && (
        <label>
          {t[24]}
          <select
            value={metric?.code ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            {!metric && <option value="">Unknown indicator</option>}
            {catalog.series.map((m) => (
              <option key={m.code} value={m.code}>
                {m.name}
                {professional() ? " · " + m.code : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {catalog === null || data === null ? (
        <p role="alert">Registry unavailable. Retry later.</p>
      ) : metric && data ? (
        code === q.get("series") && !matchingRevision(data, q) ? (
          <p role="alert">
            This edition has changed.{" "}
            <a
              href={resultURL(
                data,
                q.get("country") || "NGA",
                validYear(q.get("year"), current),
              )}
            >
              Review the current release
            </a>
          </p>
        ) : (
          <Result key={code} {...{ data, metric, assistance }} />
        )
      ) : !catalog || metric ? (
        <p role="status">Loading…</p>
      ) : (
        <p>Unknown indicator. Choose a series.</p>
      )}
    </div>
  );
}
function Result({
  data,
  metric,
  assistance,
}: {
  data: Series;
  metric: Metric;
  assistance: boolean;
}) {
  const linked = q.get("series") === metric.code;
  const [country, select] = useState(
    q.get("country") || localStorage.getItem("monitor-place") || "NGA",
  );
  const [year, report] = useState(
    validYear(q.get("year"), preferredYear(data.values, current)),
  );
  const [base, setBase] = useState(
    Math.min(year, validYear(q.get("base"), Math.max(2000, year - 5))),
  );
  const [mode, setMode] = useState(
      q.get("region") ? 3 : professional() ? 1 : 0,
    ),
    [peer, compare] = useState("");
  const [region, group] = useState(
    regions.find((r) => r === q.get("region")) ?? "",
  );
  const target =
    linked && q.get("target") && Number.isFinite(Number(q.get("target")))
      ? Number(q.get("target"))
      : undefined;
  const style = describe(metric, data.unit),
    map = mapping(metric, data.unit);
  const analysis = analyze(
    countries,
    data.values,
    year,
    base,
    style.direction,
    style.relative,
    target,
  );
  const row = analysis.rows.find((r) => r.member.code === country);
  const other = analysis.rows.find((r) => r.member.code === peer);
  const plan = planFor(country, data.code);
  const years = Array.from({ length: current - 1999 }, (_, n) => current - n);
  const energy = data.code === electricity;
  const available = row?.end != null;
  const value = row?.end;
  const power = [
    "Electricity access",
    "Accès à l’électricité",
    "Acesso à eletricidade",
    "Upatikanaji wa umeme",
    "الوصول إلى الكهرباء",
  ][i];
  const lines = [
    (energy ? power : metric.name) +
      " · " +
      (row?.member.name ?? "—") +
      " · " +
      year,
    value == null ? t[10] : t[26] + " · " + format(value) + style.raw,
    ...(value != null && energy
      ? [t[13] + " · " + format(difference(100, value)), t[12]]
      : []),
    ...(available
      ? [
          row?.change != null && base < year
            ? t[15] +
              " " +
              base +
              "–" +
              year +
              " · " +
              format(row.change) +
              (style.raw === "%" ? " " + t[27] : style.raw)
            : t[22],
        ]
      : []),
    t[14] +
      " · " +
      analysis.rows.filter((r) => r.end !== null).length +
      "/" +
      countries.length,
    t[28],
  ];
  const trend =
    row?.change == null ||
    style.relative ||
    style.direction === "context" ||
    style.direction === "parity"
      ? null
      : row.change === 0
        ? "Unchanged"
        : row.change > 0 === (style.direction === "higher")
          ? "Moved in the preferred direction"
          : "Moved against the preferred direction";
  const peerOptions = countries.filter(
    (c) => c.code !== country && (!region || region === c.region),
  );
  const guidance = energy
    ? "Compare outage logs, connection costs and rural coverage before recommending grid extension or local generation."
    : "Check the underlying population, changes in definitions and local delivery records before selecting an intervention.";
  return (
    <>
      <div className="lensGrid">
        <label>
          {t[17]}
          <select
            value={row ? country : ""}
            onChange={(e) => {
              select(e.target.value);
              compare("");
            }}
          >
            {!row && <option value="">{t[9]}</option>}
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t[18]}
          <select
            value={year}
            onChange={(e) => {
              report(+e.target.value);
              setBase(Math.max(2000, +e.target.value - 5));
            }}
          >
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          {t[15]} · {t[18]}
          <select value={base} onChange={(e) => setBase(+e.target.value)}>
            {years
              .filter((y) => y <= year)
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
        </label>
        <label>
          {t[20]}
          <select value={mode} onChange={(e) => setMode(+e.target.value)}>
            {views[i].map((v, n) => (
              <option key={v} value={n}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <article className="answerPanel">
        <small>{views[i][mode]}</small>
        <h2>{lines[0]}</h2>
        <small>
          {map.publisher.name} · {data.release ?? data.updated?.slice(0, 10)} ·{" "}
          {data.state} · {map.status}
        </small>
        {lines.slice(1).map((l, n) => (
          <p key={n}>{l}</p>
        ))}
        {mode === 0 && <p>{questions[i]}</p>}
        {trend && i === 0 && (
          <p>
            {trend} from {base} to {year}. This comparison cannot establish what
            caused the change.
          </p>
        )}
        {mode === 1 && (
          <p lang="en">
            {labels[style.direction]} · {data.unit || metric.name} ·{" "}
            {data.origin} · {data.state} · {data.updated ?? data.release} ·{" "}
            {data.revision}
          </p>
        )}
        {mode === 2 && (
          <p lang="en">
            {plan ? (
              <>
                <a href={plan.url}>{plan.title}</a> · {plan.target} {plan.unit}{" "}
                by {plan.year}. {plan.note} {plan.office}.{" "}
                {year === plan.year && value != null
                  ? "Observed minus proposed target · " +
                    format(difference(value, plan.target)) +
                    " pp. Confirm definitions before interpreting."
                  : "A matching observation for the target year is required to assess delivery."}
              </>
            ) : (
              "No reviewed national target or responsible office linked. Request a dated plan and confirm the mandate."
            )}
          </p>
        )}
        {mode === 3 && (
          <div>
            <label>
              Peer region
              <select
                value={region}
                onChange={(e) => {
                  group(e.target.value);
                  compare("");
                }}
              >
                <option value="">All regions</option>
                {regions.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              {t[19]}
              <select value={peer} onChange={(e) => compare(e.target.value)}>
                <option value="">—</option>
                {peerOptions.map((c) => (
                  <option value={c.code} key={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            {other && (
              <p>
                {other.member.name} ·{" "}
                {other.end == null ? t[10] : format(other.end) + style.raw} ·{" "}
                {style.relative || value == null || other.end == null
                  ? t[22]
                  : row?.member.name +
                    " − " +
                    other.member.name +
                    " = " +
                    format(difference(value, other.end)) +
                    (style.raw === "%" ? " " + t[27] : style.raw)}
              </p>
            )}
          </div>
        )}
        {mode === 4 && (
          <>
            <p lang="en">
              {guidance} Confirm any target with the responsible office. Record
              the baseline, affected groups and next review date.
            </p>
            <a href="/projects">Check project evidence →</a>
          </>
        )}
        {mode === 5 && (
          <p lang="en">
            {available
              ? "Observation available. Delivery and causes require independent evidence."
              : "Withhold conclusions until observations are available."}{" "}
            {plan
              ? "Review the historical national plan."
              : "Confirm the national target."}
          </p>
        )}
        {analysis.comparable && row?.rank != null && (
          <p lang="en">
            Continental rank {row.rank}/{analysis.ranked.length} ·{" "}
            {style.relative ? "Relative change · " : ""}Unweighted median{" "}
            {format(analysis.median!)}
            {style.suffix} ·{" "}
            {target !== undefined ? "User scenario" : "Benchmark"}{" "}
            {format(analysis.benchmark!)}
            {style.suffix} · Gap {format(row.gap!)}
            {style.difference}
          </p>
        )}
        <Reader label={t[7]} parts={[{ lang, text: lines.join("\n") }]} />
      </article>
      {assistance && available ? (
        <Highlights
          key={[country, year, base, mode, peer].join(":")}
          {...{ country, year, base, data, peer, mode, metric }}
        />
      ) : (
        <p lang="en">
          Calculated locally. Optional AI highlights require a verified account
          and an available AI worker.
        </p>
      )}
      <details open={professional()}>
        <summary>
          {t[23]} · {map.publisher.name}
        </summary>
        <p>
          <a href={map.url}>
            {t[16]} · {metric.name}
          </a>{" "}
          · {data.code} · {data.origin} · {data.release ?? data.updated} ·{" "}
          {data.state}
        </p>
        <p lang="en">
          {map.status} · Goal {map.goal.id} · {map.goal.title} · Moonshot{" "}
          {map.theme.id} · {map.theme.moonshot}. No causal inference or official
          alignment rating.
        </p>
        <a href="/framework#alignment">National plan alignment</a> ·{" "}
        <a
          id="edition-link"
          href={resultURL(data, country, year, base, region, target)}
        >
          Link to this edition
        </a>
      </details>
    </>
  );
}
