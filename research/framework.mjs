// Editorial summaries. IDs correspond to the AU goals table, not a new indicator series.
const themes = [
  [
    "Inclusive prosperity and sustainability",
    "At least middle-income status in every member state",
  ],
  ["Continental integration", "Greater integration and connectivity"],
  ["Governance, rights and justice", "Responsive public institutions"],
  ["Peace and security", "Amicable conflict resolution"],
  [
    "Cultural identity and shared heritage",
    "Promotion of African cultures and values",
  ],
  ["People-led development", "More empowered and productive citizens"],
  ["Global influence and partnership", "Stronger influence in global affairs"],
];
const labels = [
  [
    1,
    "Living standards and well-being",
    "poverty income housing sanitation jobs hunger livelihoods",
  ],
  [
    1,
    "Education, skills and innovation",
    "school schools learning education literacy teachers students classroom skills innovation",
  ],
  [
    1,
    "Health and nutrition",
    "clinics health healthcare medical hospitals vaccines nutrition maternal mortality",
  ],
  [
    1,
    "Economic transformation",
    "industry manufacturing processing factories industrialization tourism diversification value addition",
  ],
  [
    1,
    "Agricultural productivity",
    "farm farming agriculture agricultural crops harvest irrigation yields",
  ],
  [1, "Blue economy", "ocean marine fisheries fishing coastal aquaculture"],
  [
    1,
    "Climate resilience and sustainability",
    "environment climate renewable solar emissions carbon forests resilience",
  ],
  [
    2,
    "African political unity",
    "federation political unity integration union borders",
  ],
  [
    2,
    "Continental finance and monetary institutions",
    "currency monetary central banks banking",
  ],
  [
    2,
    "Continental infrastructure",
    "broadband internet telecommunications telecom digital network connectivity roads transport corridors corridor railway electricity grid power energy infrastructure",
  ],
  [
    3,
    "Democracy, justice and rights",
    "democracy elections justice courts rights law",
  ],
  [
    3,
    "Effective institutions and leadership",
    "leadership municipalities institutions governance transparency accountability",
  ],
  [4, "Preserving peace and stability", "stability security peace prevention"],
  [
    4,
    "Continental peace mechanisms",
    "conflicts resolution mediation peacebuilding",
  ],
  [4, "African Peace and Security Architecture", "apsa standby early warning"],
  [
    5,
    "African cultural renewal",
    "heritage museums languages cultural culture arts creative",
  ],
  [6, "Gender equality", "women gender girls equality"],
  [6, "Youth and child empowerment", "youth children child young empowerment"],
  [
    7,
    "International partnerships and coexistence",
    "diplomacy international partnerships global influence",
  ],
  [
    7,
    "Financing African development",
    "tax revenue financing capital markets domestic resources",
  ],
];
export const framework = {
  version: "AU-STYIP-2024.1",
  start: 2024,
  end: 2033,
  targets: [
    {
      id: "M1-E3",
      moonshot: 1,
      title: "Households with electricity access",
      target: "80%",
      page: 27,
    },
    {
      id: "M2-B1",
      moonshot: 2,
      title: "Population with access to at least 6 Mb/s internet",
      target: "80%",
      page: 33,
    },
    {
      id: "M2-A1",
      moonshot: 2,
      title: "Progress on inter-African road connections",
      target: "≥80%",
      page: 33,
    },
    {
      id: "M2-A2",
      moonshot: 2,
      title: "Progress on inter-African rail connections",
      target: "≥50%",
      page: 33,
    },
  ],
  goalsURL: "https://www.au.int/en/agenda2063/goals",
  planURL:
    "https://au.int/sites/default/files/newsevents/workingdocuments/43517-wd-Agenda_2063_STYIP_Feb_2024_Launch_Version.pdf#page=22",
  themes: themes.map(([title, moonshot], i) => ({
    id: i + 1,
    title,
    moonshot,
  })),
  goals: labels.map(([aspiration, title], i) => ({
    id: i + 1,
    aspiration,
    title,
  })),
};
// Multinomial naive Bayes with uniform priors and additive smoothing.
// Each editorial topic lexicon is one training document. Abstain on sparse or tied evidence.
const tokens = (s) => [...new Set(s.toLowerCase().match(/[a-z]+/g) ?? [])];
const training = labels.map(([, title, terms]) => tokens(title + " " + terms));
const vocab = new Set(training.flat());
const stop = new Set([
  "and",
  "the",
  "of",
  "in",
  "for",
  "african",
  "africa",
  "development",
  "continental",
  "public",
  "regional",
  "access",
]);
export function mapObjective(objective, year) {
  const features = tokens(objective).filter(
    (x) => vocab.has(x) && !stop.has(x),
  );
  const ranked = training
    .map((doc, i) => {
      const matches = features.filter((w) => doc.includes(w));
      const score = features.reduce(
        (sum, w) =>
          sum +
          Math.log(
            ((doc.includes(w) ? 1 : 0) + 0.05) /
              (doc.length + 0.05 * vocab.size),
          ),
        0,
      );
      return { goal: i + 1, matches, score };
    })
    .filter((x) => x.matches.length)
    .sort((a, b) => b.score - a.score);
  const top = ranked[0]?.matches.length ?? 0;
  const candidates = ranked
    .filter((x) => x.matches.length >= Math.max(1, top - 1))
    .slice(0, 3);
  const links = candidates.map(({ goal, matches }) => {
    const aspiration = framework.goals[goal - 1].aspiration;
    return {
      goal,
      aspiration,
      moonshot:
        year >= framework.start && year <= framework.end ? aspiration : null,
      matches,
    };
  });
  return {
    version: framework.version,
    method: "NB-en-v1",
    links,
    status: !links.length
      ? "Unmapped"
      : links.length > 1
        ? "Ambiguous"
        : "Proposed",
  };
}
