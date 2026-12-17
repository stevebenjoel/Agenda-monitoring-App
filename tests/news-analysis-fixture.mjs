import { analysisSettings } from "../backend/news-analysis.mjs";
export const news = {
  hosts: new Set(["press.example"]),
  read: async () => ({
    body: '<feed><entry><title>Projet solaire au Sénégal</title><summary>Énergie locale a installé 12 panneaux à Dakar pour 30 familles.</summary><link href="/solar"/></entry></feed>',
  }),
};
export const settings = {
  policy: {
    model: "fixture",
    input: 1,
    output: 2,
    daily: 50000,
    monthly: 70000,
    perUser: 30000,
    perRun: 15000,
    calls: 4,
  },
  url: "https://model.example/chat",
  secret: "dummy-value",
};
export const env = {
  ARD_NEWS_AI_ENABLED: "true",
  ARD_NEWS_AI_HOSTS: "press.example",
  ARD_NEWS_TRANSLATION: "ar",
};
export const analysis = analysisSettings(env, settings, news);
export const result = {
  language: "fr",
  english:
    "Solar project in Senegal. Énergie locale installed 12 panels in Dakar for 30 families.",
  translation:
    "مشروع الطاقة الشمسية في السنغال. ركبت شركة الطاقة المحلية 12 لوحاً في داكار لصالح 30 أسرة.",
  category: "Progress",
  stage: "Implementation",
  stageQuote: "a installé",
  facts: {
    project: ["Projet solaire"],
    implementer: ["Énergie locale"],
    location: ["Dakar"],
    beneficiaries: ["30 familles"],
    output: ["12 panneaux"],
  },
  goals: [{ id: 7, quote: "Projet solaire" }],
};
export const answer = (draft = result, tokens = 320) =>
  Response.json({
    usage: { prompt_tokens: 900, completion_tokens: tokens },
    choices: [{ message: { content: JSON.stringify(draft) } }],
  });
