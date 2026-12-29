import { useEffect, useState } from "react";
import { Copy, Download, Rss, Share2 } from "lucide-react";
import { api } from "../packages/shared/src/Portal";
import "./press.css";
const languages = {
  en: "English",
  fr: "Français",
  pt: "Português",
  sw: "Kiswahili",
  ar: "العربية",
};
type Lang = keyof typeof languages;
type Release = {
  id: string;
  title: string;
  label: string;
  lang: Lang;
  body: string;
  source: string;
  url: string;
  social: string;
  kind: string;
  at: string;
};
const path = (lang: string, id?: string) =>
  "/press/" + lang + (id ? "/" + id : "");
const labels = {
  en: [
    "All releases",
    "Source",
    "Download text",
    "Copy social post",
    "Share",
    "Copied",
    "Reports",
    "Awards",
  ],
  fr: [
    "Tous les communiqués",
    "Source",
    "Télécharger le texte",
    "Copier la publication",
    "Partager",
    "Copié",
    "Rapports",
    "Prix",
  ],
  pt: [
    "Todos os comunicados",
    "Fonte",
    "Baixar texto",
    "Copiar publicação",
    "Partilhar",
    "Copiado",
    "Relatórios",
    "Prémios",
  ],
  sw: [
    "Taarifa zote",
    "Chanzo",
    "Pakua maandishi",
    "Nakili ujumbe",
    "Shiriki",
    "Imenakiliwa",
    "Ripoti",
    "Tuzo",
  ],
  ar: [
    "كل البيانات",
    "المصدر",
    "تنزيل النص",
    "نسخ المنشور",
    "مشاركة",
    "تم النسخ",
    "التقارير",
    "الجوائز",
  ],
};
function Article({ item: r }: { item: Release }) {
  const [message, say] = useState("");
  const t = labels[r.lang];
  async function share(copy: boolean) {
    try {
      if (copy) {
        await navigator.clipboard.writeText(r.social);
        say(t[5]);
      } else
        await navigator.share({ title: r.title, text: r.title, url: r.url });
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        say("Select the text below to copy it manually.");
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob(
        [[r.label, r.at.slice(0, 10), r.title, r.body, r.url].join("\n\n")],
        { type: "text/plain;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "agenda2063-" + r.lang + "-" + r.id.slice(0, 12) + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <article className="portalCard">
      <a href={path(r.lang)}>← {t[0]}</a>
      <p className="eyebrow">
        {r.label} · {r.at.slice(0, 10)}
      </p>
      <h2>{r.title}</h2>
      {r.body
        .split("\n\n")
        .slice(0, -1)
        .map((line, i) => (
          <p className="pressBody" key={i}>
            {line}
          </p>
        ))}
      <div className="buttons">
        <a className="solid" href={r.source}>
          {t[1]} ↗
        </a>
        <button className="plain" onClick={download}>
          <Download size={16} />
          {t[2]}
        </button>
        <button className="plain" onClick={() => share(true)}>
          <Copy size={16} />
          {t[3]}
        </button>
        {typeof navigator.share === "function" && (
          <button className="plain" onClick={() => share(false)}>
            <Share2 size={16} />
            {t[4]}
          </button>
        )}
      </div>
      <p role="status">{message}</p>
      <blockquote className="pressBody">{r.social}</blockquote>
    </article>
  );
}
export default function Press({ locale }: { locale: string }) {
  const [, , code, id, extra] = location.pathname.split("/");
  const lang: Lang = Object.hasOwn(languages, code)
    ? (code as Lang)
    : ((
        { French: "fr", Portuguese: "pt", Swahili: "sw", Arabic: "ar" } as const
      )[locale as "French" | "Portuguese" | "Swahili" | "Arabic"] ?? "en");
  const [items, set] = useState<Release[]>(),
    [error, fail] = useState(false),
    [kind, filter] = useState("");
  const t = labels[lang];
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        if (
          extra ||
          (code && !Object.hasOwn(languages, code)) ||
          (id && !/^(?:[a-f0-9]{36}|[a-f0-9]{64})$/.test(id))
        )
          throw Error();
        const result = await api(
          path(lang, id).slice(1),
          undefined,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          set(result.items);
          fail(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          set(undefined);
          fail(true);
        }
      }
    }
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [lang, id, code, extra]);
  return (
    <div className="pressRoom">
      <nav className="buttons" aria-label="Press languages">
        {Object.entries(languages).map(([k, name]) => (
          <a
            key={k}
            href={path(k, id)}
            hrefLang={k}
            lang={k}
            aria-current={lang === k ? "page" : undefined}
            className={lang === k ? "solid" : "plain"}
          >
            {name}
          </a>
        ))}
        <a href={"/api/press/" + lang + ".xml"}>
          <Rss size={16} /> RSS
        </a>
      </nav>
      {error ? (
        <p role="alert">
          Press room unavailable. <a href="/press">Open the press index</a>
        </p>
      ) : !items ? (
        <p>Checking public releases…</p>
      ) : !items.length ? (
        <p>
          No current press releases available.{" "}
          <a href={path(lang)}>Press index</a>
        </p>
      ) : (
        <div dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
          {id ? (
            <Article item={items[0]} />
          ) : (
            <>
              <div className="buttons">
                {["", "Report", "Award"].map((value, i) => (
                  <button
                    key={value}
                    className="plain"
                    aria-pressed={kind === value}
                    onClick={() => filter(value)}
                  >
                    {t[[0, 6, 7][i]]}
                  </button>
                ))}
              </div>
              {!items.some((r) => !kind || r.kind === kind) && <p>—</p>}
              {items
                .filter((r) => !kind || r.kind === kind)
                .map((r) => (
                  <a
                    className="portalCard pressLink"
                    key={r.id}
                    href={path(lang, r.id)}
                  >
                    <small>
                      {t[r.kind === "Report" ? 6 : 7]} · {r.at.slice(0, 10)}
                    </small>
                    <h2>{r.title} ↗</h2>
                    <p>{r.body.split("\n\n")[0]}</p>
                  </a>
                ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
