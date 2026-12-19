import { test } from "node:test";
import assert from "node:assert/strict";
import { extract } from "../backend/news-analysis.mjs";

// Synthetic, hand-labelled validation examples. These assess the parser,
// not the semantic accuracy of a commercial model.
const examples = [
  ["en", "12 schools opened", "12 schools", "opened"],
  ["fr", "12 écoles ouvertes", "12 écoles", "ouvertes"],
  ["ar", "افتتاح ١٢ مدارس", "١٢ مدارس", "افتتاح"],
  ["pt", "12 escolas abertas", "12 escolas", "abertas"],
  ["sw", "Shule 12 zimefunguliwa", "Shule 12", "zimefunguliwa"],
];
for (const [language, title, quote, stageQuote] of examples) {
  test("synthetic multilingual extraction · " + language, () => {
    const source = { title, summary: "-", published: "2026-01-01" };
    const draft = {
      language,
      english: "12 schools opened",
      translation: title,
      category: "Progress",
      stage: "Operational",
      stageQuote,
      facts: { output: [quote] },
      goals: [{ id: 2, quote }],
    };
    const positive = [
      draft,
      { ...draft, facts: { output: [quote.normalize("NFD")] } },
    ];
    const negative = [
      { ...draft, english: "21 schools opened" },
      {
        ...draft,
        facts: { output: [quote.replace("12", "2").replace("١٢", "٢")] },
      },
      { ...draft, stageQuote: "not in this article" },
      { ...draft, goals: [{ id: 21, quote }] },
      { ...draft, goals: [{ id: 2, quote: "unrelated" }] },
      { ...draft, category: "Other" },
      { ...draft, score: 100 },
      { ...draft, english: "12 schools <script>" },
      {
        ...draft,
        translation: "21",
        english: language === "en" ? "21" : draft.english,
      },
    ];
    const accept = (candidate) => {
      try {
        const out = extract(source, candidate, language);
        return (
          out.facts.output?.[0] === quote &&
          out.goals[0]?.id === 2 &&
          out.stageQuote === stageQuote &&
          out.translation === title
        );
      } catch {
        return false;
      }
    };
    const tp = positive.filter(accept).length;
    const fp = negative.filter((r) => {
      try {
        extract(source, r, language);
        return true;
      } catch {
        return false;
      }
    }).length;
    assert.equal(tp, positive.length);
    assert.equal(fp, 0);
    assert.equal(tp / (tp + fp), 1);
    assert.equal(tp / positive.length, 1);
  });
}
