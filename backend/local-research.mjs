import { framework, mapObjective } from "../research/framework.mjs";
import { analysisId, storyDigest, normal } from "./news-projects.mjs";
import { key, iso } from "./spending.mjs";

// Triage signals never confer evidentiary status. Preserve figures and negation
// in the separate content key even though keyword matching folds accents.
const sectors = [
  [
    "Energy",
    /\b(solar|solaires?|solares|electricity|electricite|eletricidade|power grid|energy|energie|energia|umeme|nishati|renewables?)\b|كهرباء|طاقة|شمسية/u,
  ],
  [
    "Service access",
    /\b(access reached|household access|service coverage|access rate)\b/u,
  ],
  [
    "Health and services",
    /\b(health|hospital\w*|clinics?|water|sanitation|sante|saude|eau|agua|afya|maji|vaccin\w*)\b|صحة|مياه|مستشفى/u,
  ],
  [
    "Education",
    /\b(schools?|education|training|ecoles?|educacao|escolas?|elimu|shule|universit\w*)\b|تعليم|مدرسة/u,
  ],
  [
    "Infrastructure",
    /\b(roads?|rail\w*|bridges?|internet|broadband|infrastructure\w*|routes?|estradas?|transporte|transport|bandari|barabara|reli|mtandao)\b|طرق|الإنترنت|النقل/u,
  ],
  [
    "Livelihoods",
    /\b(farm\w*|agricultur\w*|poverty|employment|jobs|food|emploi\w*|pauvrete|emprego\w*|pobreza|kilimo|ajira|chakula)\b|زراعة|الفقر|وظائف/u,
  ],
  [
    "Culture and inclusion",
    /\b(cultur\w*|heritage|patrimoine|urithi|youth|women|jeunesse|femmes|mulheres|jovens|wanawake|vijana|disability)\b|الشباب|المرأة|التراث/u,
  ],
  [
    "Partnerships and finance",
    /\b(partnerships?|financing|financement|financiamento|uwekezaji|afcfta|integration|cooperation|cooperacao)\b|تمويل|الشراكة/u,
  ],
  [
    "Climate and governance",
    /\b(climat\w*|drought|flood\w*|peace|governance|gender|trade|democracy|paix|gouvernance|paz|comercio|amani|biashara|mazingira)\b|المناخ|سلام|التجارة/u,
  ],
];
const action =
  /\b(survey\w*|install\w*|open\w*|complet\w*|built|launch\w*|expand\w*|connect\w*|approv\w*|fund\w*|invest\w*|deliver\w*|declin\w*|increas\w*|reduc\w*|delay\w*|cancel\w*|implementation|inaugur\w*|acheve\w*|finance\w*|constr\w*|conclu\w*|instal\w*|abri\w*|imezindua|imefungua|kujenga|kujengwa)\b|افتتاح|افتتح|تدشين|تمويل|انجاز|إنجاز/u;
