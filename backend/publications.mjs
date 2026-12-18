import { enqueuePress } from "./distribution.mjs";
import { randomUUID } from "node:crypto";
import { Failure, event } from "./administration.mjs";
import {
  buildEdition,
  snapshot,
  sha,
  seriesFor,
  editionCodes,
  types,
  exportData,
} from "./editions.mjs";
import { iso, key } from "./spending.mjs";
import { notify, nextEdition } from "./notifications.mjs";
import { publicationBucket } from "./schema.mjs";
import { validateBucket } from "./migrate.mjs";
import { validId } from "./config.mjs";

const never = "9999-12-31T23:59:59.999Z";
const bucketId = publicationBucket.bucketId;
const staff = (a) =>
  a.permissions.includes("review") || a.permissions.includes("research");
const reviewer = (a) => a.permissions.includes("review");
const visible = (r, a) =>
  a ? staff(a) && (reviewer(a) || r.actor === a.account) : r.state === "Public";
const requireOk = (
  ok,
  status = 403,
  message = "Publication access denied.",
) => {
  if (!ok) throw new Failure(status, message);
};
const intact = (r) => sha(r.body) === r.digest;
const conflict = "The edition changed. Refresh and check its status.";
async function transition(t, r, patch, actor, action) {
  await t.add("events", key("edition-change", r.$id, r.version), {
    actor,
    action,
    subject: r.$id,
  });
  await t.patch("publications", r.$id, { ...patch, version: r.version + 1 });
}
async function queue(t, account, x, now) {
  requireOk(
    editionCodes(x),
    422,
    "Select up to three distinct registry series.",
  );
  const series = seriesFor(x);
  const [prior] = await t.list("publications", { series }, 1, "edition");
  requireOk(
    !prior || ["Public", "Rejected", "Withdrawn"].includes(prior.state),
    409,
    "An edition for this selection is already in progress.",
  );
  const edition = (prior?.edition ?? 0) + 1;
  const d = await buildEdition(t, x, edition, now);
  requireOk(
    d &&
      ["Off", "Daily", "Weekly", "Monthly", "Quarterly", "Annual"].includes(
        x.cadence,
      ),
    422,
    "Choose a valid schedule and period with comparable end-year data for every selected indicator.",
  );
  const body = JSON.stringify(d, null, d.additional ? 0 : 2),
    id = key(series, edition);
  requireOk(
    body.length <= 9000,
    422,
    "Shorten the date range or select fewer indicators for this edition.",
  );
  await t.add("publications", id, {
    series,
    edition,
    actor: account,
    reviewer: "-",
    version: 1,
    state: "Queued",
    created: iso(now),
    published: "-",
    wake: iso(now),
    attempts: 0,
    lease: "-",
    cadence: x.cadence,
    note: "-",
    body,
    digest: sha(body),
    files: "{}",
  });
  await event(t, account, "Queued publication", id);
}
export async function publicationAction(t, a, x, now = Date.now(), press) {
  requireOk(staff(a));
  if (x.action === "draft") return queue(t, a.account, x, now);
  requireOk(validId(x.id));
  const r = await t.get("publications", x.id);
  requireOk(r && visible(r, a));
  requireOk(r.version === x.version && r.digest === x.digest, 409, conflict);
  const edit = (patch, label) => transition(t, r, patch, a.account, label);
  if (x.action === "stop") {
    requireOk(r.state === "Public" && r.wake !== never);
    return edit({ wake: never, cadence: "Off" }, "Stopped scheduled drafts");
  }
  if (x.action === "retry") {
    requireOk(r.state === "Failed" && intact(r));
    return edit(
      { state: "Queued", attempts: 0, wake: iso(now) },
      "Retried publication",
    );
  }
  if (x.action === "cancel") {
    requireOk(
      ["Queued", "Failed", "Review"].includes(r.state) && a.account === r.actor,
    );
    return edit({ state: "Rejected", wake: never }, "Cancelled publication");
  }
  requireOk(reviewer(a) && x.consent === true);
  requireOk(
    typeof x.reason === "string" &&
      x.reason.trim().length >= 8 &&
      x.reason.length <= 400,
    422,
    "Enter a review reason.",
  );
  const decision = { reviewer: a.account, note: x.reason.trim(), wake: never };
  if (x.action === "withdraw") {
    requireOk(r.state === "Public");
    return edit({ ...decision, state: "Withdrawn" }, "Withdrew publication");
  }
  requireOk(r.actor !== a.account && r.state === "Review");
  if (x.action === "reject")
    return edit({ ...decision, state: "Rejected" }, "Rejected publication");
  requireOk(
    x.action === "publish" &&
      intact(r) &&
      !!JSON.parse(r.files).pdf &&
      !!JSON.parse(r.files).pptx,
  );
  const [old] = await t.list(
    "publications",
    { series: r.series, state: "Public" },
    1,
  );
  if (old) {
    requireOk(old.edition < r.edition, 409, conflict);
    await transition(
      t,
      old,
      { state: "Replaced", wake: never },
      a.account,
      "Replaced publication",
    );
  }
  await edit(
    {
      ...decision,
      state: "Public",
      published: iso(now),
      wake: nextEdition(r.cadence, now),
    },
    "Published edition",
  );
  await enqueuePress(t, press, "Report", r.$id, r.digest, now);
  await notify(
    t,
    r.actor,
    r.$id,
    "Publication",
    "Research published",
    "Your reviewed statistical report is available in the research library.",
    "/library/" + r.$id,
    now,
  );
}
async function storeFiles(storage, id, d) {
  await validateStorage(storage);
  const { pdf, slides } = await import("./render-publication.mjs");
  const files = {};
  try {
    for (const [format, render] of [
      ["pdf", pdf],
      ["pptx", slides],
    ]) {
      const bytes = await render(d);
      if (!bytes.length || bytes.length > publicationBucket.maximumFileSize)
        throw Error("Invalid export size");
      const fileId = key("export", id, format);
      await storage.createFile({
        bucketId,
        fileId,
        file: new File([bytes], "agenda-" + id + "." + format, {
          type: types[format],
        }),
        permissions: [],
      });
      files[format] = { fileId, digest: sha(bytes), size: bytes.length };
    }
    return files;
  } catch (e) {
    for (const file of Object.values(files))
      await storage
        .deleteFile({ bucketId, fileId: file.fileId })
        .catch(() => {});
    throw e;
  }
}
export async function validateStorage(storage) {
  validateBucket(await storage.getBucket({ bucketId }), publicationBucket);
}
export async function publicationTick(db, storage, clock = Date.now) {
  const now = clock();
  const [due] = await db.due("publications", "wake", iso(now), 1);
  if (!due) return;
  const lease = randomUUID();
  const row = await db.transaction(async (t) => {
    const r = await t.get("publications", due.$id);
    if (!r || r.wake > iso(now) || r.version !== due.version) return;
    if (r.state === "Public") {
      const author = await t.get("profiles", r.actor);
      const [latest] = await t.list(
        "publications",
        { series: r.series },
        1,
        "edition",
      );
      const eligible =
        author &&
        !author.disabled &&
        ["Editor", "Administrator", "Researcher"].includes(author.role) &&
        !(await t.get("sessionLocks", r.actor)) &&
        intact(r) &&
        latest.$id === r.$id;
      let wake = never,
        action = "Skipped publication schedule";
      if (eligible) {
        try {
          await queue(
            t,
            r.actor,
            { ...JSON.parse(r.body), cadence: r.cadence },
            now,
          );
          action = "Scheduled new draft";
        } catch (err) {
          if (!(err instanceof Failure && err.status === 422)) throw err;
          wake = nextEdition(r.cadence, now);
          action = "Deferred unavailable publication";
        }
      }
      await transition(t, r, { wake }, "worker", action);
      return;
    }
    if (!["Queued", "Rendering"].includes(r.state)) return;
    if (!intact(r) || r.attempts >= 3) {
      await transition(
        t,
        r,
        { state: "Failed", wake: never },
        "worker",
        "Publication blocked",
      );
      return;
    }
    await transition(
      t,
      r,
      {
        state: "Rendering",
        attempts: r.attempts + 1,
        lease,
        wake: iso(now + 180000),
      },
      "worker",
      "Rendering edition",
    );
    return r;
  });
  if (!row) return;
  let files;
  try {
    files = await storeFiles(storage, lease, JSON.parse(row.body));
  } catch {
    /* Keep provider errors out of public and audit records. */
  }
  await db.transaction(async (t) => {
    const r = await t.get("publications", row.$id);
    if (r?.lease !== lease || r.state !== "Rendering") return;
    const state = files ? "Review" : r.attempts >= 3 ? "Failed" : "Queued";
    await transition(
      t,
      r,
      {
        state,
        files: JSON.stringify(files ?? {}),
        wake: state === "Queued" ? iso(clock() + 60000 * r.attempts) : never,
        lease: "-",
      },
      "worker",
      "Publication " + state,
    );
    if (state !== "Queued")
      await notify(
        t,
        r.actor,
        r.$id + "-" + state,
        "Publication",
        "Publication · " + state,
        "Check the edition in Publications.",
        "/admin/publications",
        clock(),
      );
  });
}
function summary(r, a) {
  const d = JSON.parse(r.body);
  return {
    id: r.$id,
    title: d.title,
    place: d.place,
    geography: d.geography,
    topic: d.topic,
    metric: d.metric,
    ...(d.additional ? { additional: d.additional } : {}),
    base: d.base,
    year: d.year,
    edition: r.edition,
    created: r.created,
    published: r.published,
    digest: r.digest,
    finding: d.finding,
    ...(a
      ? {
          state: r.state,
          version: r.version,
          mine: r.actor === a.account,
          cadence: r.cadence,
          next: r.state === "Public" && r.wake !== never ? r.wake : null,
          note: r.note,
          ready: !!JSON.parse(r.files).pdf,
        }
      : {}),
  };
}
export async function library(db, storage, a, id, format, after) {
  if (a) requireOk(staff(a));
  if (!id) {
    requireOk(!after || validId(after), 422, "Invalid page.");
    const where = !a
      ? { state: "Public" }
      : reviewer(a)
        ? {}
        : { actor: a.account };
    const rows = await db.list(
      "publications",
      where,
      101,
      a ? "$createdAt" : "published",
      after,
    );
    const items = rows
      .slice(0, 100)
      .filter((r) => visible(r, a) && intact(r))
      .map((r) => summary(r, a));
    return { items, next: rows.length > 100 ? rows[99].$id : null };
  }
  requireOk(validId(id), 404, "Edition unavailable.");
  const r = await db.get("publications", id);
  requireOk(r && visible(r, a) && intact(r), 404, "Edition unavailable.");
  const d = JSON.parse(r.body);
  if (!format) return { ...summary(r, a), report: d };
  requireOk(Object.hasOwn(types, format), 404, "Format unavailable.");
  if (format === "json") return Buffer.from(r.body);
  if (format === "csv") return exportData(d, format);
  const file = JSON.parse(r.files)[format];
  requireOk(file, 404, "Export unavailable.");
  await validateStorage(storage);
  const bytes = Buffer.from(
    await storage.getFileDownload({ bucketId, fileId: file.fileId }),
  );
  requireOk(
    bytes.length === file.size && sha(bytes) === file.digest,
    409,
    "File integrity check failed.",
  );
  const current = await db.get("publications", id);
  requireOk(
    current && current.version === r.version && visible(current, a),
    404,
    "Edition unavailable.",
  );
  return bytes;
}
const example = snapshot(
  { place: "AFR", metric: "all", base: 2015, year: 2024 },
  1,
  Date.parse("2026-12-16T00:00:00Z"),
);
let cached = {};
export async function preview(id, format) {
  const item = {
    ...summary({
      $id: "preview",
      edition: 1,
      body: JSON.stringify(example),
      digest: sha(JSON.stringify(example, null, 2)),
      created: example.created,
      published: "-",
    }),
    preview: true,
  };
  if (!id) return { items: [item], next: null, preview: true };
  requireOk(id === "preview", 404, "Edition unavailable.");
  if (!format) return { ...item, report: example };
  if (["csv", "json"].includes(format)) return exportData(example, format);
  requireOk(["pdf", "pptx"].includes(format), 404, "Format unavailable.");
  const { pdf, slides } = await import("./render-publication.mjs");
  return (cached[format] ??= (format === "pdf" ? pdf : slides)(example));
}
export const libraryPath =
  /^\/api\/(library|publications)(?:\/([a-zA-Z0-9_-]{1,36})(?:\/(pdf|pptx|csv|json))?)?$/;
export function downloadHeaders(id, format) {
  return {
    "Content-Type": types[format],
    "Content-Disposition":
      'attachment; filename="agenda-' + id + "." + format + '"',
  };
}
