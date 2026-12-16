import plan from "./publicFramework.json";
import { Reader } from "./ReadAloud";

// Short descriptive labels for navigation. The linked framework is authoritative.
const translations: Record<string, string[]> = {
  en: [
    "Goal",
    "Aspiration",
    ...plan.themes.map((t) => t.title),
    ...plan.goals.map((g) => g.title),
  ],
  fr: [
    "Objectif",
    "Aspiration",
    "Prospérité inclusive et durabilité",
    "Intégration continentale",
    "Gouvernance, droits et justice",
    "Paix et sécurité",
    "Identité culturelle et patrimoine commun",
    "Développement porté par les peuples",
    "Influence et partenariats mondiaux",
    "Niveau de vie et bien-être",
    "Éducation, compétences et innovation",
    "Santé et nutrition",
    "Transformation économique",
    "Productivité agricole",
    "Économie bleue",
    "Résilience climatique et durabilité",
    "Unité politique africaine",
    "Institutions financières et monétaires continentales",
    "Infrastructures continentales",
    "Démocratie, justice et droits",
    "Institutions et leadership efficaces",
    "Préservation de la paix et de la stabilité",
    "Mécanismes continentaux de paix",
    "Architecture africaine de paix et de sécurité",
    "Renouveau culturel africain",
    "Égalité des genres",
    "Autonomisation des jeunes et des enfants",
    "Partenariats internationaux et coexistence",
    "Financement du développement africain",
  ],
  pt: [
    "Objetivo",
    "Aspiração",
    "Prosperidade inclusiva e sustentabilidade",
    "Integração continental",
    "Governação, direitos e justiça",
    "Paz e segurança",
    "Identidade cultural e património comum",
    "Desenvolvimento liderado pelos povos",
    "Influência e parcerias globais",
    "Nível de vida e bem-estar",
    "Educação, competências e inovação",
    "Saúde e nutrição",
    "Transformação económica",
    "Produtividade agrícola",
    "Economia azul",
    "Resiliência climática e sustentabilidade",
    "Unidade política africana",
    "Instituições financeiras e monetárias continentais",
    "Infraestruturas continentais",
    "Democracia, justiça e direitos",
    "Instituições e liderança eficazes",
    "Preservação da paz e estabilidade",
    "Mecanismos continentais de paz",
    "Arquitetura Africana de Paz e Segurança",
    "Renovação cultural africana",
    "Igualdade de género",
    "Capacitação dos jovens e das crianças",
    "Parcerias internacionais e coexistência",
    "Financiamento do desenvolvimento africano",
  ],
  sw: [
    "Lengo",
    "Azma",
    "Ustawi jumuishi na uendelevu",
    "Ushirikiano wa bara",
    "Utawala, haki na usawa",
    "Amani na usalama",
    "Utambulisho wa kitamaduni na urithi wa pamoja",
    "Maendeleo yanayoongozwa na watu",
    "Ushawishi na ushirikiano wa kimataifa",
    "Hali ya maisha na ustawi",
    "Elimu, ujuzi na uvumbuzi",
    "Afya na lishe",
    "Mageuzi ya kiuchumi",
    "Tija ya kilimo",
    "Uchumi wa buluu",
    "Ustahimilivu wa tabianchi na uendelevu",
    "Umoja wa kisiasa wa Afrika",
    "Taasisi za fedha na sarafu za bara",
    "Miundombinu ya bara",
    "Demokrasia, haki na usawa",
    "Taasisi na uongozi bora",
    "Kudumisha amani na utulivu",
    "Mifumo ya amani ya bara",
    "Mfumo wa Amani na Usalama wa Afrika",
    "Uhuishaji wa utamaduni wa Afrika",
    "Usawa wa kijinsia",
    "Uwezeshaji wa vijana na watoto",
    "Ushirikiano wa kimataifa na kuishi pamoja",
    "Ufadhili wa maendeleo ya Afrika",
  ],
  ar: [
    "الهدف",
    "الطموح",
    "الازدهار الشامل والاستدامة",
    "التكامل القاري",
    "الحوكمة والحقوق والعدالة",
    "السلام والأمن",
    "الهوية الثقافية والتراث المشترك",
    "التنمية بقيادة الشعوب",
    "التأثير والشراكة العالمية",
    "مستوى المعيشة والرفاه",
    "التعليم والمهارات والابتكار",
    "الصحة والتغذية",
    "التحول الاقتصادي",
    "الإنتاجية الزراعية",
    "الاقتصاد الأزرق",
    "القدرة على تحمل تغير المناخ والاستدامة",
    "الوحدة السياسية الأفريقية",
    "المؤسسات المالية والنقدية القارية",
    "البنية التحتية القارية",
    "الديمقراطية والعدالة والحقوق",
    "المؤسسات والقيادة الفعالة",
    "صون السلام والاستقرار",
    "آليات السلام القارية",
    "الهيكل الأفريقي للسلم والأمن",
    "التجديد الثقافي الأفريقي",
    "المساواة بين الجنسين",
    "تمكين الشباب والأطفال",
    "الشراكات الدولية والتعايش",
    "تمويل التنمية الأفريقية",
  ],
};
export const goalPrompt = (lang: string) => translations[lang][0] + " 10";
export function lookupFramework(question: string) {
  const q = question
    .toLowerCase()
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));
  const match = q.match(
    /(?:^|\s)(goal|objectif|objetivo|lengo|الهدف|هدف|aspiration|aspiração|azma|الطموح|طموح)\s*(?:#|nº|رقم)?\s*(\d{1,2})(?!\d)/u,
  );
  if (!match) return null;
  const goal = [
    "goal",
    "objectif",
    "objetivo",
    "lengo",
    "الهدف",
    "هدف",
  ].includes(match[1]);
  const n = Number(match[2]);
  const theme = plan.themes.find(
    (t) => t.id === (goal ? plan.goals.find((g) => g.id === n)?.aspiration : n),
  );
  return theme ? { aspiration: theme.id, goal: goal ? n : null } : null;
}
export function AgendaAnswer({
  question,
  lang,
  label,
}: {
  question: string;
  lang: string;
  label: string;
}) {
  const result = lookupFramework(question)!;
  const t = translations[lang];
  const heading =
    t[1] + " " + result.aspiration + " · " + t[1 + result.aspiration];
  const lines = plan.goals
    .filter(
      (g) =>
        g.aspiration === result.aspiration &&
        (!result.goal || g.id === result.goal),
    )
    .map((g) => t[0] + " " + g.id + " · " + t[8 + g.id]);
  return (
    <>
      <h2>{heading}</h2>
      {lines.map((l) => (
        <p key={l} className="answerIntro">
          {l}
        </p>
      ))}
      <Reader
        parts={[{ text: [heading, ...lines].join("\n"), lang }]}
        label={label}
      />
      <a href={plan.goalsURL} rel="noreferrer" target="_blank">
        Agenda 2063 · AU ↗
      </a>
    </>
  );
}
