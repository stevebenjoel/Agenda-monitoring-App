import { indicators, observe, studyLines } from "./studies.mjs";
import { languages, placeLabel } from "../research/briefing.mjs";

const words = {
  en: [
    "Indicator alert",
    "Intelligence report",
    "Previous observation",
    "Goal",
    "New evidence in your watchlist",
    "Matching projects with newly released evidence",
    "Account update",
    "A new update is available in your private inbox.",
    "Open inbox, manage subscriptions or unsubscribe",
    "Public projects",
    "Threshold",
    "Source",
  ],
  fr: [
    "Alerte sur les indicateurs",
    "Rapport d’analyse",
    "Observation précédente",
    "Objectif",
    "Nouvelles preuves dans votre sélection",
    "Projets suivis avec de nouvelles preuves",
    "Mise à jour du compte",
    "Une mise à jour est disponible dans votre boîte privée.",
    "Ouvrir la boîte de réception, gérer les abonnements ou se désabonner",
    "Projets publics",
    "Seuil",
    "Source",
  ],
  pt: [
    "Alerta de indicadores",
    "Relatório de análise",
    "Observação anterior",
    "Objetivo",
    "Novas evidências na sua lista",
    "Projetos acompanhados com novas evidências",
    "Atualização da conta",
    "Há uma atualização na sua caixa de entrada privada.",
    "Abrir a caixa de entrada, gerir subscrições ou cancelar",
    "Projetos públicos",
    "Limite",
    "Fonte",
  ],
  sw: [
    "Arifa ya viashiria",
    "Ripoti ya uchambuzi",
    "Thamani iliyotangulia",
    "Lengo",
    "Ushahidi mpya kwenye orodha yako",
    "Miradi inayofuatiliwa yenye ushahidi mpya",
    "Taarifa ya akaunti",
    "Kuna taarifa mpya katika kikasha chako binafsi.",
    "Fungua kikasha, dhibiti usajili au ujiondoe",
    "Miradi ya umma",
    "Kiwango cha tahadhari",
    "Chanzo",
  ],
  ar: [
    "تنبيه المؤشرات",
    "تقرير تحليلي",
    "القيمة السابقة",
    "الهدف",
    "أدلة جديدة في قائمة المتابعة",
    "المشاريع المتابَعة التي نُشرت لها أدلة جديدة",
    "تحديث الحساب",
    "يتوفر تحديث جديد في صندوق الوارد الخاص بك.",
    "فتح صندوق الوارد وإدارة الاشتراكات أو إلغاؤها",
    "المشاريع العامة",
    "الحد",
    "المصدر",
  ],
};
export function wording(lang) {
  const [
    alert,
    report,
    previous,
    goal,
    evidence,
    projects,
    account,
    privateUpdate,
    manage,
    publicProjects,
    threshold,
    source,
  ] = words[lang] ?? words.en;
  return {
    alert,
    report,
    previous,
    goal,
    evidence,
    projects,
    account,
    privateUpdate,
    manage,
    publicProjects,
    threshold,
    source,
  };
}
export function rulesFor(x, metric, validate) {
  const rules = x.rules === undefined ? defaultRules(metric) : x.rules;
  validate(
    Array.isArray(rules) &&
      rules.length <= 3 &&
      (metric === "all" ? rules.length === 0 : rules[0]?.code === metric),
  );
  validate(new Set(rules.map((r) => r?.code)).size === rules.length);
  return rules.map((r) => {
    validate(
      indicators.has(r?.code) &&
        ["Off", "Change", "Rise", "Fall", "Above", "Below"].includes(r.mode),
    );
    const { code, mode } = r;
    if (mode !== "Above" && mode !== "Below") return { code, mode };
    validate(Number.isFinite(r.threshold));
    return { code, mode, threshold: r.threshold };
  });
}
const defaultRules = (metric) =>
  metric === "all" ? [] : [{ code: metric, mode: "Off" }];
export const watching = (rules) => rules.some((r) => r.mode !== "Off");
export function settings(s, row) {
  return row && row.version === s.version
    ? { rules: JSON.parse(row.rules), language: row.language }
    : { rules: defaultRules(s.metric), language: "" };
}
export async function saveWatches(t, id, s, x, validate) {
  const rules = rulesFor(x, s.metric, validate),
    language = x.language ?? "";
  validate(language === "" || languages.includes(language));
  const baseline = {};
  for (const r of rules)
    if (r.mode !== "Off")
      baseline[r.code] = point(await observe(t, r.code, s.place));
  const fields = {
    version: s.version,
    rules: JSON.stringify(rules),
    language,
    baseline: JSON.stringify(baseline),
  };
  if (await t.get("indicatorWatches", id))
    await t.patch("indicatorWatches", id, fields);
  else await t.add("indicatorWatches", id, fields);
  return watching(rules);
}
const point = (r) => ({
  level: r.level,
  year: r.points.at(-1).year,
  count: r.count,
  unit: r.unit,
});
export function triggers(rule, old, next) {
  if (rule.mode === "Off" || next.level === null) return false;
  if (!old || old.level === null) return rule.mode === "Change";
  if (next.year < old.year || next.unit !== old.unit) return false;
  switch (rule.mode) {
    case "Change":
      return (
        next.year !== old.year ||
        next.level !== old.level ||
        next.count !== old.count
      );
    case "Rise":
      return next.level > old.level;
    case "Fall":
      return next.level < old.level;
    case "Above":
      return old.level <= rule.threshold && next.level > rule.threshold;
    case "Below":
      return old.level >= rule.threshold && next.level < rule.threshold;
    default:
      return false;
  }
}
export function sourceLines(r, lang) {
  const t = wording(lang);
  return [
    r.name + " · " + r.code,
    "Agenda 2063 · " + t.goal + " " + r.goal,
    ...studyLines(r, lang),
    t.source + " · " + r.publisher + " · " + r.updated,
    r.url,
    "SHA-256 " + r.hash,
  ];
}
export async function digest(t, s, row, rules, lang, due) {
  const baseline = JSON.parse(row?.baseline ?? "{}"),
    alerts = [],
    reports = [],
    matched = [];
  const w = wording(lang);
  for (const rule of rules) {
    if (!due && rule.mode === "Off") continue;
    const r = await observe(t, rule.code, s.place);
    const lines = sourceLines(r, lang);
    if (due) reports.push(lines.join("\n"));
    if (rule.mode === "Off") continue;
    const old = baseline[r.code],
      next = point(r);
    if (triggers(rule, old, next)) {
      const format = (n) =>
        n.toLocaleString(lang, { maximumSignificantDigits: 12 }) + r.suffix;
      if (old?.level != null)
        lines.splice(
          2,
          0,
          w.previous +
            " · " +
            old.year +
            " · " +
            format(old.level) +
            " (" +
            old.count +
            "/" +
            r.total +
            ")",
        );
      if (rule.threshold !== undefined)
        lines.splice(2, 0, w.threshold + " · " + format(rule.threshold));
      matched.push(r.code);
      alerts.push(lines.join("\n"));
    }
    // Do not turn a missing observation or older release into a new comparison baseline.
    if (next.level !== null && (old?.level == null || next.year >= old.year))
      baseline[r.code] = next;
  }
  if (watching(rules))
    await t.patch("indicatorWatches", s.$id, {
      baseline: JSON.stringify(baseline),
    });
  const place = placeLabel(s.place, lang);
  return { reports, alerts, matched, place };
}
