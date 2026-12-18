import { sourceLines, wording } from "./indicator-alerts.mjs";
import { placeLabel } from "../research/briefing.mjs";
import { languages, renderBrief } from "../research/briefing.mjs";
import { metrics } from "../src/atlasData.ts";
import { sha } from "./editions.mjs";
import { honours } from "./honours.mjs";
import { Failure } from "./administration.mjs";

const phrases = {
  en: [
    "Press release",
    "Agenda 2063 Monitor has published a new intelligence report.",
    "Award recipient",
    "Following independent review, Agenda 2063 Monitor announces the following award.",
    "Final score",
    "Independent recognition without an official African Union mandate.",
    "Evidence year",
    "Edition",
    "Read the source",
  ],
  fr: [
    "Communiqué de presse",
    "Agenda 2063 Monitor publie un nouveau rapport d’analyse.",
    "Lauréat",
    "Après une évaluation indépendante, Agenda 2063 Monitor annonce la distinction suivante.",
    "Note finale",
    "Distinction indépendante sans mandat officiel de l’Union africaine.",
    "Année des données",
    "Édition",
    "Consulter la source",
  ],
  pt: [
    "Comunicado de imprensa",
    "Agenda 2063 Monitor publicou um novo relatório de análise.",
    "Instituição premiada",
    "Após avaliação independente, Agenda 2063 Monitor anuncia o seguinte prémio.",
    "Pontuação final",
    "Reconhecimento independente sem mandato oficial da União Africana.",
    "Ano dos dados",
    "Edição",
    "Consultar a fonte",
  ],
  sw: [
    "Taarifa kwa vyombo vya habari",
    "Agenda 2063 Monitor imechapisha ripoti mpya ya uchambuzi.",
    "Mshindi wa tuzo",
    "Baada ya tathmini huru, Agenda 2063 Monitor inatangaza tuzo ifuatayo.",
    "Alama za mwisho",
    "Utambuzi huru bila mamlaka rasmi ya Umoja wa Afrika.",
    "Mwaka wa takwimu",
    "Toleo",
    "Soma chanzo",
  ],
  ar: [
    "بيان صحفي",
    "نشر مرصد أجندة 2063 تقريرًا تحليليًا جديدًا.",
    "المؤسسة الفائزة",
    "بعد تقييم مستقل، يعلن مرصد أجندة 2063 عن الجائزة التالية.",
    "النتيجة النهائية",
    "تكريم مستقل دون تفويض رسمي من الاتحاد الأفريقي.",
    "سنة البيانات",
    "الإصدار",
    "الاطلاع على المصدر",
  ],
};
function release(c, lang, kind, id, at, title, paragraphs, path) {
  const source = c.origin + path;
  const url = c.origin + "/press/" + lang + "/" + id;
  const body = [...paragraphs, phrases[lang][8] + " · " + source].join("\n\n");
  // Keep third-party names from introducing unsolicited mentions or links.
  const headline = title
    .replace(/[@#.:/\\\u0000-\u001f\u202a-\u202e]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const social =
    Array.from(headline).slice(0, 220).join("") + "\n" + url + "\n#Agenda2063";
  return {
    id,
    kind,
    lang,
    at,
    title,
    body,
    url,
    source,
    social,
    label: phrases[lang][0],
  };
}
function report(c, lang, r) {
  if (
    !r ||
    r.state !== "Public" ||
    r.reviewer === r.actor ||
    sha(r.body) !== r.digest
  )
    return;
  const d = JSON.parse(r.body),
    t = phrases[lang];
  if (d.registry)
    return release(
      c,
      lang,
      "Report",
      r.$id,
      r.published,
      wording(lang).report +
        " · " +
        placeLabel(d.place, lang) +
        " · " +
        d.indicators.map((i) => i.code).join(" · "),
      [
        t[1] + " " + t[7] + " " + d.edition + ".",
        ...d.indicators.map((i) => sourceLines(i, lang).join("\n")),
      ],
      "/library/" + r.$id,
    );
  // Translate only the released snapshot, never recompute from a newer series.
  const rows = d.indicators.map((i) => ({
    ...i,
    place: d.place,
    index: metrics.findIndex((m) => m.code === i.code),
  }));
  if (rows.some((r) => r.index < 0)) return;
  const b = renderBrief(
    {
      spec: {
        places: [d.place],
        base: d.base,
        year: d.year,
        metrics: rows.map((r) => r.index),
      },
      rows,
      snapshot: d.snapshot,
    },
    lang,
  );
  const details = b.sections.map((s) => [s.title, ...s.lines].join("\n"));
  return release(
    c,
    lang,
    "Report",
    r.$id,
    r.published,
    b.title,
    [t[1] + " " + t[7] + " " + d.edition + ".", b.intro, ...details, b.note],
    "/library/" + r.$id,
  );
}
function award(c, lang, w) {
  if (!w) return;
  const t = phrases[lang];
  const title = t[2] + " " + w.year + " · " + w.name + " · " + w.category;
  return release(
    c,
    lang,
    "Award",
    w.citation,
    w.published,
    title,
    [
      t[3],
      w.name + " · " + w.category + " · " + w.area + " · " + w.country,
      t[4] +
        " · " +
        w.score.toLocaleString(lang, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }) +
        " / 100\n" +
        t[6] +
        " · " +
        w.period,
      t[5],
    ],
    "/hall-of-fame/" + w.citation,
  );
}
export async function pressRoom(db, c, lang, id) {
  if (!languages.includes(lang))
    throw new Failure(404, "Unknown press language.");
  if (id) {
    if (!/^(?:[a-f0-9]{36}|[a-f0-9]{64})$/.test(id)) return [];
    const item =
      id.length === 64
        ? award(c, lang, (await honours(db, c.awardKey, id)).winners[0])
        : report(c, lang, await db.get("publications", id));
    return item ? [item] : [];
  }
  const records = await db.list("publications", { state: "Public" }, 501);
  if (records.length > 500)
    throw new Failure(503, "Press archive limit reached.");
  const prizes = await honours(db, c.awardKey);
  return [
    ...records.map((r) => report(c, lang, r)),
    ...prizes.winners.map((w) => award(c, lang, w)),
  ]
    .filter(Boolean)
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
}
export async function currentRelease(db, c, job) {
  if (job.kind === "Report") {
    const r = await db.get("publications", job.source);
    if (r?.digest === job.binding) return report(c, job.lang, r);
  } else if (job.kind === "Award" && job.source === job.binding) {
    return award(
      c,
      job.lang,
      (await honours(db, c.awardKey, job.source)).winners[0],
    );
  }
}
const escape = (s) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function pressFeed(items, origin, lang) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Agenda 2063 Monitor · ' +
    phrases[lang][0] +
    "</title><link>" +
    escape(origin) +
    "/press/" +
    lang +
    "</link><language>" +
    lang +
    "</language><description>" +
    phrases[lang][0] +
    "</description>" +
    items
      .map(
        (r) =>
          "<item><title>" +
          escape(r.title) +
          "</title><link>" +
          escape(r.url) +
          "</link><guid>" +
          escape(r.url) +
          "</guid><pubDate>" +
          new Date(r.at).toUTCString() +
          "</pubDate><description>" +
          escape(r.body) +
          "</description></item>",
      )
      .join("") +
    "</channel></rss>"
  );
}
