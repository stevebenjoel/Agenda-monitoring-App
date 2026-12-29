import { controls, iso } from "./spending.mjs";
import { auditIndicators } from "./audit-indicators.mjs";
import { backfill } from "./news-projects.mjs";
const never = "9999-12-31T23:59:59.999Z";
export async function deskTick(db, registry, clock = Date.now) {
  const at = iso(clock());
  const [next] = await db.due("deskRuns", "wake", at, 1);
  if (!next) return;
  const run = await db.transaction(async (t) => {
    const r = await t.get("deskRuns", next.$id);
    if (!r || r.wake > at || (await controls(t)).paused) return;
    const a = await t.get("profiles", r.actor);
    if (
      r.state !== "Queued" ||
      !a ||
      a.disabled ||
      a.removal ||
      a.role !== "Administrator" ||
      (await t.get("sessionLocks", r.actor))
    ) {
      await t.patch("deskRuns", r.$id, {
        state: "Stopped",
        result: "Review interrupted task or administrator access.",
        wake: never,
        updated: at,
      });
      return;
    }
    await t.patch("deskRuns", r.$id, {
      state: "Running",
      wake: iso(clock() + 900000),
      updated: at,
      attempts: r.attempts + 1,
    });
    return r;
  });
  if (!run) return;
  let result,
    state = "Completed";
  try {
    switch (run.task) {
      case "Audit indicators": {
        const a = await auditIndicators(db, clock());
        result = JSON.stringify({
          complete: a.complete,
          checked: a.storedSeriesChecked,
          observations: a.storedObservations,
          investigate: a.investigate.slice(0, 40),
        });
        break;
      }
      case "Refresh indicator": {
        if (!registry?.queue.some((m) => m.code === run.argument))
          throw Error();
        await db.transaction(async (t) => {
          const job = await t.get("indicatorJobs", run.argument);
          if (!job || !["Current", "No observations"].includes(job.state))
            throw Error();
          await t.patch("indicatorJobs", run.argument, { wake: at });
        });
        registry.due = [];
        registry.next = 0;
        registry.priority ??= new Set();
        registry.priority.add(run.argument);
        result =
          "Scheduled for the next available provider slot. Check the refresh audit.";
        break;
      }
      case "Rescan archive": {
        await db.transaction(async (t) => {
          const p = await t.get("metadataProgress", "feeds");
          if (!p || p.cursor !== "-") throw Error();
          await t.patch("metadataProgress", "feeds", { next: at });
        });
        result =
          "Archive pass scheduled. Check Research Director for progress.";
        break;
      }
      case "Reindex drafts": {
        const page = await backfill(db, clock, {
          after: run.result === "-" ? undefined : JSON.parse(run.result).after,
        });
        const total =
          (run.result === "-" ? 0 : JSON.parse(run.result).total) + page.count;
        if (page.after) {
          state = "Queued";
          result = JSON.stringify({ after: page.after, total });
        } else result = total + " drafts indexed.";
        break;
      }
      case "Search archive": {
        const progress =
          run.result === "-"
            ? { matches: [], scanned: 0 }
            : JSON.parse(run.result);
        const page = await db.list(
          "newsStories",
          {},
          100,
          "$createdAt",
          progress.after,
        );
        for (const row of page) {
          progress.scanned++;
          if (
            (row.title + " " + row.country + " " + row.publisherUrl)
              .toLowerCase()
              .includes(run.argument.toLowerCase())
          )
            progress.matches.push(row.$id);
          if (progress.matches.length >= 40) break;
        }
        if (page.length === 100 && progress.matches.length < 40) {
          state = "Queued";
          progress.after = page.at(-1).$id;
        } else delete progress.after;
        result = JSON.stringify(progress);
        break;
      }
      default:
        throw Error();
    }
  } catch {
    state = "Failed";
    result =
      "Check current pass, identifier, source and access. No automatic replay.";
  }
  await db.transaction(async (t) => {
    const r = await t.get("deskRuns", run.$id);
    if (r?.state !== "Running" || r.attempts !== run.attempts + 1) return;
    await t.patch("deskRuns", run.$id, {
      state,
      result,
      wake: state === "Queued" ? iso(clock() + 2000) : never,
      updated: iso(clock()),
    });
  });
}
