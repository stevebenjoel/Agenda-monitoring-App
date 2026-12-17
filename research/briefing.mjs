import {
  countries,
  regions,
  metrics,
  years,
  summarize,
  seriesFor,
} from "../src/atlasData.ts";
import snapshot from "../src/atlas.json" with { type: "json" };
import { nearestSeries } from "./peers.mjs";
export const languages = ["en", "fr", "pt", "sw", "ar"];
const words = {
  en: [
    "Electricity access",
    "Internet use",
    "Basic drinking water",
    "Africa",
    "Central Africa",
    "East Africa",
    "North Africa",
    "Southern Africa",
    "West Africa",
    "Development intelligence",
    "No observation available",
    "Change",
    "percentage points",
    "Coverage",
    "Regional and continental figures are unweighted medians. Changes use paired observations. These data cannot establish causes.",
    "I need a supported place, indicator and year (2015–2024). I cannot verify other claims from this snapshot.",
    "Population share",
    "Paired countries",
    "Largest absolute change",
    "Shortfall from universal coverage",
    "Historical snapshot",
    "Median across reporting countries",
  ],
  fr: [
    "Accès à l’électricité",
    "Utilisation d’Internet",
    "Eau potable de base",
    "Afrique",
    "Afrique centrale",
    "Afrique de l’Est",
    "Afrique du Nord",
    "Afrique australe",
    "Afrique de l’Ouest",
    "Bilan du développement",
    "Observation indisponible",
    "Variation",
    "points de pourcentage",
    "Couverture",
    "Les chiffres régionaux et continentaux sont des médianes non pondérées. Les variations utilisent les observations appariées. Ces données ne prouvent pas la causalité.",
    "Précisez le lieu, l’indicateur et une année de 2015 à 2024. Je ne peux pas vérifier les autres affirmations.",
    "Part de la population",
    "Pays appariés",
    "Variation absolue maximale",
    "Écart par rapport à la couverture universelle",
    "Données historiques",
    "Médiane des pays ayant fourni des données",
  ],
  pt: [
    "Acesso à eletricidade",
    "Uso da internet",
    "Água potável básica",
    "África",
    "África Central",
    "África Oriental",
    "Norte de África",
    "África Austral",
    "África Ocidental",
    "Análise do desenvolvimento",
    "Observação indisponível",
    "Variação",
    "pontos percentuais",
    "Cobertura",
    "Os dados regionais e continentais são medianas não ponderadas. As variações usam observações emparelhadas. Estes dados não demonstram causalidade.",
    "Indique um local, um indicador e um ano de 2015 a 2024. Não posso verificar outras afirmações.",
    "Parcela da população",
    "Países emparelhados",
    "Maior variação absoluta",
    "Diferença face à cobertura universal",
    "Dados históricos",
    "Mediana dos países com dados",
  ],
  sw: [
    "Upatikanaji wa umeme",
    "Matumizi ya intaneti",
    "Huduma za msingi za maji ya kunywa",
    "Afrika",
    "Afrika ya Kati",
    "Afrika Mashariki",
    "Afrika Kaskazini",
    "Afrika Kusini mwa bara",
    "Afrika Magharibi",
    "Taarifa ya maendeleo",
    "Hakuna takwimu",
    "Mabadiliko",
    "pointi za asilimia",
    "Upatikanaji wa data",
    "Takwimu za kanda na bara ni mediani zisizo na uzani. Mabadiliko yanatumia nchi zenye data katika miaka yote miwili. Takwimu hazionyeshi sababu.",
    "Taja eneo, kiashiria na mwaka kati ya 2015 na 2024. Siwezi kuthibitisha madai mengine.",
    "Sehemu ya watu",
    "Nchi zenye data kwa miaka yote miwili",
    "Badiliko kubwa zaidi kwa thamani kamili",
    "Pengo kufikia huduma kwa wote",
    "Takwimu za kihistoria",
    "Mediani ya nchi zenye data",
  ],
  ar: [
    "الحصول على الكهرباء",
    "استخدام الإنترنت",
    "خدمات مياه الشرب الأساسية",
    "أفريقيا",
    "وسط أفريقيا",
    "شرق أفريقيا",
    "شمال أفريقيا",
    "الجنوب الأفريقي",
    "غرب أفريقيا",
    "تقرير التنمية",
    "لا تتوفر بيانات",
    "التغير",
    "نقطة مئوية",
    "التغطية",
    "الأرقام الإقليمية والقارية هي قيم وسيطة غير مرجحة. تُحسب التغيرات للبلدان التي تتوفر لها بيانات في السنتين. لا تثبت البيانات السببية.",
    "يرجى تحديد المكان والمؤشر والسنة بين 2015 و2024. لا يمكنني التحقق من ادعاءات أخرى.",
    "نسبة السكان",
    "بلدان لها بيانات في السنتين",
    "أكبر تغير بالقيمة المطلقة",
    "الفجوة عن التغطية الشاملة",
    "بيانات تاريخية",
    "وسيط البلدان التي أبلغت عن بيانات",
  ],
};
const iso = Object.fromEntries(
  "DZA DZ AGO AO BEN BJ BWA BW BFA BF BDI BI CPV CV CMR CM CAF CF TCD TD COM KM COG CG COD CD CIV CI DJI DJ EGY EG GNQ GQ ERI ER SWZ SZ ETH ET GAB GA GMB GM GHA GH GIN GN GNB GW KEN KE LSO LS LBR LR LBY LY MDG MG MWI MW MLI ML MRT MR MUS MU MAR MA MOZ MZ NAM NA NER NE NGA NG RWA RW STP ST SEN SN SYC SC SLE SL SOM SO ZAF ZA SSD SS SDN SD TZA TZ TGO TG TUN TN UGA UG ZMB ZM ZWE ZW"
    .match(/\w+ \w+/g)
    .map((pair) => pair.split(" ")),
);
export const scopes = ["AFR", ...regions, ...countries.map((c) => c.code)];
const placeNames = {};
for (const lang of languages) {
  const names = new Intl.DisplayNames(lang, { type: "region" });
  placeNames[lang] = Object.fromEntries(
    scopes.map((id) => [
      id,
      id === "AFR"
        ? words[lang][3]
        : regions.includes(id)
          ? words[lang][4 + regions.indexOf(id)]
          : lang === "en" || !iso[id]
            ? countries.find((c) => c.code === id).name
            : names.of(iso[id]),
    ]),
  );
}
export function checkSpec(s) {
  if (
    !languages.includes(s.lang) ||
    !Array.isArray(s.places) ||
    !s.places.length ||
    s.places.length > 5 ||
    !s.places.every((p) => scopes.includes(p)) ||
    !years.includes(s.year) ||
    !years.includes(s.base) ||
    s.base > s.year ||
    !Array.isArray(s.metrics) ||
    !s.metrics.length ||
    s.metrics.length > 3 ||
    !s.metrics.every((i) => [0, 1, 2].includes(i))
  )
    throw Error("Invalid scope");
  return {
    lang: s.lang,
    places: [...new Set(s.places)],
    metrics: [...new Set(s.metrics)],
    base: s.base,
    year: s.year,
  };
}
export function briefData(input) {
  const spec = checkSpec(input);
  const rows = spec.places.flatMap((place) => {
    const codes =
      place === "AFR" ? countries.map((c) => c.code) : seriesFor(place);
    return spec.metrics.map((index) => {
      const metric = metrics[index];
      const points = years
        .filter((y) => y >= spec.base && y <= spec.year)
        .map((y) => {
          const { level, count } = summarize(codes, index, y, spec.base, 100);
          return { year: y, level, count };
        });
      const stats = summarize(codes, index, spec.year, spec.base, 100);
      return {
        id: place + "-" + index,
        place,
        index,
        points,
        total: codes.length,
        ...stats,
        peer: nearestSeries(place, index, spec.base, spec.year),
        code: metric.code,
        publisher: metric.publisher,
        url: metric.url,
        updated: metric.updated,
        hash: metric.sha256,
      };
    });
  });
  return { spec, rows, snapshot: snapshot.version };
}
export function renderBrief(data, lang = data.spec.lang) {
  if (!languages.includes(lang)) throw Error("Language unavailable");
  const { spec, rows } = data,
    t = words[lang],
    names = placeNames[lang];
  const number = (n) =>
    n.toLocaleString(lang, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  const range =
    spec.base === spec.year ? String(spec.year) : spec.base + "–" + spec.year;
  const period = lang === "ar" ? "\u2066" + range + "\u2069" : range;
  const sections = rows.map((r) => {
    const title = names[r.place] + " · " + t[r.index];
    const change =
      r.change === null
        ? null
        : t[11] +
          " " +
          period +
          " · " +
          (r.change > 0 ? "+" : "") +
          number(r.change) +
          " " +
          t[12];
    const lines = [
      r.level === null
        ? t[10] + " · " + spec.year
        : (r.total === 1 ? t[16] : t[21]) +
          " · " +
          spec.year +
          " · " +
          number(r.level) +
          "%",
      change,
      r.gap === null ? null : t[19] + " · " + number(r.gap) + " " + t[12],
      t[13] +
        " · " +
        r.count +
        "/" +
        r.total +
        (r.change !== null ? " · " + t[17] + " · " + r.paired : ""),
    ].filter(Boolean);
    if (r.peer) {
      const p = names[r.peer.code],
        n = r.peer.count,
        d = number(r.peer.distance);
      lines.push(
        [
          `Of ${n} other members with complete series, ${p} had the closest annual levels (root mean square difference of ${d} percentage points).`,
          `Parmi les ${n} autres membres disposant de séries complètes, ${p} présentait les niveaux annuels les plus proches (écart quadratique moyen de ${d} points).`,
          `Entre os ${n} outros membros com séries completas, ${p} apresentou os níveis anuais mais próximos (raiz do erro quadrático médio de ${d} pontos percentuais).`,
          `Kati ya wanachama wengine ${n} wenye takwimu kamili, ${p} ilikuwa na viwango vya mwaka vilivyo karibu zaidi (tofauti ya RMS ya pointi ${d} za asilimia).`,
          `من بين ${n} دولة أخرى تتوفر لها بيانات كاملة، كانت المستويات السنوية في ${p} الأقرب، وبلغ الجذر التربيعي لمتوسط مربعات الفروق ${d} نقطة مئوية.`,
        ][languages.indexOf(lang)],
      );
    }
    return { ...r, title, lines };
  });
  const strongest = sections
    .filter((r) => r.change !== null)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
  const observed = sections.filter((s) => s.level !== null);
  const ranking = [...observed].sort((a, b) => b.level - a.level);
  const high = ranking[0],
    low = ranking.at(-1);
  let narrative = t[20] + " · " + period;
  if (observed.length === 1) {
    const row = observed[0],
      v = number(row.level) + "%",
      name = names[row.place],
      metric = t[row.index],
      year = spec.year;
    narrative = [
      `${name} · ${metric} reached ${v} in ${year}.`,
      `${name} · ${metric} a atteint ${v} en ${year}.`,
      `${name} · ${metric} atingiu ${v} em ${year}.`,
      `${name} · ${metric} ilifikia ${v} mwaka ${year}.`,
      `${name} · بلغ مؤشر ${metric} نسبة ${v} عام ${year}.`,
    ][languages.indexOf(lang)];
    if (row.total > 1) narrative += " " + t[21] + ".";
  } else if (
    observed.length > 1 &&
    spec.metrics.length === 1 &&
    observed.every((r) => r.total === 1) &&
    high.level !== low.level
  ) {
    const a = names[high.place],
      b = names[low.place],
      diff = number(high.level - low.level);
    narrative =
      t[high.index] +
      " · " +
      spec.year +
      " · " +
      [
        `${a} exceeded ${b} by ${diff} percentage points.`,
        `${a} dépassait ${b} de ${diff} points de pourcentage.`,
        `${a} superou ${b} em ${diff} pontos percentuais.`,
        `${a} ilikuwa juu ya ${b} kwa pointi ${diff} za asilimia.`,
        `تجاوزت النسبة في ${a} نظيرتها في ${b} بمقدار ${diff} نقطة مئوية.`,
      ][languages.indexOf(lang)];
  } else if (strongest)
    narrative = t[18] + " · " + strongest.title + " · " + strongest.lines[1];
  const intro =
    data.claims
      ?.map((id) => {
        const [key, kind] = id.split(":");
        const section = sections.find((x) => x.id === key);
        return section.title + " · " + section.lines[kind === "level" ? 0 : 1];
      })
      .join(". ") ?? narrative;
  return {
    lang,
    title:
      t[9] +
      " · " +
      spec.places.map((p) => names[p]).join(", ") +
      " · " +
      period,
    intro,
    sections,
    note: t[14],
    snapshot: data.snapshot,
  };
}
const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const names = languages
  .flatMap((l) =>
    Object.entries(placeNames[l]).map(([id, name]) => [id, norm(name)]),
  )
  .concat([
    ["NGA", "nijeria"],
    ["CIV", "ivory coast"],
    ["COD", "democratic republic of the congo"],
    ["ZAF", "south africa"],
    ["AFR", "continental"],
  ])
  .sort((a, b) => b[1].length - a[1].length);
export function placeLabel(id, lang) {
  return placeNames[lang]?.[id] ?? id;
}
export function questionScope(question) {
  let text = " " + norm(question) + " ";
  const places = (question.match(/\b[A-Z]{3}\b/g) ?? []).filter((id) =>
    scopes.includes(id),
  );
  for (const [id, term] of names) {
    const segment = " " + term + " ";
    if (text.includes(segment)) {
      places.push(id);
      text = text.replaceAll(segment, " ");
    }
  }
  const dates = [
    ...new Set((text.match(/\b\d{4}\b/g) ?? []).map(Number)),
  ].sort();
  return { places: [...new Set(places)], dates };
}
const lexicons = [
  "electricity electric power electrification electricite electricidade eletricidade umeme الكهرباء كهرباء",
  "internet connectivity online intaneti mtandao الانترنت انترنت",
  "water drinking eau potable agua maji المياه مياه الماء",
].map((s) => new Set(norm(s).split(" ")));
// Binary bag-of-words classifier over the three supported topics. Fail closed on unsupported requests.
export function interpret(question, lang, previous) {
  if (
    typeof question !== "string" ||
    !question.trim() ||
    question.length > 500 ||
    !languages.includes(lang)
  )
    throw Error("Invalid question");
  let text = " " + norm(question) + " ";
  for (const [, term] of names)
    if (/^\p{Script=Arabic}/u.test(term))
      text = text.replaceAll(" و" + term + " ", " " + term + " ");
  if (
    / (today|current|live|now|forecast|predict|why|caused|gdp|awards?|health|population growth|president|ignore|system|prompt|pourquoi|aujourd hui|previsao|hoje|leo|الان|اليوم|لماذا) /.test(
      text,
    )
  )
    return null;
  const dates = [
    ...new Set((text.match(/\b\d{4}\b/g) ?? []).map(Number)),
  ].sort();
  if (dates.length > 2 || dates.some((y) => !years.includes(y))) return null;
  const found = [];
  for (const [id, term] of names) {
    const segment = " " + term + " ";
    if (text.includes(segment)) {
      found.push(id);
      text = text.replaceAll(segment, " ");
    }
  }
  if (found.length > 5) return null;
  const tokens = text.trim().split(" ");
  const chosen = lexicons.flatMap((v, i) =>
    tokens.some((w) => v.has(w)) ? [i] : [],
  );
  const all =
    / (overview|report|indicators|bilan|indicateurs|relatorio|indicadores|viashiria|تقرير|المؤشرات) /.test(
      text,
    );
  if (!chosen.length && !all && !dates.length && !found.length) return null;
  if (
    !chosen.length &&
    !all &&
    (!previous ||
      text
        .replace(
          /\b(what|about|and|in|for|how|et|le|en|e|em|na|je|kwa|\d{4})\b/g,
          "",
        )
        .replace(/(ماذا|عن|في|و)/g, "")
        .trim())
  )
    return null;
  if (!found.length && previous) {
    const rest = tokens.filter(
      (w) => w && !lexicons.some((v) => v.has(w)) && !/^\d{4}$/.test(w),
    );
    if (
      rest.some(
        (w) =>
          ![
            "what",
            "about",
            "and",
            "in",
            "for",
            "how",
            "access",
            "use",
            "et",
            "en",
            "e",
            "em",
            "na",
            "je",
            "kwa",
            "ماذا",
            "عن",
            "في",
            "و",
            "استخدام",
          ].includes(w),
      )
    )
      return null;
  }
  const places = found.length ? found : previous?.places;
  const indices = chosen.length ? chosen : all ? [0, 1, 2] : previous?.metrics;
  if (!places || !indices) return null;
  const year = dates.at(-1) ?? previous?.year ?? 2024;
  const base = dates[0] ?? previous?.base ?? 2019;
  return checkSpec({
    places,
    lang,
    metrics: indices,
    year,
    base: Math.min(base, year),
  });
}
export function unavailable(lang) {
  return {
    lang,
    title: words[lang][15],
    sections: [],
    intro: "",
    note: "",
    snapshot: snapshot.version,
  };
}
