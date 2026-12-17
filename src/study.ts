import type { Metric, Series } from "./indicatorAnalysis";
export type StudyData = Series & { revision: string };
export type StudySpec = {
  code: string;
  places: string[];
  year: number;
  base: number;
  lang: string;
  revision: string;
};
const aliases: Record<string, string> = {
  "gdp per capita": "NY.GDP.PCAP.CD",
  "gdp growth": "NY.GDP.MKTP.KD.ZG",
  gdp: "NY.GDP.MKTP.CD",
  "pib par habitant": "NY.GDP.PCAP.CD",
  "pib per capita": "NY.GDP.PCAP.CD",
  pib: "NY.GDP.MKTP.CD",
  "total population": "SP.POP.TOTL",
  population: "SP.POP.TOTL",
  população: "SP.POP.TOTL",
  "idadi ya watu": "SP.POP.TOTL",
  السكان: "SP.POP.TOTL",
  unemployment: "SL.UEM.TOTL.ZS",
  "youth unemployment": "SL.UEM.1524.ZS",
  chômage: "SL.UEM.TOTL.ZS",
  desemprego: "SL.UEM.TOTL.ZS",
  البطالة: "SL.UEM.TOTL.ZS",
  "ukosefu wa ajira": "SL.UEM.TOTL.ZS",
  "life expectancy": "SP.DYN.LE00.IN",
  "under five mortality": "SH.DYN.MORT",
  "under 5 mortality": "SH.DYN.MORT",
  "child mortality": "SH.DYN.MORT",
  "infant mortality": "SP.DYN.IMRT.IN",
  "maternal mortality": "SH.STA.MMRT",
  "cereal yield": "AG.YLD.CREL.KG",
  inflation: "FP.CPI.TOTL.ZG",
  "conflict deaths": "VC_DTH_TOTR",
  "electricity access": "EG.ELC.ACCS.ZS",
  "internet use": "IT.NET.USER.ZS",
  "basic drinking water": "SH.H2O.BASW.ZS",
};
export function matchSeries(
  text: string,
  series: Pick<Metric, "code" | "name">[],
) {
  const tokens: string[] =
    text.toUpperCase().match(/[A-Z0-9_]+(?:\.[A-Z0-9_]+)*/g) ?? [];
  const exact = series.filter((m) => tokens.includes(m.code));
  if (exact.length) return exact.length === 1 ? exact[0].code : null;
  const normalized =
    " " + text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ") + " ";
  const titles = series.filter((m) =>
    normalized.includes(
      " " +
        m.name
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, " ")
          .trim() +
        " ",
    ),
  );
  if (titles.length === 1) return titles[0].code;
  if (
    /population growth|population density|female unemployment|male unemployment|real gdp|gdp per capita growth|gdp deflator/.test(
      normalized,
    )
  )
    return null;
  const hits = Object.keys(aliases).filter((k) =>
    normalized.includes(" " + k + " "),
  );
  const matches = [
    ...new Set(
      hits
        .filter((k) => !hits.some((h) => h !== k && h.includes(k)))
        .map((k) => aliases[k]),
    ),
  ];
  return matches.length === 1 && series.some((m) => m.code === matches[0])
    ? matches[0]
    : null;
}
const median = (values: number[]) => {
  const a = values.slice().sort((x, y) => x - y),
    n = a.length;
  return n ? (a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2 : null;
};
function linear(v: number[]) {
  const mid = (v.length - 1) / 2;
  const slope =
    v.reduce((s, y, i) => s + (i - mid) * y, 0) /
    v.reduce((s, _, i) => s + (i - mid) ** 2, 0);
  return v.reduce((s, y) => s + y, 0) / v.length + slope * (v.length - mid);
}
export function study(
  metric: Pick<Metric, "name" | "code" | "provider" | "goal" | "context">,
  data: Series,
  place: string,
  codes: string[],
  base: number,
  year: number,
) {
  const local = /\bLCU\b|local currency/i.test(metric.name);
  const percent = metric.name.includes("%") || data.unit === "PERCENT";
  const suffix = percent ? "%" : local ? " LCU" : "";
  const changeUnit = percent ? " pp" : suffix;
  const blocked = local && codes.length !== 1;
  const observations = (y: number) =>
    codes.flatMap((c) => data.values[c]?.[y] ?? []);
  const points = Array.from({ length: year - base + 1 }, (_, i) => {
    const y = base + i,
      obs = observations(y);
    return { year: y, count: obs.length, level: blocked ? null : median(obs) };
  });
  const last = points.at(-1)!;
  const changes = codes.flatMap((c) => {
    const row = data.values[c];
    return row?.[year] == null || row?.[base] == null || year === base
      ? []
      : [Number((row[year] - row[base]).toPrecision(14))];
  });
  // Require the same reporting members throughout. Never fill missing years.
  const window: number[] = [];
  const cohort = codes.filter((c) => data.values[c]?.[year] != null);
  if (!blocked && cohort.length && metric.code !== "SG_NHR_CMPLNC") {
    for (let y = year; y >= Math.max(2000, year - 5); y--) {
      const obs = observations(y);
      if (
        obs.length !== cohort.length ||
        cohort.some((c) => data.values[c]?.[y] == null)
      )
        break;
      window.unshift(median(obs)!);
    }
  }
  let forecast = null;
  if (window.length >= 4) {
    const estimate = linear(window);
    const error = Math.abs(linear(window.slice(0, -1)) - window.at(-1)!);
    const bounded =
      /^EG\.ELC\.ACCS|^IT\.NET\.USER|^SH\.H2O|^SL\.UEM|^SG\.GEN\.PARL|^SI\.POV\.|^VC_ARM|^EG_TBA/.test(
        metric.code,
      );
    const negativeAllowed =
      /growth|change|balance|\bnet |deficit|inflation|estimate|adjustment|discrepancy/i.test(
        metric.name,
      );
    if (
      Number.isFinite(estimate) &&
      Number.isFinite(error) &&
      (!bounded || estimate <= 100) &&
      (estimate >= 0 || negativeAllowed)
    )
      forecast = { year: year + 1, estimate, error, n: window.length };
  }
  return {
    id: place + "-" + metric.code,
    place,
    code: metric.code,
    name: metric.name,
    goal: metric.goal,
    context: metric.context,
    level: last.level,
    count: last.count,
    total: codes.length,
    change: blocked ? null : median(changes),
    paired: changes.length,
    points,
    forecast,
    blocked,
    suffix,
    changeUnit,
    unit: data.unit || suffix || "source units",
    publisher:
      metric.provider === "UN" ? "United Nations SDG" : "World Bank WDI",
    url:
      (metric.provider === "UN"
        ? "https://unstats.un.org/SDGAPI/v1/sdg/Series/Data?seriesCode="
        : "https://data.worldbank.org/indicator/") + metric.code,
    updated: data.updated ?? "Undated",
    origin: data.origin,
    state: data.state,
  };
}
export type Study = ReturnType<typeof study>;
const copy: Record<string, string[]> = {
  en: [
    "Observation",
    "Change",
    "Reporting",
    "Exploratory linear projection",
    "Last-year test error",
    "No data",
    "Projection unavailable",
    "Local currencies cannot be combined",
    "No causal inference",
    "years",
  ],
  fr: [
    "Observation",
    "Variation",
    "Couverture",
    "Projection linéaire exploratoire",
    "Erreur du test sur la dernière année",
    "Données absentes",
    "Projection indisponible",
    "Devises locales non comparables",
    "Aucune conclusion causale",
    "ans",
  ],
  pt: [
    "Observação",
    "Variação",
    "Cobertura",
    "Projeção linear exploratória",
    "Erro no teste do último ano",
    "Sem dados",
    "Projeção indisponível",
    "Moedas locais não comparáveis",
    "Não indica causalidade",
    "anos",
  ],
  sw: [
    "Thamani",
    "Mabadiliko",
    "Nchi zenye data",
    "Makadirio ya mstari",
    "Hitilafu ya jaribio la mwaka wa mwisho",
    "Hakuna data",
    "Hakuna makadirio",
    "Sarafu tofauti haziwezi kujumlishwa",
    "Hakuna hitimisho la sababu",
    "miaka",
  ],
  ar: [
    "القيمة",
    "التغير",
    "التغطية",
    "إسقاط خطي استكشافي",
    "خطأ اختبار السنة الأخيرة",
    "لا توجد بيانات",
    "لا يتوفر إسقاط",
    "لا يمكن دمج العملات المحلية",
    "لا يثبت السببية",
    "سنوات",
  ],
};
export function studyLines(r: Study, lang = "en") {
  const t = copy[lang] ?? copy.en;
  const fmt = (v: number | null, s = r.suffix) =>
    v === null
      ? t[5]
      : v.toLocaleString(lang, { maximumSignificantDigits: 8 }) + s;
  const f = r.forecast,
    year = r.points.at(-1)!.year;
  return [
    r.blocked ? t[7] : t[0] + " · " + year + " · " + fmt(r.level),
    t[2] + " · " + r.count + "/" + r.total,
    ...(r.change === null
      ? []
      : [
          t[1] +
            " · " +
            r.points[0].year +
            "–" +
            year +
            " · " +
            fmt(r.change, r.changeUnit) +
            " (" +
            r.paired +
            "/" +
            r.total +
            ")",
        ]),
    f
      ? t[3] +
        " · " +
        f.year +
        " · " +
        fmt(f.estimate) +
        " (" +
        f.n +
        " " +
        t[9] +
        ") · " +
        t[4] +
        " " +
        fmt(f.error, r.changeUnit)
      : t[6],
    t[8],
  ];
}
