import { useState } from "react";
import { countries } from "./atlasData";
export const langs = ["en", "fr", "pt", "sw", "ar"];
export const language = () =>
  Math.max(0, langs.indexOf(localStorage.getItem("monitor-language") ?? "en"));
export const professional = () =>
  localStorage.getItem("monitor-view") === "professional";
export const words = [
  [
    "Citizen",
    "Professional",
    "My country",
    "Projects",
    "Compare Africa",
    "Interpret Results",
    "Report a development issue",
    "Read aloud",
    "Paste results",
    "Choose a country",
    "No observation for this year",
    "Unverified input",
    "Access does not establish reliability, cost or quality.",
    "People without access per 100",
    "Members with data",
    "Change",
    "Source",
    "Country",
    "Year",
    "Compare with",
    "Explain",
    "Local analysis only. Your text stays on this device.",
    "No comparable baseline",
    "View evidence",
    "Indicator",
    "No clear percentage found",
    "Observed value",
    "Percentage points",
    "Check the original source and period before drawing conclusions.",
  ],
  [
    "Citoyen",
    "Professionnel",
    "Mon pays",
    "Projets",
    "Comparer les pays",
    "Interpréter les résultats",
    "Signaler un problème",
    "Écouter",
    "Coller les résultats",
    "Choisir un pays",
    "Aucune observation cette année",
    "Données non vérifiées",
    "L’accès ne garantit ni fiabilité, ni prix abordable, ni qualité.",
    "Personnes sans accès sur 100",
    "Membres avec données",
    "Évolution",
    "Source",
    "Pays",
    "Année",
    "Comparer avec",
    "Expliquer",
    "Analyse locale. Le texte reste sur cet appareil.",
    "Référence indisponible",
    "Voir les données",
    "Indicateur",
    "Aucun pourcentage clair",
    "Valeur observée",
    "Points de pourcentage",
    "Vérifiez la source et la période avant de conclure.",
  ],
  [
    "Cidadão",
    "Profissional",
    "Meu país",
    "Projetos",
    "Comparar países",
    "Interpretar resultados",
    "Comunicar um problema",
    "Ouvir",
    "Colar resultados",
    "Escolher país",
    "Sem dados neste ano",
    "Dados não verificados",
    "O acesso não mede fiabilidade, preço ou qualidade.",
    "Pessoas sem acesso por 100",
    "Membros com dados",
    "Variação",
    "Fonte",
    "País",
    "Ano",
    "Comparar com",
    "Explicar",
    "Análise local. O texto fica neste dispositivo.",
    "Sem referência comparável",
    "Ver dados",
    "Indicador",
    "Sem percentagem clara",
    "Valor observado",
    "Pontos percentuais",
    "Verifique a fonte e o período antes de tirar conclusões.",
  ],
  [
    "Mwananchi",
    "Mtaalamu",
    "Nchi yangu",
    "Miradi",
    "Linganisha nchi",
    "Fafanua matokeo",
    "Ripoti tatizo la maendeleo",
    "Sikiliza",
    "Bandika matokeo",
    "Chagua nchi",
    "Hakuna data ya mwaka huu",
    "Data haijathibitishwa",
    "Upatikanaji hauonyeshi uhakika, gharama au ubora.",
    "Watu wasio na huduma kati ya 100",
    "Nchi zenye data",
    "Mabadiliko",
    "Chanzo",
    "Nchi",
    "Mwaka",
    "Linganisha na",
    "Eleza",
    "Uchambuzi wa ndani. Maandishi hubaki kwenye kifaa.",
    "Hakuna msingi wa kulinganisha",
    "Angalia ushahidi",
    "Kiashiria",
    "Hakuna asilimia iliyo wazi",
    "Thamani",
    "Pointi za asilimia",
    "Thibitisha chanzo na kipindi kabla ya kuhitimisha.",
  ],
  [
    "مواطن",
    "متخصص",
    "بلدي",
    "المشاريع",
    "مقارنة البلدان",
    "تفسير النتائج",
    "الإبلاغ عن مشكلة تنموية",
    "استمع",
    "ألصق النتائج",
    "اختر بلداً",
    "لا توجد بيانات لهذا العام",
    "مدخلات غير موثقة",
    "لا يدل الوصول على الموثوقية أو السعر أو الجودة.",
    "أشخاص بلا خدمة لكل مئة",
    "دول لديها بيانات",
    "التغير",
    "المصدر",
    "البلد",
    "السنة",
    "مقارنة مع",
    "اشرح",
    "تحليل محلي. يبقى النص على جهازك.",
    "لا يوجد خط أساس للمقارنة",
    "عرض الأدلة",
    "المؤشر",
    "لا توجد نسبة واضحة",
    "القيمة المرصودة",
    "نقاط مئوية",
    "تحقق من المصدر والفترة قبل استخلاص النتائج.",
  ],
];
export const views = [
  [
    "Citizen explanation",
    "Research",
    "Policy",
    "Comparison",
    "Recommendations",
    "Executive summary",
  ],
  [
    "Explication simple",
    "Recherche",
    "Politique publique",
    "Comparaison",
    "Recommandations",
    "Synthèse",
  ],
  [
    "Explicação simples",
    "Pesquisa",
    "Política pública",
    "Comparação",
    "Recomendações",
    "Resumo",
  ],
  [
    "Maelezo rahisi",
    "Utafiti",
    "Sera",
    "Ulinganisho",
    "Mapendekezo",
    "Muhtasari",
  ],
  ["شرح مبسط", "بحث", "السياسات", "مقارنة", "توصيات", "ملخص تنفيذي"],
];
export function CitizenBar({ staff = false }: { staff?: boolean }) {
  const [country, set] = useState(
    localStorage.getItem("monitor-place") || "NGA",
  );
  const i = language(),
    t = words[i];
  function save(k: string, v: string) {
    localStorage.setItem("monitor-" + k, v);
    const link = document.querySelector<HTMLAnchorElement>("#edition-link");
    if (link) location.assign(link.href);
    else location.reload();
  }
  return (
    <div className="citizenBar" dir={i === 4 ? "rtl" : "ltr"} lang={langs[i]}>
      <select
        aria-label="Language"
        value={langs[i]}
        onChange={(e) => save("language", e.target.value)}
      >
        {["English", "Français", "Português", "Kiswahili", "العربية"].map(
          (name, n) => (
            <option key={name} value={langs[n]}>
              {name}
            </option>
          ),
        )}
      </select>
      <select
        aria-label="Viewing mode"
        value={professional() ? "professional" : "citizen"}
        onChange={(e) => save("view", e.target.value)}
      >
        <option value="citizen">{t[0]}</option>
        <option value="professional">{t[1]}</option>
      </select>
      <select
        aria-label={t[9]}
        value={country}
        onChange={(e) => {
          set(e.target.value);
          localStorage.setItem("monitor-place", e.target.value);
        }}
      >
        {countries.map((c) => (
          <option value={c.code} key={c.code}>
            {c.name}
          </option>
        ))}
      </select>
      <a href={"/countries/" + country}>{t[2]}</a>
      <a href="/projects">{t[3]}</a>
      <a href={"/rankings?country=" + country}>{t[4]}</a>
      <a href={"/interpret?country=" + country}>{t[5]}</a>
      <a href="/participate">{t[6]}</a>
      {professional() && (
        <>
          <a href="/indicators">Indicator exports</a>
          <a href="/framework">Methodology</a>
          {staff && <a href="/admin/research">Research tools</a>}
        </>
      )}
    </div>
  );
}
