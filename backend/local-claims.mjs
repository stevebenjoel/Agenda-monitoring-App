import series from "../data/indicators.json" with { type: "json" };
import { members } from "../data/members.mjs";
import { agencies, institution } from "./institutions-index.mjs";
import { registry } from "./registry.mjs";
import { cleanUrl } from "./feeds.mjs";

const catalog = new Map(series.map((m) => [m.code, m]));
const stages = [
  ["Cancelled", /\b(cancelled|canceled|annulé|cancelado)\b/i],
  ["Delayed", /\b(delayed|postponed|suspended|reporté|adiado)\b/i],
  [
    "Proposed",
    /\b(plan(?:s|ned)?|proposed|target|expected|will|forecast|projected)\b/i,
  ],
  ["Approved", /\b(approved|funded|financed|approuvé|aprovado)\b/i],
  [
    "Under way",
    /\b(construction began|under construction|launched|started|iniciado)\b/i,
  ],
  [
    "Completed",
    /\b(completed|commissioned|opened|delivered|inaugurated|inaugurado|inaugurée?)\b/i,
  ],
];
const negative =
  /\b(not|never|denied|failed|no|pas|não|sin|jamais|nunca|bado|haijafunguliwa|hakuna)\b|(?<!\p{L})(لم|ليس|لا)(?!\p{L})/iu;
// Unicode boundaries also handle accented endings and Arabic script.
const milestones = {
  Cancelled: "annulé|annulée|cancelada|imefutwa|ألغيت",
  Delayed: "reporté|reportée|adiada|imeahirishwa|تأجيل",
  Proposed: "prévu|prévue|proposé|previsto|planejado|inatarajiwa|سيتم",
  Approved: "approuvé|approuvée|aprovada|imeidhinishwa|اعتماد",
  "Under way": "lancé|lancée|iniciada|imeanza|بدأت",
  Completed:
    "achevé|achevée|concluído|concluída|inaugurada|imefunguliwa|imekamilika|zimejengwa|افتتاح|افتتح|افتتحت",
};
const localized = stages.map(
  ([name]) =>
    new RegExp("(?<!\\p{L})(" + milestones[name] + ")(?!\\p{L})", "iu"),
);
const aliases = new Map();
for (const m of series) {
  const k = m.name.toLowerCase();
  aliases.set(k, aliases.has(k) ? null : m.code);
}
// Keep numbers and milestones tentative. Only an explicit indicator label with a
// single place, reporting period and value in one field can trigger comparison.
export function extractClaim(s, now) {
  const fields = [s.title, s.summary]
    .filter((v) => v && v !== "-")
    .map((v) => v.replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " "));
  const text = fields.join(" ");
  const dates = [
    ...new Set(text.match(/\b(?:19|20)\d{2}(?:-\d\d-\d\d)?\b/g) || []),
  ].slice(0, 4);
  const amounts = [
    ...new Set(
      text.match(
        /(?<![\p{L}\p{N}.,٫])(?:USD |EUR )?[+−-]?\p{Nd}+(?:[.,٫]\p{Nd}+)*\s*(?:[%٪]|MW|GW|km|hectares?|households?|schools?|jobs|people|students|patients|million|billion|écoles?|escolas?|ménages|famílias|madarasa|wanafunzi|مدارس|مدرسة|مستشفيات)(?!\p{L})/giu,
      ) || [],
    ),
  ]
    .filter((v) => v.length <= 48)
    .slice(0, 5);
  const hits = stages.filter(
    ([, rx], i) => rx.test(text) || localized[i].test(text),
  );
  const uncertain = negative.test(text) || hits.length > 1;
  const result = {
    dates,
    amounts,
    stage: uncertain ? "Check context" : hits[0]?.[0] || "-",
  };
  if (
    uncertain ||
    hits.length ||
    amounts.length > 1 ||
    dates.length !== 1 ||
    dates[0].length !== 4 ||
    Number(dates[0]) > new Date(now).getUTCFullYear() ||
    Number(dates[0]) < 2000
  )
    return result;
  const geographicText =
    " " + text.toLowerCase().replace(/[.,;:()!?]/g, " ") + " ";
  const places = members.filter((m) =>
    geographicText.includes(" " + m.name.toLowerCase() + " "),
  );
  // Permit punctuation between fields without treating a scope tag as a location.
  const place = members.find((m) => m.code === s.country);
  if (
    !place ||
    places.some(
      (m) => m.code !== s.country && !place.name.endsWith(" " + m.name),
    )
  )
    return result;
  for (const field of fields) {
    const prefix = place.name + " " + dates[0] + " ";
    let line = field
      .replace(/^([^:,]{2,40})[:,]\s+(?=\d{4}\b)/, "$1 ")
      .replace(/^(.*?\b\d{4})[:,]\s+/, "$1 ")
      .replace(/ (?:a atteint|atingiu|ilifikia|بلغ) (?=\d)/u, " = ")
      .replace(/(\d),(\d{1,2})\s*%$/, "$1.$2%");
    const ending =
      /^(.+?) (?:was|reached|stood at) (\d+(?:\.\d+)?%) in (.+?) in (\d{4})\.?$/.exec(
        field,
      );
    if (ending && ending[3] === place.name && ending[4] === dates[0])
      line = prefix + ending[1] + " " + ending[2];

    if (!line.startsWith(prefix)) continue;
    const match =
      /^(.{2,250}?)\s+(?:(?:was|reached|stood at|=)\s+)?(0|[1-9]\d{0,12})(\.\d{1,8})?\s*(%|[A-Za-z_]{1,32})\.?$/.exec(
        line.slice(prefix.length),
      );
    if (!match) continue;
    const metric = catalog.has(match[1])
      ? match[1]
      : aliases.get(match[1].toLowerCase());
    if (!metric) continue;
    if (result.metric) return { dates, amounts, stage: "Check context" };
    Object.assign(result, {
      metric,
      year: Number(dates[0]),
      value: match[2] + (match[3] || ""),
      unit: match[4],
    });
  }
  return result;
}
const family = (host, root) => host === root || host.endsWith("." + root);
const group = (agency) =>
  [
    "UN",
    "UNICEF",
    "WHO",
    "ILO",
    "UNESCO",
    "UNFPA",
    "UNEP",
    "UNDP",
    "UNHCR",
    "UNECA",
    "WFP",
    "FAO",
    "IFAD",
  ].includes(agency)
    ? "UN"
    : agency;
