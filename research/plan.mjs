import { topics, sources } from "./catalog.mjs";
import { mapObjective } from "./framework.mjs";
import { countries, target } from "./connectors.mjs";
export const limits = {
  Rapid: [6, 20, 2],
  Comprehensive: [15, 80, 4],
  Institutional: [30, 200, 5],
};
export const roles = {
  press: "Media researcher",
  wire: "Media researcher",
  register: "Records analyst",
  survey: "Field analyst",
  audit: "Critical reviewer",
  verify: "Fact checker",
  report: "Research director",
};
const words = (s) => new Set(s.toLowerCase().match(/[a-z]{3,}/g));
const corpus = topics.map(([name, , terms]) => words(name + " " + terms));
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
    ? topics[scores.indexOf(best)]
    : null;
}
export function plan(input) {
  const { objective, region, year, depth, cap } = input;
  if (
    typeof objective !== "string" ||
    objective.trim().length < 4 ||
    objective.length > 180 ||
    /[\x00-\x1f]/.test(objective) ||
    !topics.some((t) => t[1] === region) ||
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 2100 ||
    !Object.hasOwn(limits, depth) ||
    !Number.isInteger(cap) ||
    cap < 1 ||
    cap > limits[depth][1]
  )
    throw Error("Invalid mission");
  const match = classify(objective);
  const country = input.country ?? "";
  if (
    country !== "" &&
    !countries.some(([iso, , r]) => iso === country && r === region)
  )
    throw Error("Invalid geography");
  const context = target({ country, region, year, topic: match?.[0] });
  const metric = match?.[3] || "measurable outcomes";
  const focus = objective.trim() + " · " + region + " · " + year;
  const questions = [
    "What was announced for " + focus + "?",
    "What records document " + metric + " for " + focus + "?",
    "Which independent observations support or contradict the records?",
    "Which claims share an origin or disagree?",
    "What can the evidence establish about " + metric + "?",
  ];
  const nodes = [
    ["press", 0],
    ["wire", 0],
    ["register", 1],
    ["survey", 2],
    ["verify", 3, ["press", "wire", "register", "survey"]],
    ["report", 4, ["verify"]],
  ];
  const tasks = nodes.map(([id, q, deps = []]) => ({
    id,
    q,
    deps,
    role: roles[id],
    state: "Waiting",
    attempts: 0,
  }));
  return {
    objective: objective.trim(),
    region,
    year,
    depth,
    cap,
    topic: match?.[0] ?? null,
    alignment: mapObjective(objective, year),
    country,
    context: context ? { ...context, state: "Pending" } : null,
    questions,
    tasks,
  };
}
export function validate(m) {
  const seen = new Set();
  for (const t of m.tasks) {
    if (
      !Object.hasOwn(roles, t.id) ||
      roles[t.id] !== t.role ||
      !m.questions[t.q] ||
      seen.has(t.id) ||
      t.deps.some((d) => !seen.has(d)) ||
      (!["verify", "report"].includes(t.id) &&
        !sources.some((s) => s.id === t.id && s.approved))
    )
      throw Error("Invalid plan");
    seen.add(t.id);
  }
  if (m.questions.length > limits[m.depth][0] || !seen.has("report"))
    throw Error("Plan limit");
}