const day = 86400000;
export function screen(s, content) {
  const raw =
    content ?? [s.title, s.summary].filter((x) => x && x !== "-").join(" ");
  const prose = raw.replace(/https?:\/\/\S+/gu, " ");
  const text = normal(prose);
  const topics = sectors
    .filter(([, rx]) => rx.test(text))
    .map(([name]) => name);
  const goals = mapObjective(text, Number(s.published?.slice(0, 4)))
    .links.filter((g) => new Set(g.matches).size >= 2)
    .map((g) => g.goal);
  const quantities = Array.from(
    prose.matchAll(
      /(?<![\p{L}\p{N}.,٫٬])(?:[+−-]\s*)?\p{N}+(?:[.,٫٬\u00a0\u202f]\p{N}+)*\s*(?:[%٪]|(?:MW|kW|GW|km|hectares?|families|familles|familias|households|schools?|panels?|panneaux|people|students|jobs|patients|pupils|wanafunzi|familia|personnes|pessoas|طالب|أسرة)(?!\p{L}))/giu,
    ),
    (m) => m[0],
  )
    .filter((q) => q.length <= 50)
    .slice(0, 5);
  const measured = /\p{N}/u.test(prose.replace(/\b(?:19|20)\d{2}\b/g, ""));
  const event =
    action.test(text) ||
    (!!content &&
      /\b(survey|reported|findings|observations)\b/u.test(normal(s.title)));
  const reason =
    text.length < 24
      ? "Insufficient context"
      : !topics.length && !goals.length
        ? "No development signal"
        : !measured && !event
          ? "No measure or action"
          : "Candidate";
  return {
    ...entities(content ? { title: prose } : s),
    reason,
    topics,
    goals,
    quantities,
    measured,
    event,
    priority: reason === "Candidate" ? 1 + Number(measured) + Number(event) : 0,
  };
}
const compact = (s) => s.normalize("NFC").replace(/\s+/gu, " ").trim();
export function copyKey(s) {
  const headline = compact(s.title),
    summary = compact(s.summary);
  // Typographic variants are duplicates only. Do not strip attribution,
  // changed measures or potentially meaningful headline suffixes.
  const title = headline
    .replace(/[“”]/gu, '"')
    .replace(/[‘’]/gu, "'")
    .replace(/[–—]/gu, "-");
  return key(
    "excerpt-v1",
    framework.version,
    s.country,
    s.published.slice(0, 10),
    title,
    summary,
  );
}
export function current(s, job) {
  return (
    !!s &&
    job.story === s.$id &&
    analysisId(s) === job.$id &&
    s.digest === job.digest &&
    storyDigest(s) === s.digest
  );
}
export function reusable(s, job, other, target, model, now) {
  if (
    !job ||
    job.state !== "Draft" ||
    !current(other, job) ||
    copyKey(other) !== copyKey(s) ||
    job.model !== model
  )
    return;
  const age = now - Date.parse(job.completed);
  if (!(age >= 0 && age < 14 * day)) return;
  try {
    const d = JSON.parse(job.body);
    if (
      d.version === framework.version &&
      d.target === target &&
      typeof d.english === "string" &&
      d.english.length
    )
      return d;
  } catch {}
}
export function reuseKey(s, target, model) {
  return key(copyKey(s), target, model);
}
export async function remember(t, s, job, at) {
  let draft;
  try {
    draft = JSON.parse(job.body);
  } catch {
    return;
  }
  if (!draft?.target || !reusable(s, job, s, draft.target, job.model, at))
    return;
  await indexSignals(t, s, job, draft.target);
  const id = reuseKey(s, draft.target, job.model),
    prior = await t.get("researchReuse", id);
  if (
    prior?.completed >= job.completed ||
    (prior?.completed === "-" && prior.job !== job.$id)
  )
    return;
  await t[prior ? "patch" : "add"]("researchReuse", id, {
    job: job.$id,
    completed: job.completed,
    indexed: iso(at),
  });
}
export function sameText(a, b) {
  return (
    compact(a.title) === compact(b.title) &&
    compact(a.summary) === compact(b.summary)
  );
}

// Conservative equivalence classes. Preserve word order, negations, figures and units.
const synonyms = new Map(
  [
    "opens inaugurates",
    "launched unveiled",
    "builds constructs",
    "completed finished",
    "inaugure ouvre",
    "inaugura abre",
    "receives obtains",
    "provides supplies",
    "funds finances",
    "financed funded",
    "allocated earmarked",
    "begins starts",
    "commenced started",
    "restores reinstates",
    "construit bâtit",
    "finance subventionne",
    "inicia começa",
    "financia custeia",
    "imefungua imezindua",
    "افتتح دشن",
  ].flatMap((g) => g.split(" ").map((w) => [w, g.split(" ")[0]])),
);
function concepts(title) {
  return title
    .normalize("NFC")
    .replace(/[\p{L}]+/gu, (w) => synonyms.get(w.toLowerCase()) || w)
    .replace(/\s+/g, " ")
    .trim();
}
export function signalKeys(s, target) {
  const ids = [key("validated", copyKey(s), target)];
  if (s.summary?.length >= 70 && s.title.split(/\s+/).length >= 4)
    ids.push(
      key(
        "semantic",
        s.source,
        s.publisherUrl || "-",
        s.country,
        s.published.slice(0, 10),
        target,
        concepts(s.title),
        s.summary,
      ),
    );
  return ids;
}
export async function indexSignals(t, s, j, target) {
  for (const id of signalKeys(s, target)) {
    const prev = await t.get("researchSignals", id);
    if (!prev || prev.completed < j.completed)
      await t[prev ? "patch" : "add"]("researchSignals", id, {
        job: j.$id,
        completed: j.completed,
      });
  }
}

export function entities(s) {
  const text = [s.title, s.summary].join("\n");
  const names = (pattern) =>
    [
      ...new Set(
        [...text.matchAll(pattern)]
          .map((m) => m[0].trim())
          .filter((v) => v.length <= 110),
      ),
    ].slice(0, 4);
  return {
    institutions: names(
      /(?:Ministry|Department|Ministère|Ministério|Wizara)(?: (?:of|de|da|do|des|ya|and|et|du|la|[\p{Lu}][\p{L}-]*)){1,6}|(?:\p{Lu}[\p{L}-]* ){1,5}(?:Bank|Authority|Agency|University|Commission|Fund)\b|وزارة(?: [\p{Script=Arabic}]+){1,3}/gu,
    ),
    projects: names(
      /(?:\p{Lu}[\p{L}-]* ){1,5}(?:Project|Programme|Initiative|Dam|Corridor|Plant)\b|(?:Projet|Projeto|Mradi|Project)(?: \p{Lu}[\p{L}-]*){1,4}|مشروع(?: [\p{Script=Arabic}]+){1,3}/gu,
    ),
  };
}
