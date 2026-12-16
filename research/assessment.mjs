import { createHash } from "node:crypto";
export const criteria = [
  [
    "Outcomes",
    "Verified increase from baseline divided by planned increase",
    30,
  ],
  [
    "Alignment",
    "Documented commitments mapped to reviewed goals divided by applicable commitments",
    20,
  ],
  [
    "Inclusion",
    "Unduplicated eligible beneficiaries reached divided by eligible target population",
    15,
  ],
  [
    "Sustainability",
    "Outputs still operating after 12 months divided by outputs due for review",
    15,
  ],
  ["Transparency", "Verified disclosures divided by required disclosures", 10],
  [
    "Scalability",
    "Successful replications divided by planned replications",
    10,
  ],
].map(([title, definition, weight], index) => ({
  title,
  definition,
  weight,
  index,
}));
export const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function check(ok, message = "Invalid request") {
  if (!ok) {
    const error = Error(message);
    error.name = "ImpactError";
    throw error;
  }
}
export function text(value, min = 5, max = 500) {
  check(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.length <= max &&
      !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value),
    "Check text length and formatting.",
  );
  check(
    !/@|(?:\d[ -]?){9,}|-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/.test(value),
    "Remove private contact details and precise coordinates.",
  );
  return value.trim();
}
export function rubric(input, version, topics) {
  const { weights, scope, excludeScale } = input;
  check(
    scope === "All sectors" || topics.includes(scope),
    "Unknown methodology scope.",
  );
  check(
    Array.isArray(weights) &&
      weights.length === 6 &&
      weights.every((n) => Number.isInteger(n) && n > 0 && n <= 100) &&
      weights.reduce((a, b) => a + b, 0) === 100,
    "Enter six positive integer weights totalling 100.",
  );
  check(
    typeof excludeScale === "boolean" &&
      (!excludeScale || scope !== "All sectors"),
    "Scalability can be excluded only by a sector-specific rule.",
  );
  return {
    scope,
    version,
    weights: [...weights],
    excludeScale,
    rationale: text(input.rationale),
    formula: "ADII-local-1",
  };
}
export function reading(input) {
  const { criterion, actual, target, baseline } = input;
  check(
    Number.isInteger(criterion) && criteria[criterion],
    "Select a criterion.",
  );
  check(
    [actual, target, baseline].every(
      (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e9,
    ) && target > baseline,
    "Use nonnegative counts with a target above baseline.",
  );
  check(
    criterion === 0 || baseline === 0,
    "Baseline applies to outcomes only.",
  );
  check(
    criterion === 0 || actual <= target,
    "Verified count cannot exceed the eligible total.",
  );
  return {
    criterion,
    actual,
    target,
    baseline,
    locator: text(input.locator, 3, 180),
  };
}
export function evaluate(rule, org, project, period, items, graphHash) {
  const issues = [];
  if (!rule) issues.push("Freeze a methodology for this sector.");
  if (org.status !== "Identity reviewed")
    issues.push("Review the institution identity in Institutions.");
  if (project.conflict) issues.push("Resolve conflicting project reports.");
  if (!project.stages.some((x) => ["Completed", "Implementation"].includes(x)))
    issues.push("Delivery must be under implementation or completed.");
  const rows = criteria.map(({ index }) => {
    const applicable = !(index === 5 && rule?.excludeScale);
    const docs = items.filter(
      (x) =>
        x.org === org.id &&
        x.project === project.id &&
        x.period === period &&
        x.type === "Document" &&
        x.status === "Verified" &&
        x.measure?.criterion === index,
    );
    const distinct = new Set(
      docs.map((x) =>
        JSON.stringify([
          x.measure.actual,
          x.measure.target,
          x.measure.baseline,
        ]),
      ),
    );
    const valid = applicable && distinct.size === 1;
    const m = valid ? docs[0].measure : null;
    const value = m
      ? Math.max(
          0,
          Math.min(
            100,
            (100 * (m.actual - m.baseline)) / (m.target - m.baseline),
          ),
        )
      : null;
    const citations = applicable
      ? docs
          .map((x) => ({
            id: x.id,
            hash: x.hash,
            measure: x.measure,
            reviewer: x.history.at(-1).desk,
            reviewed: x.history.at(-1).at,
          }))
          .sort((a, b) => a.id.localeCompare(b.id))
      : [];
    return {
      index,
      weight: rule?.weights[index] ?? criteria[index].weight,
      applicable,
      value,
      citations,
      state: !applicable
        ? "Excluded"
        : valid
          ? "Supported"
          : distinct.size
            ? "Conflicting"
            : "Missing",
    };
  });
  const required = rows.filter((x) => x.applicable);
  const covered = required.filter((r) => r.value !== null);
  const denominator = required.reduce((n, r) => n + r.weight, 0);
  const weightCovered = covered.reduce((n, r) => n + r.weight, 0);
  if (covered.length !== required.length)
    issues.push(
      "Missing or conflicting mandatory evidence. No score is issued.",
    );
  const score = issues.length
    ? null
    : Math.round(
        (100 * covered.reduce((n, r) => n + r.value * r.weight, 0)) /
          denominator,
      ) / 100;
  const snapshot = {
    org: org.id,
    name: org.name,
    project: project.id,
    title: project.name,
    topic: project.topic,
    period,
    rule: rule ?? null,
    graphHash,
    rows,
    issues,
    score,
    denominator,
    weightCovered,
  };
  return { ...snapshot, hash: digest(snapshot) };
}
