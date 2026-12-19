// Entirely fictional observations. IDs identify local records, never external citations.
import { vocabulary } from "./classify.mjs";
const fixtures = {
  "Rural broadband rollout": ["West Africa", "households connected", 120, 120],
  "Solar energy access": ["East Africa", "solar installations", 86, 72],
  "Agricultural processing": [
    "West Africa",
    "operational facilities",
    14,
    null,
  ],
  "Primary healthcare access": ["Southern Africa", "clinics opened", 23, 23],
  "School connectivity": ["North Africa", "schools connected", 51, 51],
  "Regional trade corridors": [
    "Central Africa",
    "kilometres completed",
    null,
    null,
  ],
};
export const topics = vocabulary.map(([name, terms]) => {
  const [region, ...values] = fixtures[name];
  return [name, region, terms, ...values];
});
export const sources = [
  {
    id: "press",
    title: "Project bulletin",
    origin: "operator",
    stage: "Announced",
    approved: true,
  },
  {
    id: "wire",
    title: "News digest",
    origin: "operator",
    stage: "Announced",
    approved: true,
  },
  {
    id: "register",
    title: "Service register",
    origin: "registry",
    stage: "Operational",
    approved: true,
  },
  {
    id: "survey",
    title: "Field survey",
    origin: "survey",
    stage: "Operational",
    approved: true,
  },
  {
    id: "audit",
    title: "Follow-up audit",
    origin: "auditor",
    stage: "Operational",
    approved: true,
  },
  { id: "private", title: "Restricted archive", approved: false },
];
export function retrieve(source, topic, region, year) {
  const s = sources.find((x) => x.id === source && x.approved);
  if (!s) throw Error("Source denied");
  const row = topics.find(
    (t) => t[0] === topic && t[1] === region && year === 2026,
  );
  if (!row) return null;
  const value = {
    press: 200,
    wire: 200,
    register: row[4],
    survey: row[5],
    audit: null,
  }[source];
  if (value == null) return null;
  const passage = [topic, region, year, s.stage, row[3], value, s.origin].join(
    " | ",
  );
  return {
    ...s,
    passage,
    locator: "Table 1, row " + (topics.indexOf(row) + 1),
    edition: "synthetic-v1",
  };
}
