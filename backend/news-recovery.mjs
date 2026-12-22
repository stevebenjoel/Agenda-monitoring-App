import { Failure } from "./administration.mjs";
import { key, iso, settle } from "./spending.mjs";
import { fullId, analysisId, storyDigest } from "./news-projects.mjs";
import { allowed } from "./preflight-news.mjs";

// Only authenticated, individually evidenced non-execution or a pre-connection failure can enter this path.
export async function recover(
  t,
  job,
  charge,
  actor,
  reference,
  reason,
  now,
  automatic = false,
) {
  const id = job.$id;
  const original = !!job.batch;
  const table = original ? "fullResearch" : "newsAnalyses";
  const story = await t.get("newsStories", job.story);
  const attempt = 1 + (await t.count("aiRecovery", { job: id }));
  const ok =
    charge?.state === "Reserved" &&
    charge.actor === "news-desk" &&
    charge.$id === id &&
    job.state === (automatic ? "Running" : "Interrupted") &&
    job.body === "-" &&
    attempt <= 2 &&
    story &&
    storyDigest(story) === story.digest &&
    story.digest === job.digest &&
    (await t.get("newsSources", story.source))?.state === "Active" &&
    (original
      ? fullId(story) === id && job.attempts < 3 && (await allowed(t, job, now))
      : analysisId(story) === id &&
        !(await t.get("fullResearch", fullId(story))));
  if (!ok) {
    if (automatic && charge?.state === "Reserved" && job.state === "Running") {
      await settle(t, id, { cost: 0, input: 0, output: 0 });
      await t.patch(table, id, {
        state: "Blocked",
        lease: "-",
        wake: "9999-12-31T00:00:00.000Z",
        reason: "Pre-connect failure · recovery unavailable",
      });
      return true;
    }
    if (automatic) return false;
    throw new Failure(
      422,
      "Check the interruption, source, rights, original job and two-retry limit.",
    );
  }
  const record = key("news-retry", id, attempt);
  await t.add("aiRecovery", record, {
    job: id,
    attempt,
    at: iso(now),
    dispatched: charge.$updatedAt || charge.$createdAt,
    model: charge.provider,
    ceiling: charge.ceiling,
    reason,
    reference,
    actor,
  });
  // Preserve the dispatch and release only its monetary reservation. The call still counts.
  await settle(t, id, { input: 0, output: 0, cost: 0 }, actor, true);
  await t.patch(table, id, {
    state: "Queued",
    lease: "-",
    reason: "Non-execution confirmed · retry " + attempt,
    wake: iso(now + (attempt === 1 ? 60000 : 300000)),
    ...(original ? {} : { completed: "-" }),
  });
  await t.add("events", record, {
    subject: id,
    actor,
    action: "Non-execution verified · retry " + attempt,
  });
  return true;
}
export async function connectionRetry(t, job, reason, now) {
  const c = await t.get("charges", job.$id);
  return recover(t, job, c, "worker", "pre-connect", reason, now, true);
}
