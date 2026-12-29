import {
  matchSeries,
  study,
  type Study,
  type StudySpec,
  type StudyData,
} from "./study";
import { useRegistrySelection, Comparison } from "./RegistrySelection";
import { StudyResult, studyCodes } from "./StudyPanel";
import { type Catalog, useResource } from "./registryClient";
import { questionScope } from "../research/briefing.mjs";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { ArrowRight, BookOpen, Globe2, Sparkles } from "lucide-react";
import { api, type PublicItem } from "../packages/shared/src/Portal";
import {
  countries,
  metrics,
  regions,
  years,
  summarize,
  fmt,
  delta,
  nameOf,
  value,
} from "./atlasData";
import {
  briefData,
  interpret,
  renderBrief,
  unavailable,
  type Scope,
} from "../research/briefing.mjs";
import { Reader } from "./ReadAloud";
import { AgendaAnswer, goalPrompt, lookupFramework } from "./AgendaAnswers";
import "./publicIntel.css";

const params = new URLSearchParams(location.search);
const help: Record<string, string[]> = {
  en: [
    "Allow one metered AI request to select highlights from aggregate statistics.",
    "Selecting highlights…",
    "Using the statistical summary.",
    "Historical snapshot",
    "Compare places and years",
    "Compare up to five places. Follow up with a place, year or indicator.",
    "Explore the dashboard",
    "Check the evidence",
    "Open sources or search by published institution or project name. Questions stay in this tab.",
    "Browse institutions",
    "Local question matching",
    "Optional AI highlights",
  ],
  fr: [
    "Autoriser une requête IA facturée pour sélectionner les points clés des données agrégées.",
    "Sélection en cours…",
    "Résumé statistique affiché.",
    "Données historiques",
    "Comparer les lieux et les années",
    "Comparez cinq zones au maximum. Précisez ensuite un lieu, une année ou un indicateur.",
    "Tableau de bord",
    "Vérifier les sources",
    "Consultez les sources ou cherchez une institution ou un projet par son nom. Vos questions restent dans cet onglet.",
    "Institutions",
    "Recherche locale",
    "Sélection IA facultative",
  ],
  pt: [
    "Permitir uma consulta de IA tarifada para selecionar destaques de dados agregados.",
    "A selecionar destaques…",
    "Resumo estatístico apresentado.",
    "Dados históricos",
    "Comparar locais e anos",
    "Compare até cinco locais. Depois indique um local, ano ou indicador.",
    "Painel",
    "Verificar fontes",
    "Consulte fontes ou procure uma instituição ou projeto pelo nome. As perguntas ficam neste separador.",
    "Instituições",
    "Pesquisa local",
    "Destaques opcionais por IA",
  ],
  sw: [
    "Ruhusu ombi moja la AI linalotozwa kuchagua mambo muhimu kutoka takwimu zilizojumlishwa.",
    "Inachagua mambo muhimu…",
    "Muhtasari wa takwimu unaonyeshwa.",
    "Takwimu za kihistoria",
    "Linganisha maeneo na miaka",
    "Linganisha hadi maeneo matano. Kisha taja eneo, mwaka au kiashiria.",
    "Dashibodi",
    "Hakiki vyanzo",
    "Fungua vyanzo au tafuta taasisi au mradi kwa jina. Maswali yanabaki kwenye kichupo hiki.",
    "Taasisi",
    "Utafutaji wa ndani",
    "Uchaguzi wa AI kwa hiari",
  ],
  ar: [
    "السماح بطلب واحد مدفوع للذكاء الاصطناعي لاختيار أبرز الإحصاءات المجمعة.",
    "جارٍ اختيار أبرز النقاط…",
    "يُعرض الملخص الإحصائي.",
    "بيانات تاريخية",
    "قارن المناطق والسنوات",
    "قارن حتى خمس مناطق ثم حدّد منطقة أو سنة أو مؤشراً.",
    "لوحة البيانات",
    "تحقّق من الأدلة",
    "افتح المصادر أو ابحث باسم المؤسسة أو المشروع المنشور. تبقى أسئلتك في علامة التبويب هذه.",
    "المؤسسات",
    "بحث محلي",
    "اختيار النقاط بالذكاء الاصطناعي اختياري",
  ],
};
const langs: Record<string, string> = {
  en: "English",
  fr: "Français",
  pt: "Português",
  sw: "Kiswahili",
  ar: "العربية",
};
const strings: Record<string, string[]> = {
  en: [
    "Ask about a development indicator, place and year.",
    "Ask",
    "Electricity in Nigeria and Ghana 2019–2024",
    "Internet in Africa 2024",
    "Water in Kenya 2020",
    "Read aloud",
    "Sources",
    "Reset",
    "Your question",
    "Answer language",
    "Highlights selected by AI",
  ],
  fr: [
    "Choisissez un indicateur, un lieu et une année.",
    "Demander",
    "Électricité au Nigéria et au Ghana 2019–2024",
    "Internet en Afrique 2024",
    "Eau au Kenya 2020",
    "Écouter",
    "Sources",
    "Effacer",
    "Votre question",
    "Langue de réponse",
    "Sélection par IA",
  ],
  pt: [
    "Escolha um indicador, um lugar e um ano.",
    "Perguntar",
    "Eletricidade na Nigéria e em Gana 2019–2024",
    "Internet em África 2024",
    "Água no Quênia 2020",
    "Ouvir",
    "Fontes",
    "Limpar",
    "Sua pergunta",
    "Idioma da resposta",
    "Destaques selecionados pela IA",
  ],
  sw: [
    "Chagua kiashiria, eneo na mwaka.",
    "Uliza",
    "Umeme Nigeria na Ghana 2019–2024",
    "Intaneti Afrika 2024",
    "Maji Kenya 2020",
    "Sikiliza",
    "Vyanzo",
    "Futa",
    "Swali lako",
    "Lugha ya jibu",
    "Hoja zilizochaguliwa na AI",
  ],
  ar: [
    "اختر مؤشرًا ومكانًا وسنة.",
    "اسأل",
    "الكهرباء في نيجيريا وغانا 2019–2024",
    "الإنترنت في أفريقيا 2024",
    "المياه في كينيا 2020",
    "استمع",
    "المصادر",
    "مسح",
    "سؤالك",
    "لغة الإجابة",
    "أبرز النقاط التي اختارها الذكاء الاصطناعي",
  ],
};
type Props = {
  records: PublicItem[];
  assistance: boolean;
  locale?: string;
  ask: boolean;
};
type Turn = {
  question: string;
  spec: Scope | null;
  studySpec?: StudySpec;
  rows?: Study[];
  issue?: string;
  claims?: string[];
  status?: string;
  related?: PublicItem[];
};
function Projects({ items }: { items: PublicItem[] }) {
  return (
    <div className="released">
      {items.map((x) => (
        <a key={x.projectId} href={"/institutions/" + x.id}>
          <b>{x.name}</b>
          <span>
            {x.project} · {x.year} · {nameOf(x.country)} ↗
          </span>
        </a>
      ))}
    </div>
  );
}
function Answer({ turn, lang }: { turn: Turn; lang: string }) {
  const t = strings[lang];
  const b = turn.spec
    ? renderBrief({ ...briefData(turn.spec), claims: turn.claims }, lang)
    : null;
  return (
    <article className="portalCard response">
      <small dir="auto">{turn.question}</small>
      {turn.issue ? (
        <p role="status">{turn.issue}</p>
      ) : turn.rows ? (
        <>
          {turn.status && (
            <small role="status">
              {turn.claims
                ? t[10]
                : help[lang][turn.status === "pending" ? 1 : 2]}
            </small>
          )}
          {turn.rows.map((row) => (
            <StudyResult
              key={row.id}
              row={row}
              lang={lang}
              claims={turn.claims}
            />
          ))}
        </>
      ) : lookupFramework(turn.question) ? (
        <AgendaAnswer question={turn.question} lang={lang} label={t[5]} />
      ) : b ? (
        <>
          <h2>{b.title}</h2>
          <p className="answerIntro">{b.intro}</p>
          {turn.status && (
            <small role="status">
              {turn.claims
                ? t[10]
                : help[lang][turn.status === "pending" ? 1 : 2]}
            </small>
          )}
          <Reader
            label={t[5]}
            parts={[
              {
                lang,
                text: [
                  b.intro,
                  ...b.sections.flatMap((s) => [s.title, ...s.lines]),
                  b.note,
                ].join("\n"),
              },
            ]}
          />
          {b.sections.map((s) => (
            <section key={s.id}>
              <h3>{s.title}</h3>
              {s.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
              <details>
                <summary>
                  {t[6]} · {s.code}
                </summary>
                <p>
                  <a target="_blank" rel="noreferrer" href={s.url}>
                    {s.publisher} ↗
                  </a>{" "}
                  · {s.updated}
                </p>
                <small dir="ltr">SHA-256 {s.hash}</small>
              </details>
            </section>
          ))}
          <p>{b.note}</p>
        </>
      ) : (
        !turn.related?.length && <p>{unavailable(lang).title}</p>
      )}
      {!!turn.related?.length && <Projects items={turn.related} />}
    </article>
  );
}
function Ask({ locale, records, assistance }: Props) {
  const [lang, language] = useState(
    Object.keys(langs)[
      ["English", "French", "Portuguese", "Swahili", "Arabic"].indexOf(
        locale ?? "",
      )
    ] ?? "en",
  );
  const [q, set] = useState(""),
    [turns, history] = useState<Turn[]>([]),
    [ai, useAI] = useState(false),
    [busy, wait] = useState(false);
  const catalog = useResource<Catalog>("/api/registry");
  const [chosen, choose] = useState("");
  const seq = useRef(0);
  useEffect(
    () => () => {
      seq.current++;
    },
    [],
  );
  const t = strings[lang];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    const token = ++seq.current;
    let spec: Scope | null = null;
    try {
      if (!lookupFramework(question))
        spec = interpret(question, lang, turns[0]?.spec ?? undefined);
    } catch {}
    const related = records
      .filter((r) =>
        [r.name, r.project].some(
          (n) =>
            n.length > 2 && question.toLowerCase().includes(n.toLowerCase()),
        ),
      )
      .slice(0, 6);
    const turn: Turn = { question, spec, related };
    const previous = turns[0]?.studySpec;
    const scope = questionScope(
      question.replace(/\b[A-Z]{2,}(?:\.[A-Z0-9]+)+\b/gi, " "),
    );
    if (
      scope.dates.length === 1 &&
      /\b(forecast|projected|predict|projection|prévision|previsão|makadirio)\b/i.test(
        question,
      )
    )
      scope.dates[0]--;
    const follow =
      previous &&
      /^(and |what about |in |et |en |e |na |في |و|\d{4})/i.test(question) &&
      !spec &&
      (scope.places.length || scope.dates.length);

    const code =
      chosen ||
      (catalog && matchSeries(question, catalog.series)) ||
      (spec?.metrics.length === 1 ? metrics[spec.metrics[0]].code : null) ||
      (follow ? previous?.code : null);
    const metric = catalog?.series.find((m) => m.code === code);
    if (metric && !lookupFramework(question)) {
      turn.spec = null;
      const places = scope.places.length
        ? scope.places
        : (previous?.places ?? []);
      if (
        !places.length ||
        places.length > 5 ||
        scope.dates.length > 2 ||
        scope.dates.some((y) => y < 2000 || y > new Date().getUTCFullYear()) ||
        /\b(why|caused|ignore|prompt)\b/i.test(question)
      ) {
        turn.issue =
          "Name Africa, an AU region or up to five member states. Use observation years from 2000 through the current year.";
      } else {
        wait(true);
        try {
          const data: StudyData = await api("registry/" + metric.code);
          if (token !== seq.current) return;
          const years = places.flatMap((p) =>
            studyCodes(p).flatMap((id) =>
              Object.keys(data.values[id] ?? {}).map(Number),
            ),
          );
          const year =
            scope.dates.at(-1) ??
            (follow ? previous?.year : undefined) ??
            (years.length ? Math.max(...years) : new Date().getUTCFullYear());
          const base =
            scope.dates.length === 2
              ? scope.dates[0]
              : Math.max(2000, year - 5);
          turn.studySpec = {
            places,
            year,
            base,
            lang,
            code: metric.code,
            revision: data.revision,
          };
          turn.rows = places.map((p) =>
            study(metric, data, p, studyCodes(p), base, year),
          );
        } catch {
          turn.issue =
            "Indicator unavailable. Retry when the registry is reachable.";
        } finally {
          if (token === seq.current) wait(false);
        }
      }
    }
    if (token !== seq.current) return;
    history((old) => [turn, ...old].slice(0, 6));
    set("");
    const request = turn.studySpec ?? turn.spec;
    if (
      !ai ||
      !assistance ||
      !request ||
      turn.rows?.every((r) => r.level === null)
    )
      return;
    wait(true);
    const update = (status: string, claims?: string[]) => {
      if (token === seq.current)
        history((old) => [{ ...turn, status, claims }, ...old.slice(1)]);
    };
    useAI(false);
    update("pending");
    try {
      const { id } = await api("account", {
        op: "ask",
        spec: request,
        consent: true,
      });
      for (let i = 0; i < 40 && seq.current === token; i++) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        if (seq.current !== token) return;
        const result = await api("ask/" + id);
        if (result.state === "Ready") {
          const rows = turn.rows ?? briefData(turn.spec!).rows;
          const valid = rows.flatMap((r) => [
            r.id + ":level",
            ...(r.change === null ? [] : [r.id + ":change"]),
          ]);
          if (
            !Array.isArray(result.claims) ||
            !result.claims.length ||
            result.claims.length > 3 ||
            !result.claims.every((id: string) => valid.includes(id))
          )
            break;
          update("ready", result.claims);
          return;
        }
        if (result.state === "Fallback") break;
      }
      update("fallback");
    } catch {
      update("fallback");
    } finally {
      if (seq.current === token) wait(false);
    }
  }
  return (
    <div
      className="researchPage"
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
    >
      <section className="questionBox">
        <div className="researchBar">
          <span>
            <Sparkles size={18} /> Agenda 2063 · WDI / UN SDG
          </span>
          <select
            aria-label={t[9]}
            value={lang}
            onChange={(e) => language(e.target.value)}
          >
            {Object.entries(langs).map(([k, n]) => (
              <option value={k} key={k}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <h2>{t[0]}</h2>
        <form onSubmit={submit}>
          <label className="studyPicker">
            Indicator · {catalog?.series.length ?? "…"}
            <select
              aria-label="Research indicator"
              value={chosen}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">
                Detect from question or enter a series code
              </option>
              {catalog?.series.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name} · {m.code}
                </option>
              ))}
            </select>
          </label>
          <div className="askLine">
            <textarea
              maxLength={500}
              required
              rows={2}
              dir="auto"
              placeholder={t[2]}
              aria-label={t[8]}
              value={q}
              onChange={(e) => set(e.target.value)}
            />
            <button className="gold" disabled={busy || !q.trim()}>
              {t[1]} <ArrowRight size={16} />
            </button>
          </div>
          {assistance && (
            <label>
              <input
                type="checkbox"
                checked={ai}
                onChange={(e) => useAI(e.target.checked)}
              />
              {help[lang][0]}
            </label>
          )}
        </form>
        <div className="examples">
          {[...t.slice(2, 5), goalPrompt(lang)].map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => {
                choose("");
                set(s);
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </section>
      <div className="researchBar">
        <p>
          {help[lang][3]} · World Bank WDI / UN SDG ·{" "}
          {help[lang][assistance ? 11 : 10]}
        </p>
        {!!turns.length && (
          <button
            className="plain"
            onClick={() => {
              seq.current++;
              history([]);
              choose("");
              wait(false);
              set("");
              useAI(false);
            }}
          >
            {t[7]}
          </button>
        )}
      </div>
      {turns.map((turn, i) => (
        <Answer key={i + turn.question} turn={turn} lang={lang} />
      ))}
      {!turns.length && (
        <div className="columns">
          {[4, 7].map((i) => (
            <section className="portalCard" key={i}>
              <h3>{help[lang][i]}</h3>
              <p>{help[lang][i + 1]}</p>
              <a href={i === 4 ? "/intelligence" : "/institutions"}>
                {help[lang][i + 2]} →
              </a>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
function Intelligence({ records }: Props) {
  const registry = useRegistrySelection(
    params.get("series") || params.get("metric") || metrics[0].code,
  );
  const index = Math.max(0, registry.archive);
  const [year, period] = useState(
    years.find((y) => y === Number(params.get("year"))) ?? years.at(-1)!,
  );
  const [area, scope] = useState(
    countries.find((c) => c.code === params.get("country"))?.code ??
      regions.find((r) => r === params.get("country")) ??
      "AFR",
  );
  const m = metrics[index],
    base = Math.max(years[0], year - 5);
  const members = countries.filter(
    (c) => area === "AFR" || c.region === area || c.code === area,
  );
  const summary = summarize(
    members.map((c) => c.code),
    index,
    year,
    base,
    100,
  );
  const linked = records.filter(
    (x) =>
      members.some((c) => c.code === x.country) &&
      x.metric === registry.code &&
      x.evidence?.some((e) => e.year === year),
  );
  const rows =
    area === "AFR"
      ? regions.map((r) => ({
          id: r,
          name: r,
          ids: countries.filter((c) => c.region === r).map((c) => c.code),
        }))
      : members.map((c) => ({ id: c.code, name: c.name, ids: [c.code] }));
  const current = registry.read(area, base, year);
  return (
    <div className="researchPage">
      <section className="portalCard intelFilters">
        <label>
          Geography
          <select value={area} onChange={(e) => scope(e.target.value)}>
            <option value="AFR">Africa</option>
            <optgroup label="Regions">
              {regions.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </optgroup>
            <optgroup label="Countries">
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        {registry.picker}
        <label>
          Reporting year
          <select value={year} onChange={(e) => period(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
      </section>
      {registry.archive < 0 ? (
        current ? (
          <div className="columns">
            <section className="portalCard">
              <StudyResult row={current} lang="en" />
              <a
                href={
                  "/indicators/" +
                  registry.code +
                  "?year=" +
                  year +
                  "&country=" +
                  encodeURIComponent(area)
                }
              >
                Open the interactive atlas →
              </a>
            </section>
            <section className="portalCard">
              <Comparison
                rows={rows.flatMap(
                  (r) => registry.read(r.id, base, year) ?? [],
                )}
              />
              <h3>Project evidence · {year}</h3>
              {linked.length ? (
                <Projects items={linked.map((r) => ({ ...r, year }))} />
              ) : (
                <p>No released project records match this selection.</p>
              )}
              <a href="/ask">Ask Agenda 2063 AI →</a>
            </section>
          </div>
        ) : (
          <p role="status">{registry.status}</p>
        )
      ) : (
        <>
          <div className="intelStats">
            {[
              [
                members.length === 1 ? "National level" : "Reporting median",
                fmt(summary.level),
              ],
              ["Members reporting", summary.count + " / " + members.length],
              [
                "Change since " + base,
                year === base ? "—" : delta(summary.change),
              ],
              [
                "Gap to 100%",
                summary.gap === null
                  ? "No data"
                  : summary.gap.toFixed(1) + " pp",
              ],
            ].map(([l, n]) => (
              <div key={l}>
                <span>{l}</span>
                <b>{n}</b>
              </div>
            ))}
          </div>
          <div className="columns">
            <section className="portalCard">
              <div className="researchBar">
                <Globe2 />
                <small>
                  {year} · {m.code}
                </small>
              </div>
              <h2>{area === "AFR" ? "Africa" : nameOf(area)}</h2>
              <p>
                {m.name} · {m.definition}
              </p>
              {rows.map((r) => {
                const v = summarize(r.ids, index, year, base, 100);
                return (
                  <div className="regional" key={r.id}>
                    <div className="researchBar">
                      {regions.includes(r.id) ? (
                        <button onClick={() => scope(r.id)}>{r.name} →</button>
                      ) : (
                        <a href={"/countries/" + r.id}>{r.name} ↗</a>
                      )}
                      <b>{fmt(v.level)}</b>
                    </div>
                    <progress
                      max={100}
                      value={v.level ?? 0}
                      aria-label={r.name + " " + fmt(v.level)}
                    />
                    <small>
                      {v.count} / {r.ids.length} reporting{" "}
                      {year > base && " · " + delta(v.change)}
                    </small>
                  </div>
                );
              })}
              <p>
                Regional and continental figures use unweighted medians. Change
                uses {summary.paired} members reporting in both years. Missing
                values stay missing.
              </p>
              <a href={"/indicators/" + m.code}>Open the interactive atlas →</a>
            </section>
            <div>
              <section className="portalCard trendPanel">
                <h2>Annual trend</h2>
                {years
                  .filter((y) => y <= year)
                  .map((y) => {
                    const n =
                      members.length === 1
                        ? value(area, index, y)
                        : summarize(
                            members.map((c) => c.code),
                            index,
                            y,
                            base,
                            100,
                          ).level;
                    return (
                      <div key={y}>
                        <span>{y}</span>
                        <progress
                          max={100}
                          value={n ?? 0}
                          aria-label={y + " " + fmt(n)}
                        />
                        <b>{fmt(n)}</b>
                      </div>
                    );
                  })}
                <p>
                  <a href={m.url} target="_blank" rel="noreferrer">
                    {m.publisher} ↗
                  </a>{" "}
                  · {m.updated}
                </p>
                <small>SHA-256 {m.sha256}</small>
              </section>
              <section className="portalCard">
                <BookOpen />
                <h3>Project evidence · {year}</h3>
                {linked.length ? (
                  <>
                    <Projects items={linked.map((r) => ({ ...r, year }))} />
                    <small>
                      Projects share the selected geography, year and indicator.
                      Their impact cannot be inferred from the trend.
                    </small>
                  </>
                ) : (
                  <p>No released project records match this selection.</p>
                )}
                <a href="/ask">Ask Agenda 2063 AI →</a>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
export default function PublicIntel(props: Props) {
  return props.ask ? <Ask {...props} /> : <Intelligence {...props} />;
}