const related = (host, agency, url) => {
  const root = agencies[agency] || new URL(url).hostname.replace(/^www\./, "");
  return (
    family(host, root) ||
    family(root, host) ||
    group(institution(host)) === group(agency)
  );
};
export async function compareClaim(
  db,
  signal,
  primary,
  now,
  cache = new Map(),
) {
  const { claim: c, host, country } = signal;
  const m = catalog.get(c.metric);
  if (
    !m ||
    !Number.isFinite(Number(c.value)) ||
    !members.some((x) => x.code === country)
  )
    return [];
  const findings = [];
  function add(agency, observed, url) {
    if (Number.isFinite(observed))
      findings.push({
        agency,
        observed,
        url,
        result: observed === Number(c.value) ? "Consistent" : "Conflict",
      });
  }
  if (!related(host, m.provider)) {
    if (!cache.has(m.code) && cache.size < 10)
      cache.set(m.code, registry(db, m.code));
    const data = await cache.get(m.code);
    const unit =
      data?.unit === "PERCENT"
        ? "%"
        : data?.unit ||
          (m.provider === "WDI" && m.name.includes("%") ? "%" : "");
    if (
      data?.origin === "Worker" &&
      data.state === "Current" &&
      unit === c.unit &&
      Date.parse(data.updated) <= now
    ) {
      const url =
        m.provider === "WDI"
          ? "https://data.worldbank.org/indicator/" + m.code
          : "https://unstats.un.org/SDGAPI/v1/sdg/Series/Data?seriesCode=" +
            m.code;
      add(m.provider, data.values?.[country]?.[c.year], url);
    }
  }
  for (const s of primary) {
    if (
      s.metric !== c.metric ||
      s.country !== country ||
      s.year !== c.year ||
      s.unit !== c.unit ||
      s.state !== "Reviewed" ||
      !(Date.parse(s.expires) > now) ||
      !cleanUrl(s.url) ||
      !Object.hasOwn(agencies, s.agency) ||
      (agencies[s.agency] &&
        !family(new URL(s.url).hostname, agencies[s.agency])) ||
      !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s.amount) ||
      related(host, s.agency, s.url)
    )
      continue;
    if (
      !findings.some((f) => f.url === s.url && f.observed === Number(s.amount))
    )
      add(s.agency, Number(s.amount), s.url);
  }
  return findings;
}

// This private, recomputed brief never becomes a score or publication.
export function evidenceBrief({ claim, comparisons, country }) {
  const metric = catalog.get(claim.metric);
  const families = new Set(
    comparisons.map((c) =>
      group(institution(new URL(c.url).hostname) || c.agency),
    ),
  );
  const status = comparisons.some((c) => c.result === "Conflict")
    ? "Investigate conflict"
    : families.size >= 2
      ? "Review agreement"
      : families.size
        ? "One source family"
        : "Needs evidence";
  return {
    status,
    families: families.size,
    summary:
      metric && comparisons.length
        ? [
            country,
            claim.year,
            metric.name,
            claim.value + " " + claim.unit,
            metric.goal ? "Goal " + metric.goal : "",
          ]
            .filter(Boolean)
            .join(" · ")
        : null,
  };
}
