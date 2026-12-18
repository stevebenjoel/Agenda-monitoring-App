import Brand from "./Brand";
import StudyPanel, { StudyResult } from "./StudyPanel";
import { useRegistrySelection } from "./RegistrySelection";
import { useState, useEffect, useRef } from "react";
import {
  BookOpen,
  Plus,
  Download,
  Printer,
  Send,
  Languages,
  Trash2,
  ThumbsUp,
  ThumbsDown,
  ArrowUpRight,
  Sparkles,
  FileText,
  MessagesSquare,
} from "lucide-react";
import { countries, regions, metrics, years, nameOf } from "./atlasData";
import { Reader } from "./ReadAloud";
import "./studio.css";
const languages: Record<string, string> = {
  en: "English",
  fr: "Français",
  pt: "Português",
  sw: "Kiswahili",
  ar: "العربية",
};
const examples: Record<string, string[]> = {
  en: [
    "How did electricity access in Nigeria change from 2019 to 2024?",
    "Compare internet use in Ghana and Kenya in 2024",
    "Basic drinking water in East Africa",
    "What is Agenda 2063?",
  ],
  fr: [
    "Électricité au Nigeria de 2019 à 2024",
    "Internet au Ghana et au Kenya en 2024",
    "Eau potable en Afrique de l’Est",
    "Présente Agenda 2063",
  ],
  pt: [
    "Eletricidade na Nigéria de 2019 a 2024",
    "Internet no Gana e no Quénia em 2024",
    "Água potável na África Oriental",
    "Explique Agenda 2063",
  ],
  sw: [
    "Umeme nchini Nigeria 2019 hadi 2024",
    "Intaneti nchini Ghana na Kenya 2024",
    "Maji ya kunywa Afrika Mashariki",
    "Ajenda 2063 ni nini?",
  ],
  ar: [
    "الكهرباء في نيجيريا من ٢٠١٩ إلى ٢٠٢٤",
    "استخدام الإنترنت في غانا وكينيا في ٢٠٢٤",
    "مياه الشرب في شرق أفريقيا",
    "ما هي أجندة 2063؟",
  ],
};
type Section = {
  title: string;
  lines: string[];
  id: string;
  publisher: string;
  code: string;
  url: string;
  updated: string;
  hash: string;
  total: number;
  points: { year: number; level: number | null; count: number }[];
};
type Body = {
  lang: string;
  title: string;
  intro: string;
  sections: Section[];
  note: string;
  snapshot: string;
  links?: string[];
};
type Summary = {
  id: string;
  title: string;
  status: string;
  created: number;
  scheduled: boolean;
};
type Report = Summary &
  Body & {
    mode: string;
    history: { note: string; at: number; status: string }[];
    spec: { places: string[]; metrics: number[]; base: number; year: number };
  };
type Turn = {
  id: string;
  question: string;
  answer: Body;
  at: number;
  thread: string;
  mode: string;
  rating?: string;
};
type Call = (path: string, body: unknown) => Promise<any>;
const date = (n: number) =>
  new Date(n).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
