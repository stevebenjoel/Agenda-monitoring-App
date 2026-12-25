import { validated } from "./research-packets.mjs";
import { screen, reusable, sameText } from "./local-research.mjs";
import series from "../data/indicators.json" with { type: "json" };
import { analysisId, rows, storyDigest } from "./news-projects.mjs";
import { Failure } from "./administration.mjs";

const states = [
  "Queued",
  "Running",
  "Draft",
  "Rejected",
  "Interrupted",
  "Blocked",
  "Screened",
  "Duplicate",
  "Reused",
];
export async function quality(db, actor, filter, after, now) {
  if (filter && !states.includes(filter))
    throw new Failure(422, "Choose an analysis state.");
  const finance = actor.permissions.some((p) =>
    ["audit", "manage"].includes(p),
  );
  const [counts, page] = await Promise.all([
    Promise.all(
      states.map(async (state) => [
        state,
        await db.count("newsAnalyses", { state }),
      ]),
    ),
    db.list(
      "newsAnalyses",
      filter ? { state: filter } : {},
      41,
      "$createdAt",
      after || undefined,
    ),
  ]);
  const jobs = page.slice(0, 40);
  const ids = jobs.map((j) => j.story);
  const [stories, findings, charges] = await Promise.all([
    rows(db, "newsStories", ids),
    rows(db, "newsFindings", ids),
    finance
      ? rows(
          db,
          "charges",
          jobs.map((j) => j.$id),
        )
      : null,
  ]);
  const references = new Map();
  for (const j of jobs)
    if (j.state === "Reused") {
      try {
        const ref = JSON.parse(j.body);
        if (/^[a-f0-9]{36}$/.test(ref.id)) references.set(j.$id, ref);
      } catch {}
    }
  const origins = await rows(
    db,
    "newsAnalyses",
    [...references.values()].map((r) => r.id),
  );
  const originals = await rows(
    db,
    "newsStories",
    [...origins.values()].map((r) => r.story),
  );
  const sources = await rows(
    db,
    "newsSources",
    [...stories.values(), ...originals.values()].map((s) => s.source),
  );
  const items = await Promise.all(
    jobs.map(async (j) => {
      const s = stories.get(j.story),
        src = s && sources.get(s.source),
        f = findings.get(j.story),
        charge = charges?.get(j.$id);
      const current =
        s &&
        analysisId(s) === j.$id &&
        s.digest === j.digest &&
        storyDigest(s) === s.digest;
      const visible = current && src?.state === "Active";
      const ref = references.get(j.$id),
        origin = origins.get(ref?.id),
        original = originals.get(origin?.story);
      const linked =
        visible &&
        original &&
        sources.get(original.source)?.state === "Active" &&
        sameText(s, original) &&
        reusable(s, origin, original, ref.target, ref.model, now);
      const fields =
        linked && ref.validated ? await validated(db, origin) : undefined;
      const draft = visible && j.state === "Draft" ? JSON.parse(j.body) : null;
      const disposition = !current
        ? "Superseded or missing"
        : !visible
          ? "Inactive source"
          : !draft
            ? j.reason
            : draft.category === "Other"
              ? "Other · no project expected"
              : f?.digest === j.digest
                ? "Indexed · " + f.decision
                : "Check missing index";
      let publisher;
      if (visible && s.publisherUrl && URL.canParse(s.publisherUrl))
        publisher = new URL(s.publisherUrl).hostname;
      return {
        id: j.$id,
        state: j.state,
        reason: j.reason,
        disposition,
        local: visible ? screen(s) : undefined,
        reference:
          linked && (!ref.validated || fields)
            ? {
                english: fields || linked.english,
                validated: !!fields,
                completed: origin.completed,
              }
            : undefined,
        title: visible ? s.title : null,
        country: visible ? s.country : null,
        publisher: visible ? publisher || "Publisher unknown" : null,
        language: draft?.language,
        target: draft?.target,
        ageHours: j.$createdAt
          ? Math.max(0, Math.floor((now - Date.parse(j.$createdAt)) / 3600000))
          : null,
        wake: j.state === "Queued" ? j.wake : null,
        charge: finance ? (charge?.state ?? "No charge") : undefined,
        cost: charge && charge.state !== "Reserved" ? charge.cost : undefined,
      };
    }),
  );
  return {
    counts: Object.fromEntries(counts),
    items,
    next: page.length > 40 ? jobs.at(-1).$id : null,
  };
}

export async function refreshAudit(db, now, includeDigest = false) {
  const started = Date.now();
  const jobs = new Map((await db.list("indicatorJobs")).map((j) => [j.$id, j]));
  // A refresh can commit while the paginated read is running.
  const readEnd = now + Math.max(0, Date.now() - started);
  const metrics = series.map((m) => {
    const j = jobs.get(m.code);
    jobs.delete(m.code);
    const state = j?.state ?? "Unscheduled";
    const due = j && Date.parse(j.wake) <= now;
    const checkpoint = j?.updated && j.updated !== "-" ? j.updated : null;
    const problem =
      state === "Current" &&
      (!checkpoint ||
        !Number.isFinite(Date.parse(checkpoint)) ||
        Date.parse(checkpoint) > readEnd ||
        !/^[0-9a-f]{64}$/.test(j.digest))
        ? "Invalid checkpoint"
        : !j
          ? "Unscheduled"
          : !Number.isFinite(Date.parse(j.wake))
            ? "Invalid schedule"
            : state === "Refreshing" && due
              ? "Lease expired"
              : state === "Retry" && due
                ? "Retry due"
                : state === "Current" && due
                  ? "Refresh due"
                  : state;
    return {
      code: m.code,
      provider: m.provider,
      state: problem,
      checkpoint,
      ...(includeDigest ? { digest: j?.digest } : {}),
      wake: j?.wake,
      attempts: j?.attempts,
    };
  });
  return { metrics, unknown: jobs.size };
}
