// Findings are assembled from verified IDs. Model output cannot supply values or verdicts.
export function brief(m) {
  const refs = m.records
    .filter((r) => r.stage === "Operational")
    .map((r) => r.id);
  const gap =
    m.verdict === "Disputed"
      ? "Reconcile conflicting figures against the original measurement periods and definitions."
      : m.verdict === "Single origin"
        ? "Obtain a second independent operational record."
        : m.verdict === "Insufficient"
          ? "Obtain dated evidence of delivery before drawing conclusions."
          : "Check comparability and coverage before attributing impact.";
  const questions = [
    gap,
    "Check the baseline and denominator for the selected geography.",
    "Look for counterevidence from an independent audit.",
  ];
  if (m.alignment.links.length)
    questions.push(
      "Review the proposed goal against its official indicator definition.",
    );
  return { refs, questions, priority: 0 };
}
