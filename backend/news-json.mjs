const text = { type: "string" },
  strings = { type: "array", items: text };
const object = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
export function newsSchema(full) {
  const facts = object(
    Object.fromEntries(
      [
        "project",
        "implementer",
        "funder",
        "location",
        "investment",
        "beneficiaries",
        "output",
        "date",
      ].map((k) => [k, strings]),
    ),
  );
  return object({
    language: text,
    english: text,
    translation: text,
    category: {
      type: "string",
      enum: ["Progress", "Setback", "Policy", "Other", "Unclear"],
    },
    stage: {
      type: "string",
      enum: [
        "Announced",
        "Planned",
        "Funded",
        "Implementation",
        "Commissioned",
        "Operational",
        "Completed",
        "Suspended",
        "Abandoned",
        "Unknown",
      ],
    },
    stageQuote: text,
    facts,
    goals: {
      type: "array",
      items: object({ id: { type: "integer" }, quote: text }),
    },
    ...(full
      ? {
          headline: text,
          passages: strings,
          periodQuotes: strings,
          limitations: text,
        }
      : {}),
  });
}
// Recover only transport formatting. Never infer missing quotes, numbers or braces.
export function parseNews(raw) {
  if (typeof raw !== "string") throw new SyntaxError();
  const value = raw
    .trim()
    .replace(/^\x60\x60\x60(?:json)?\s*(\{[\s\S]*\})\s*\x60\x60\x60$/i, "$1");
  const data = JSON.parse(
    value.replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g, (m) =>
      m === "," ? "" : m,
    ),
  );
  if (!data || Array.isArray(data) || typeof data !== "object")
    throw new SyntaxError();
  return data;
}
