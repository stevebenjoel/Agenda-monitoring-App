import { directory } from "./participation.mjs";
import { collectionStatus } from "./collection.mjs";
import { refreshAudit } from "./research-quality.mjs";
import { connect, repository } from "./sdk.mjs";
import { config } from "./config.mjs";

// Only aggregates leave this read-only audit. These pipelines have distinct units.
export async function visibility(db, now = Date.now()) {
  const counts = {};
  for (const [name, table, where] of [
    ["stories", "newsStories"],
    ["indexed", "newsFindings"],
    ["leads", "leads"],
    ["verified", "leads", { state: "Verified" }],
    ["released", "releases", { state: "Public" }],
    ["withdrawn", "releases", { state: "Withdrawn" }],
    ["projectRegistry", "projects"],
    ["institutions", "institutions"],
    ["reviewed", "institutions", { state: "Reviewed" }],
    ["publishedSelections", "publicSelections", { state: "Public" }],
    ["scheduledSelections", "publicSelections", { state: "Queued" }],
    ...["Queued", "Running", "Draft", "Blocked", "Rejected", "Interrupted"].map(
      (state) => [state, "newsAnalyses", { state }],
    ),
  ])
    counts[name] = await db.count(table, where);
  const records = await directory(db);
  const findings = await db.list("newsFindings", {}, 5001);
  const queue = await db.list(
    "newsAnalyses",
    { state: "Queued" },
    5001,
    "$createdAt",
  );
  const oldest = queue.at(-1)?.$createdAt;
  const projects = new Set(
    records.filter((r) => !r.bulletinOnly).map((r) => r.projectId),
  ).size;
  return {
    checked: new Date(now).toISOString(),
    counts,
    indexedCases: new Set(findings.map((f) => f.caseId)).size,
    casesPartial: findings.length > 5000,
    queueAgeHours: oldest
      ? Math.floor((now - Date.parse(oldest)) / 3600000)
      : null,
    ageLowerBound: queue.length > 5000,
    visibleProjects: projects,
    visibleInstitutions: new Set(records.map((r) => r.alias)).size,
    projectGate: projects
      ? "Visible"
      : counts.released
        ? "Recheck active sources, evidence digests, reviewer separation and supported metrics"
        : counts.verified
          ? "No public release for verified leads"
          : counts.leads
            ? "No verified leads"
            : "No project leads. News findings require a separate review and release.",
    institutionGate: records.length
      ? "Visible"
      : "No eligible public project or institution-linked bulletin. Registry rows alone do not create public profiles.",
  };
}
export async function productionAudit(db) {
  const result = await visibility(db);
  const { metrics, unknown } = await refreshAudit(db, Date.now());
  const coverage = {};
  for (const m of metrics) coverage[m.state] = (coverage[m.state] || 0) + 1;
  return {
    ...result,
    coverage,
    unknown,
    collection: await collectionStatus(db),
  };
}
if (import.meta.main) {
  try {
    const c = config(process.env, false, true);
    console.log(
      JSON.stringify(
        await productionAudit(repository(connect(c).db, c.databaseId)),
        null,
        2,
      ),
    );
  } catch {
    console.error(
      "Audit unavailable. Check worker configuration and table read permissions.",
    );
    process.exitCode = 1;
  }
}