function download(file: string, text: string, mime = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF", text], { type: mime + ";charset=utf-8" }),
  );
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function plain(b: Body, cite = false) {
  return [
    b.title,
    b.intro,
    ...b.sections.flatMap((s) => [
      s.title,
      ...s.lines,
      ...(cite ? [s.publisher + " · " + s.url + " · " + s.updated] : []),
    ]),
    b.note,
    ...(cite ? (b.links ?? []) : []),
  ]
    .filter(Boolean)
    .join("\n");
}
function csv(r: Report) {
  const rows = [
    [
      "Section",
      "Indicator",
      "Year",
      "Population percent",
      "Reporting",
      "Members",
      "Publisher",
      "URL",
      "WDI updated",
      "License",
      "Snapshot",
      "Version",
      "Review",
    ],
    ...r.sections.flatMap((s) =>
      s.points.map((p) => [
        s.title,
        s.code,
        p.year,
        p.level,
        p.count,
        s.total,
        s.publisher,
        s.url,
        s.updated,
        "CC BY 4.0",
        r.snapshot,
        r.id,
        r.status,
      ]),
    ),
  ];
  download(
    "agenda-" + r.id + ".csv",
    rows
      .map((row) =>
        row
          .map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"')
          .join(","),
      )
      .join("\r\n"),
    "text/csv",
  );
}
function Answer({ body: b, report = false }: { body: Body; report?: boolean }) {
  return (
    <div className="copy" lang={b.lang} dir={b.lang === "ar" ? "rtl" : "ltr"}>
      <h2>{b.title}</h2>
      {b.intro && <p className="lead">{b.intro}</p>}
      {b.sections.map((s, i) => (
        <section key={s.id} className="finding">
          <h3>
            {s.title} <sup>[{i + 1}]</sup>
          </h3>
          {s.lines.map((l, j) => (
            <p key={j}>{l}</p>
          ))}
          {report && s.points.length > 1 && (
            <div className="columns" dir="ltr">
              {s.points.map((p) => (
                <div key={p.year}>
                  <b>{p.level === null ? "—" : p.level.toFixed(1) + "%"}</b>
                  <div style={{ height: (p.level ?? 0) + "%" }} />
                  <small>{p.year}</small>
                </div>
              ))}
            </div>
          )}
          <a href={s.url} target="_blank" rel="noreferrer" dir="ltr">
            <BookOpen size={14} /> [{i + 1}] {s.code} · {s.updated}
            <ArrowUpRight size={14} />
          </a>
          <small dir="ltr">{s.publisher} · WDI · CC BY 4.0</small>
        </section>
      ))}
      {b.links?.map((url, i) => (
        <a key={url} target="_blank" rel="noreferrer" href={url}>
          African Union · {i ? "2024–2033" : "Agenda 2063"}{" "}
          <ArrowUpRight size={14} />
        </a>
      ))}
      {b.note && <p className="method">{b.note}</p>}
    </div>
  );
}
function ReportDesk({
  lang,
  ai,
  api,
  refresh,
}: {
  lang: string;
  ai: boolean;
  api: Call;
  refresh: () => void;
}) {
  const [list, setList] = useState<Summary[]>([]),
    [item, set] = useState<Report>(),
    [busy, wait] = useState(false),
    [message, warn] = useState(""),
    [scope, place] = useState("AFR"),
    [base, start] = useState(2019),
    [year, end] = useState(2024),
    [query, filter] = useState("");
  const registry = useRegistrySelection("all");
  const combined = registry.code === "all";
  const singleStudy = !combined && registry.archive < 0;
  const result = singleStudy ? registry.read(scope, base, year) : null;
  const rev = useRef(0);
  async function load(op: string, id?: string, note?: string) {
    const key = ++rev.current;
    wait(true);
    warn("");
    try {
      const ask = (body: unknown) => api("reports", body);
      if (op === "init") {
        const records = (await ask({ op: "list" })) as Summary[];
        if (key !== rev.current) return;
        setList(records);
        if (!records.length) return;
        id = records[0].id;
        op = "read";
      }
      const r = await ask({
        op,
        id,
        lang,
        note,
        ai,
        places: [scope],
        metrics: combined ? metrics.map((_, i) => i) : [registry.archive],
        base,
        year,
      });
      if (key !== rev.current) return;
      set(r);
      if (op !== "read") {
        setList(await ask({ op: "list" }));
        refresh();
      }
    } catch {
      warn("Report unavailable. Check the selected data and model budget.");
    } finally {
      if (key === rev.current) wait(false);
    }
  }
  useEffect(() => {
    void load(item ? "read" : "init", item?.id);
  }, [lang]);
  return (
    <div className="reportdesk">
      <section className="panel composer">
        <h2>New report</h2>
        <label>
          Coverage
          <select value={scope} onChange={(e) => place(e.target.value)}>
            <option value="AFR">Africa · continental</option>
            {[...regions, ...countries.map((c) => c.code)].map((id) => (
              <option key={id} value={id}>
                {nameOf(id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Focus · {registry.catalog?.series.length ?? "…"} indicators
          <select
            aria-label="Report indicator"
            value={registry.code}
            onChange={(e) => registry.select(e.target.value)}
          >
            <option value="all">
              Access summary · electricity, internet and water
            </option>
            {registry.catalog?.series.map((m) => (
              <option key={m.code} value={m.code}>
                {m.name} · {m.code}
              </option>
            ))}
          </select>
        </label>
        {registry.catalog === null && (
          <p role="status">Catalogue unavailable. Reload to retry.</p>
        )}
        <div className="pair">
          <label>
            From
            <select value={base} onChange={(e) => start(+e.target.value)}>
              {years
                .filter((y) => y <= year)
                .map((y) => (
                  <option key={y}>{y}</option>
                ))}
            </select>
          </label>
          <label>
            Through
            <select
              value={year}
              onChange={(e) => {
                end(+e.target.value);
                start(Math.min(base, +e.target.value));
              }}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
        </div>
        {singleStudy ? (
          <button
            className="primary"
            disabled={!result}
            onClick={() => window.print()}
          >
            <Printer />
            Print / PDF
          </button>
        ) : (
          <button
            className="primary"
            disabled={busy}
            onClick={() => load("generate")}
          >
            <FileText size={17} />
            {busy ? "Preparing…" : "Generate report"}
          </button>
        )}
        <h3>Report archive</h3>
        <small>Monthly continental drafts · latest 200</small>
        <input
          type="search"
          placeholder="Search reports…"
          aria-label="Search reports"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        <div className="archive">
          {list
            .filter((x) =>
              (x.title + " " + x.status)
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((x) => (
              <button
                key={x.id}
                aria-pressed={x.id === item?.id}
                disabled={busy}
                onClick={() => {
                  registry.select("all");
                  void load("read", x.id);
                }}
              >
                {x.title}
                <small>
                  {date(x.created)} · {x.status}
                  {x.scheduled ? " · Scheduled" : ""}
                </small>
              </button>
            ))}
        </div>
      </section>
      <section className="panel paper">
        {message && <p role="alert">{message}</p>}
        {singleStudy ? (
          result ? (
            <StudyResult row={result} lang={lang} />
          ) : (
            <p role="status">{registry.status}</p>
          )
        ) : (
          item && (
            <>
              <div className="pubhead">
                <Brand />
                <strong>{item.status} · Internal</strong>
              </div>
              <small>
                {date(item.created)} · {item.mode} · v {item.id.slice(0, 8)} ·{" "}
                {languages[item.lang]}
              </small>
              <div className="utilities">
                <Reader
                  key={item.id}
                  parts={[{ lang: item.lang, text: plain(item) }]}
                />
                <button onClick={() => csv(item)}>
                  <Download />
                  CSV
                </button>
                <button onClick={() => window.print()}>
                  <Printer />
                  Print / PDF
                </button>
              </div>
              <Answer report body={item} />
              <small>
                Snapshot {item.snapshot} · Universal coverage is a comparison
                scenario. Display figures rounded.
              </small>
              {item.history.map((r, i) => (
                <p key={i}>
                  {r.status} · {r.note}
                  <small>{date(r.at)}</small>
                </p>
              ))}
              {item.status !== "Withdrawn" && (
                <form
                  key={item.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const op = (e.nativeEvent as SubmitEvent)
                      .submitter as HTMLButtonElement;
                    void load(
                      op.value,
                      item.id,
                      String(new FormData(e.currentTarget).get("note")),
                    );
                  }}
                >
                  <label>
                    Editorial note
                    <textarea
                      required
                      minLength={5}
                      maxLength={300}
                      name="note"
                      placeholder="Document a review or withdrawal…"
                    />
                  </label>
                  <div className="utilities">
                    {item.status === "Draft" && (
                      <button
                        className="primary"
                        value="review"
                        disabled={busy}
                      >
                        Mark reviewed
                      </button>
                    )}
                    <button value="withdraw" disabled={busy}>
                      Withdraw draft
                    </button>
                  </div>
                </form>
              )}
            </>
          )
        )}
      </section>
    </div>
  );
}
function Ask({
  lang,
  ai,
  api,
  refresh,
}: {
  lang: string;
  ai: boolean;
  api: Call;
  refresh: () => void;
}) {
  const [log, set] = useState<Turn[]>([]),
    [thread, focus] = useState(""),
    [q, edit] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [filter, search] = useState("");
  const selected = log.filter((t) => t.thread === thread);
  const prior = selected.at(-1)?.answer;
  const followups: Record<string, string[]> = {
    en: [
      "And in 2020?",
      "What about Kenya?",
      "What are the seven aspirations?",
    ],
    fr: [
      "Et en 2020 ?",
      "Et le Kenya ?",
      "Quelles sont les sept aspirations ?",
    ],
    pt: ["E em 2020?", "E Gana?", "Quais são as sete aspirações?"],
    sw: ["Na 2020?", "Na Kenya?", "Matarajio saba ni yapi?"],
    ar: ["في ٢٠٢٠؟", "ماذا عن كينيا؟", "ما هي التطلعات السبعة؟"],
  };
  const suggestions = prior?.sections.length ? followups[lang] : examples[lang];
  const last = useRef<HTMLDivElement>(null);
  async function act(op: string, extra: Record<string, unknown> = {}) {
    wait(true);
    warn("");
    try {
      const result = await api("ask", {
        op,
        thread,
        lang,
        question: q,
        ai,
        ...extra,
      });
      if (op === "ask") {
        set((old) => [...old, result].slice(-150));
        focus(result.thread);
        edit("");
        refresh();
        requestAnimationFrame(() =>
          last.current?.scrollIntoView({ block: "start" }),
        );
      } else {
        set(result);
        if (op === "delete") focus("");
      }
    } catch {
      warn(
        "Unable to complete this request. Check the local service and model budget.",
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void act("history");
  }, []);
  const threads = [
    ...new Set(
      log
        .filter((x) =>
          (x.question + " " + plain(x.answer))
            .toLowerCase()
            .includes(filter.toLowerCase()),
        )
        .map((x) => x.thread),
    ),
  ].reverse();
  return (
    <div className="reportdesk ask">
      <section className="panel composer">
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            focus("");
            edit("");
          }}
        >
          <Plus size={16} />
          New conversation
        </button>
        <h3>History</h3>
        <small>Latest 150 messages on this device</small>
        <input
          type="search"
          aria-label="Search chats"
          placeholder="Search chats…"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
        <div className="archive">
          {threads.map((id) => {
            const first = log.find((x) => x.thread === id)!;
            return (
              <button
                key={id}
                dir="auto"
                disabled={busy}
                aria-pressed={id === thread}
                onClick={() => {
                  focus(id);
                  edit("");
                }}
              >
                {first.question}
                <small>{date(first.at)}</small>
              </button>
            );
          })}
        </div>
      </section>
      <section className="panel dialogue">
        {!!selected.length && (
          <div className="utilities">
            <Reader
              label="Read chat"
              parts={selected.map((t) => ({
                lang: t.answer.lang,
                text: t.question + "\n" + plain(t.answer),
              }))}
            />
            <button
              onClick={() =>
                download(
                  "agenda-chat.txt",
                  selected
                    .map(
                      (t) =>
                        date(t.at) +
                        " · " +
                        t.question +
                        "\n" +
                        plain(t.answer, true),
                    )
                    .join("\n\n"),
                )
              }
            >
              <Download />
              Export
            </button>
            <button
              disabled={busy}
              onClick={() => {
                if (confirm("Delete this local conversation?"))
                  void act("delete");
              }}
            >
              <Trash2 />
              Delete
            </button>
          </div>
        )}
        {!selected.length && (
          <div className="welcome">
            <MessagesSquare />
            <h2>Ask about Africa’s development</h2>
            <p>
              Explore electricity, internet use and drinking water from 2015 to
              2024, or ask about Agenda 2063.
            </p>
          </div>
        )}
        {selected.map((t, i) => (
          <div
            className="turn"
            ref={i === selected.length - 1 ? last : null}
            key={t.id}
          >
            <div className="question" dir="auto">
              {t.question}
            </div>
            <small>
              {t.mode} · {date(t.at)} · {languages[t.answer.lang]}
            </small>
            <Answer body={t.answer} />
            <div className="utilities">
              <Reader
                parts={[{ lang: t.answer.lang, text: plain(t.answer) }]}
              />
              {["helpful", "incorrect"].map((rating, j) => (
                <button
                  key={rating}
                  disabled={busy}
                  aria-label={rating}
                  aria-pressed={rating === t.rating}
                  onClick={() => act("feedback", { id: t.id, rating })}
                >
                  {j ? <ThumbsDown /> : <ThumbsUp />}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div
          className="prompts"
          lang={lang}
          dir={lang === "ar" ? "rtl" : "ltr"}
        >
          {suggestions.map((text) => (
            <button key={text} onClick={() => edit(text)}>
              {text}
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim() && !busy) void act("ask");
          }}
        >
          <textarea
            dir="auto"
            value={q}
            onChange={(e) => edit(e.target.value)}
            aria-label="Research question"
            required
            maxLength={500}
            placeholder={examples[lang][0]}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="bar">
            <small>Local history · Avoid confidential information.</small>
            <button disabled={busy || !q.trim()} className="primary">
              <Send size={16} />
              {busy ? "Working…" : "Ask"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
export default function Studio({
  api,
  page,
  model,
  remaining,
  refresh,
}: {
  api: Call;
  page: number;
  model: boolean;
  remaining: number;
  refresh: () => void;
}) {
  const [lang, language] = useState("en"),
    [ai, enable] = useState(false);
  const props = { api, lang, ai: ai && model && remaining > 0, refresh };
  return (
    <div className="studio">
      <div className="studiohead">
        <label>
          <Languages size={18} />
          Response language
          <select value={lang} onChange={(e) => language(e.target.value)}>
            {Object.entries(languages).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {model ? (
          <label>
            <input
              type="checkbox"
              disabled={!remaining}
              checked={props.ai}
              onChange={(e) => enable(e.target.checked)}
            />
            AI summary · {remaining} local calls left
          </label>
        ) : (
          <small>
            <Sparkles size={14} /> Offline summaries · Generative model disabled
          </small>
        )}
      </div>
      <StudyPanel lang={lang} />
      {page === 12 ? <ReportDesk {...props} /> : <Ask {...props} />}
    </div>
  );
}
