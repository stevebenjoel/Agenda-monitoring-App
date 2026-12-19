// Only search vocabulary is needed by hosted missions.
export const vocabulary = [
  [
    "Rural broadband rollout",
    "broadband telecom telecommunications internet connectivity digital network fibre households",
  ],
  [
    "Solar energy access",
    "electricity solar energy renewable power grid electrification",
  ],
  [
    "Agricultural processing",
    "agriculture agricultural processing crops food farming farms agro industry",
  ],
  [
    "Primary healthcare access",
    "healthcare health clinics medical hospitals primary care",
  ],
  [
    "School connectivity",
    "education school schools classroom student learning digital connectivity",
  ],
  [
    "Regional trade corridors",
    "trade transport roads infrastructure regional logistics corridor corridors",
  ],
];
const words = (s) => new Set(s.toLowerCase().match(/[a-z]{3,}/g));
const corpus = vocabulary.map(([name, terms]) => words(name + " " + terms));
// Nearest document retrieval with inverse document frequency and cosine normalization.
export function classify(text) {
  const query = words(text);
  function weight(w) {
    return (
      1 +
      Math.log(
        (1 + corpus.length) / (1 + corpus.filter((d) => d.has(w)).length),
      )
    );
  }
  function norm(d) {
    return Math.sqrt([...d].reduce((n, w) => n + weight(w) ** 2, 0));
  }
  const scores = corpus.map(
    (d) =>
      [...d].reduce((n, w) => n + (query.has(w) ? weight(w) ** 2 : 0), 0) /
      (norm(query) * norm(d) || 1),
  );
  const best = Math.max(...scores);
  return best >= 0.19 && scores.filter((s) => s === best).length === 1
    ? vocabulary[scores.indexOf(best)][0]
    : null;
}
