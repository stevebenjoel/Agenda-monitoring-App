import { Failure } from "./administration.mjs";
import { iso, key, controls, windows } from "./spending.mjs";
import { policy, hostOf, modules } from "./economy.mjs";
import { rows } from "./news-projects.mjs";

const legacy = {
  newsAnalyses: "news",
  fullResearch: "research",
  jobs: "reports",
  intelligenceTasks: "reports",
  questions: "questions",
  surveys: "surveys",
  feedbackAnalysis: "feedback",
};
export async function expenditure(db, actor, query, now) {
  if (!actor.permissions.some((p) => ["manage", "audit"].includes(p)))
    throw new Failure(403, "Finance access required.");
  const today = iso(now).slice(0, 10),
    month = query.get("month") || today.slice(0, 7),
    after = query.get("after") || undefined;
  if (!/^20\d\d-(0[1-9]|1[012])$/.test(month) || month > today.slice(0, 7))
    throw new Failure(422, "Check month.");
  const start = Date.parse(month + "-01T00:00:00Z"),
    days = new Date(
      Date.UTC(+month.slice(0, 4), +month.slice(5), 0),
    ).getUTCDate();
  const dates = Array.from({ length: days }, (_, i) =>
    iso(start + 86400000 * i).slice(0, 10),
  );
  const page = await db.list(
    "charges",
    { day: dates },
    101,
    "$createdAt",
    after,
  );
  const items = page.slice(0, 100),
    ids = items.map((c) => c.$id);
  const tags = await rows(db, "spendTags", ids),
    missing = ids.filter((id) => !tags.has(id));
  const jobs = new Map();
  for (const [table, module] of Object.entries(legacy)) {
    const select =
      module === "news" || module === "research"
        ? ids.filter((id) => !tags.has(id) || tags.get(id).module === module)
        : missing.filter((id) => !jobs.has(id));
    if (!select.length) continue;
    for (const [id, j] of await rows(db, table, select))
      jobs.set(id, { j, module });
  }
  const list = [...jobs.values()].map(({ j }) => j);
  const [stories, leads] = await Promise.all([
    rows(db, "newsStories", list.map((j) => j.story).filter(Boolean)),
    rows(
      db,
      "leads",
      list.map((j) => j.lead).filter((id) => id && id !== "-"),
    ),
  ]);
  const entries = items.map((c) => {
    const tag = tags.get(c.$id),
      { j, module } = jobs.get(c.$id) || {},
      story = stories.get(j?.story);
    const outcome =
      j && ["news", "research"].includes(module)
        ? j.state
        : tag?.outcome || "Unknown";
    return {
      id: c.$id,
      model: c.provider,
      vendor:
        tag?.vendor || (c.provider.includes("/") ? "OpenRouter" : "Unknown"),
      module: tag?.module || module || "Unknown",
      country: tag?.country || story?.country || j?.country || "-",
      host: tag?.host || hostOf(module === "research" ? j : story),
      translation: tag?.translation || false,
      outcome,
      verified:
        module === "research" && leads.get(j.lead)?.state === "Verified",
      basis: tag?.basis || "Historical",
      state: c.state,
      cost: c.cost,
      hold: c.state === "Reserved" ? c.ceiling : 0,
      input: c.inputTokens,
      output: c.outputTokens,
    };
  });
  const next = page.length > 100 ? items.at(-1).$id : "";
  if (after) return { entries, next };
  const [rules, gate, quality, bills, usage, daily, monthly, queued, total] =
    await Promise.all([
      policy(db),
      controls(db),
      db.list("spendQuality"),
      db.list("spendBills", { month }),
      windows(db, now, "news-desk"),
      db.get("usage", key("tavily", today, "tavily-daily")),
      db.get("usage", key("tavily", month, "tavily-monthly")),
      db.count("newsAnalyses", { state: "Queued" }),
      db.get("usage", key(month, "monthly")),
    ]);
  return {
    entries,
    next,
    month,
    paid: gate.paid,
    paused: gate.paused,
    queued,
    now: iso(now),
    rules: Object.fromEntries(
      Object.entries(rules).filter(([k]) => !k.startsWith("$")),
    ),
    quality: modules.map((module) => {
      const q = quality.find((v) => v.$id === module);
      return { module, samples: q?.samples || "", stop: q?.stop || "-" };
    }),
    bills: bills.map(({ vendor, amount, reference }) => ({
      vendor,
      amount,
      reference,
    })),
    today: usage[0].spent,
    held: usage[0].reserved,
    calls: usage[3].spent,
    spent: total?.spent ?? 0,
    reserved: total?.reserved ?? 0,
    forecast:
      month === today.slice(0, 7)
        ? Math.round(((total?.spent || 0) * days) / Number(today.slice(-2)))
        : null,
    searches: monthly?.spent || 0,
    searchesToday: daily?.spent || 0,
  };
}
