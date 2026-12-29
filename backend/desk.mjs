import { randomUUID } from "node:crypto";
import { Failure, roles } from "./administration.mjs";
import { key, iso } from "./spending.mjs";
import { members } from "../data/members.mjs";
import { cleanUrl } from "./feeds.mjs";
import { validId } from "./config.mjs";
import { notify } from "./notifications.mjs";

const kinds = [
  "Institution",
  "Project",
  "Milestone",
  "Field visit",
  "Claim",
  "Source",
  "Correction",
  "Investigation",
];
const parents = {
  Project: "Institution",
  Milestone: "Project",
  "Field visit": "Project",
};
const stages = [
  "Announced",
  "Planned",
  "Funded",
  "Implementation",
  "Completed",
  "Suspended",
  "Abandoned",
  "Operational",
];
const levels = [
  "Official data",
  "Organization reported",
  "Reported",
  "Independently corroborated",
  "Monitor verified",
];
const states = [
  "Open",
  "Investigating",
  "Submitted",
  "Approved",
  "Published",
  "Rejected",
  "Withdrawn",
];
function requireThat(ok, message = "Check the submitted record.", code = 422) {
  if (!ok) throw new Failure(code, message);
}
function clean(value, max, min = 1) {
  requireThat(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.trim().length <= max &&
      !/[<>\u0000-\u0008\u000b-\u001f]/.test(value),
  );
  return value.trim();
}
function access(ok) {
  requireThat(ok, "This action needs an authorized staff member.", 403);
}
const trusted = (p) =>
  p &&
  !p.disabled &&
  !p.removal &&
  Object.hasOwn(roles, p.role) &&
  roles[p.role].length;
async function log(t, item, actor, action, note, revision, at) {
  await t.add("deskHistory", key("history", item, revision), {
    item,
    actor,
    action,
    note,
    revision,
    at,
  });
  await t.add("events", randomUUID(), {
    actor,
    action: "Desk " + action,
    subject: item,
  });
}
async function register(t, r) {
  if (r.kind === "Institution") {
    const id = key("institution", r.country, r.reference);
    requireThat(
      !(await t.get("institutions", id)),
      "This institution is already registered.",
    );
    await t.add("institutions", id, {
      name: r.title,
      country: r.country,
      category: r.stage,
      registry: r.reference,
      state: "Indexed",
    });
  }
  if (r.kind === "Project") {
    const parent = await t.get("deskCases", r.parent);
    requireThat(
      parent && ["Approved", "Published"].includes(parent.state),
      "Approve the institution first.",
    );
    const org = key("institution", r.country, parent.reference);
    const id = key("project", org, r.reference);
    requireThat(
      !(await t.get("projects", id)),
      "This project is already registered.",
    );
    await t.add("projects", id, {
      org,
      title: r.title,
      sector: "Unclassified",
      stage: r.stage,
      country: r.country,
    });
  }
}
export async function applyInstitution(db, actor, x, now = Date.now()) {
  access(actor.verified && x.consent === true);
  const at = iso(now),
    reference = clean(x.reference, 48);
  requireThat(
    /^[A-Za-z0-9_-]+$/.test(reference) &&
      members.some((m) => m.code === x.country),
    "Check the registration reference and country.",
  );
  const source = cleanUrl(x.source);
  requireThat(source?.startsWith("https://"), "Supply an official HTTPS link.");
  const id = key("application", actor.account, x.country, reference);
  return db.transaction(async (t) => {
    const profile = await t.get("profiles", actor.account);
    access(
      profile &&
        !profile.disabled &&
        !profile.removal &&
        !(await t.get("sessionLocks", actor.account)),
    );
    requireThat(
      !(await t.get("deskCases", id)) &&
        (await t.count("deskCases", {
          author: actor.account,
          state: "Submitted",
        })) < 5,
      "Check existing applications before submitting again.",
      409,
    );
    await t.add("deskCases", id, {
      kind: "Institution",
      title: clean(x.title, 160, 3),
      summary: clean(x.summary, 2400, 10),
      country: x.country,
      stage: clean(x.stage, 32),
      reference,
      source,
      parent: "-",
      occurred: at.slice(0, 10),
      author: actor.account,
      owner: actor.account,
      reviewer: "-",
      state: "Submitted",
      priority: "Normal",
      due: "-",
      updated: at,
      revision: 1,
    });
    await log(
      t,
      id,
      actor.account,
      "Applied",
      "Application received. Representation requires a separate decision.",
      1,
      at,
    );
    return { id };
  });
}
export async function desk(db, actor, x, now = Date.now()) {
  const can = (p) => actor.permissions.includes(p),
    account = actor.account,
    at = iso(now);
  const manage = can("manage"),
    review = can("review"),
    write = can("research") || review || can("field");
  access(write || can("audit"));
  requireThat(x && typeof x === "object");
  const cursor = x.after || undefined;
  requireThat(!cursor || validId(cursor));
  if (x.action === "list") {
    const where = {};
    if (can("field")) where.owner = account;
    if (x.kind) {
      requireThat(kinds.includes(x.kind));
      where.kind = x.kind;
    }
    if (x.state) {
      requireThat(states.includes(x.state));
      where.state = x.state;
    }
    if (x.mine) where.owner = account;
    const records = await db.list("deskCases", where, 26, "updated", cursor);
    const staff = review
      ? (
          await db.list(
            "profiles",
            {
              role: Object.keys(roles).filter((k) =>
                roles[k].some((v) =>
                  ["research", "review", "field"].includes(v),
                ),
              ),
            },
            500,
          )
        )
          .filter(trusted)
          .map((p) => ({ id: p.$id, name: p.name }))
      : [];
    return {
      records: records.slice(0, 25),
      more: records.length > 25,
      kinds,
      stages,
      levels,
      states,
      staff,
    };
  }
  if (x.action === "history") {
    if (can("field"))
      access(
        validId(x.id) && (await db.get("deskCases", x.id))?.owner === account,
      );
    requireThat(validId(x.id));
    return {
      entries: await db.list("deskHistory", { item: x.id }, 50, "at", cursor),
    };
  }
  if (x.action === "inbox") {
    access(!can("field"));
    const page = await db.list(
      "metadataIndex",
      { outcome: "Candidate" },
      26,
      "checked",
      cursor,
    );
    const items = [];
    for (const m of page.slice(0, 25)) {
      const s = await db.get("newsStories", m.$id);
      if (s && s.digest === m.digest && cleanUrl(s.url))
        items.push({
          id: s.$id,
          country: s.country,
          source: s.url,
          host: new URL(s.url).hostname,
          date: s.published,
          agency: m.agency,
        });
    }
    return { items, next: page.length > 25 ? page[24].$id : null };
  }
  if (x.action === "runs") {
    access(!can("field"));
    const runs = await db.list("deskRuns", {}, 30, "updated", cursor);
    for (const r of runs)
      if (r.task === "Search archive" && r.state === "Completed") {
        const ids = JSON.parse(r.result).matches;
        const stories = ids.length
          ? await db.list("newsStories", { $id: ids }, ids.length)
          : [];
        r.links = stories
          .filter((s) => cleanUrl(s.url))
          .map((s) => ({
            source: s.url,
            id: s.$id,
            country: s.country,
            host: new URL(s.url).hostname,
            date: s.published,
          }));
      }
    return { runs };
  }
  if (x.action === "mail") {
    access(manage || can("audit"));
    const messages = await db.list(
      "notifications",
      {},
      30,
      "$createdAt",
      cursor,
    );
    return {
      messages: messages.map((n) => ({
        id: n.$id,
        state: n.state,
        kind: n.kind,
        at: n.at,
        attempts: n.attempts,
      })),
    };
  }
  access(write);
  return db.transaction(async (t) => {
    const profile = await t.get("profiles", account);
    access(
      trusted(profile) &&
        profile.role === actor.profile.role &&
        !(await t.get("sessionLocks", account)),
    );
    if (x.action === "run") {
      access(manage);
      const task = x.task;
      requireThat(
        [
          "Audit indicators",
          "Refresh indicator",
          "Rescan archive",
          "Reindex drafts",
          "Search archive",
        ].includes(task),
      );
      const argument = ["Refresh indicator", "Search archive"].includes(task)
        ? clean(x.argument, 128, 2)
        : "-";
      const id = key("desk-run", task, argument, Math.floor(now / 60000));
      requireThat(
        !(await t.get("deskRuns", id)),
        "Already requested this minute.",
        409,
      );
      await t.add("deskRuns", id, {
        task,
        argument,
        actor: account,
        state: "Queued",
        wake: at,
        updated: at,
        attempts: 0,
        result: "-",
      });
      await log(t, id, account, "Queued", task, 1, at);
      return { id };
    }
    if (x.action === "create") {
      const kind = x.kind;
      requireThat(
        kinds.includes(kind) && members.some((m) => m.code === x.country),
        "Choose an AU country and record type.",
      );
      access(
        can("research") ||
          review ||
          ["Field visit", "Investigation"].includes(kind),
      );
      const parent = parents[kind] ? clean(x.parent, 36) : "-";
      if (parents[kind]) {
        requireThat(validId(parent));
        const r = await t.get("deskCases", parent);
        requireThat(
          r?.kind === parents[kind] &&
            r.country === x.country &&
            ["Approved", "Published"].includes(r.state),
          "Choose an approved parent in the same country.",
        );
      }
      const source = clean(x.source, 1024);
      requireThat(
        source.startsWith("https://") && cleanUrl(source),
        "Use a valid HTTPS evidence link.",
      );
      const reference = clean(x.reference, 48);
      requireThat(
        /^[A-Za-z0-9_-]+$/.test(reference),
        "Use a stable reference with letters, digits, underscores or hyphens.",
      );
      const stage = clean(x.stage, 32);
      if (["Project", "Milestone"].includes(kind))
        requireThat(stages.includes(stage));
      if (kind === "Claim") requireThat(levels.includes(stage));
      requireThat(
        /^\d{4}-\d\d-\d\d$/.test(x.occurred) &&
          Number.isFinite(Date.parse(x.occurred)) &&
          iso(Date.parse(x.occurred)).slice(0, 10) === x.occurred &&
          x.occurred <= at.slice(0, 10),
        "Supply a valid event date.",
      );
      const id = key("desk", kind, x.country, parent, reference);
      requireThat(
        !(await t.get("deskCases", id)),
        "Reference already exists. Open the existing record.",
        409,
      );
      await t.add("deskCases", id, {
        kind,
        title: clean(x.title, 160, 3),
        summary: clean(x.summary, 2400, 10),
        country: x.country,
        stage,
        reference,
        source,
        parent,
        occurred: x.occurred,
        author: account,
        owner: account,
        reviewer: "-",
        state: "Open",
        priority: "Normal",
        due: "-",
        updated: at,
        revision: 1,
      });
      await log(t, id, account, "Created", "New " + kind, 1, at);
      return { id };
    }
    requireThat(validId(x.id));
    const r = await t.get("deskCases", x.id);
    requireThat(
      r && x.revision === r.revision,
      "Record changed. Refresh before continuing.",
      409,
    );
    if (can("field")) access(r.owner === account);
    const patch = { updated: at, revision: r.revision + 1 };
    const note = clean(x.note, 1400, 5);
    switch (x.action) {
      case "Assign": {
        access(manage || review);
        requireThat(["Open", "Investigating"].includes(r.state));
        const assignee = validId(x.owner) && (await t.get("profiles", x.owner));
        requireThat(
          trusted(assignee) &&
            roles[assignee.role].some((p) =>
              ["research", "review", "field"].includes(p),
            ) &&
            !(await t.get("sessionLocks", x.owner)),
          "Choose an active staff account.",
        );
        requireThat(
          ["High", "Normal", "Low"].includes(x.priority) &&
            /^\d{4}-\d\d-\d\d$/.test(x.due) &&
            Number.isFinite(Date.parse(x.due)) &&
            iso(Date.parse(x.due)).slice(0, 10) === x.due,
        );
        Object.assign(patch, {
          owner: x.owner,
          priority: x.priority,
          due: x.due,
          state: "Investigating",
        });
        break;
      }
      case "Revise":
        access(account === r.owner || manage);
        requireThat(["Open", "Investigating"].includes(r.state));
        requireThat(
          typeof x.source === "string" &&
            x.source.startsWith("https://") &&
            cleanUrl(x.source),
          "Provide an HTTPS source.",
        );
        Object.assign(patch, {
          title: clean(x.title, 160, 3),
          summary: clean(x.summary, 2400, 10),
          source: cleanUrl(x.source),
          owner: account,
        });
        break;
      case "Note":
        access(manage || review || account === r.owner);
        break;
      case "Submit":
        access(account === r.owner || manage);
        requireThat(["Open", "Investigating"].includes(r.state));
        patch.state = "Submitted";
        patch.owner = account;
        break;
      case "Return":
      case "Reject":
      case "Approve":
        access(review && ![r.author, r.owner].includes(account));
        requireThat(r.state === "Submitted");
        if (x.action === "Approve") {
          requireThat(x.confirm === true, "Confirm the evidence review.");
          await register(t, r);
          patch.reviewer = account;
        }
        patch.state = {
          Return: "Investigating",
          Reject: "Rejected",
          Approve: "Approved",
        }[x.action];
        break;
      case "Publish":
        access(review && ![r.author, r.owner, r.reviewer].includes(account));
        requireThat(
          ["Institution", "Project", "Claim", "Milestone"].includes(r.kind) &&
            r.state === "Approved" &&
            x.confirm === true,
          "Confirm public disclosure and rights.",
        );
        if (r.parent !== "-")
          requireThat(
            (await t.get("deskCases", r.parent))?.state === "Published",
            "Publish the parent first.",
          );
        patch.state = "Published";
        break;
      case "Withdraw":
        access(review);
        requireThat(r.state === "Published");
        patch.state = "Withdrawn";
        break;
      default:
        requireThat(false);
    }
    await t.patch("deskCases", x.id, patch);
    if (
      r.kind === "Institution" &&
      ["Approve", "Reject", "Publish", "Return", "Withdraw"].includes(x.action)
    )
      await notify(
        t,
        r.author,
        x.id + "-" + patch.revision,
        "Profile",
        "Institution review",
        "Your institution record has been updated. Check your account.",
        "/account",
        now,
      );
    if (x.action === "Assign" || (x.action === "Return" &&
        !(r.kind === "Institution" && r.author === r.owner)))
      await notify(
        t,
        patch.owner || r.owner,
        x.id + "-" + patch.revision,
        "Profile",
        "Research assignment",
        "Review the assigned case in Research operations.",
        "/admin",
        now,
      );
    await log(t, x.id, account, x.action, note, patch.revision, at);
    return { id: x.id };
  });
}
export async function publishedDesk(db, kind, after) {
  requireThat(
    ["Institution", "Project", "Milestone", "Claim"].includes(kind) &&
      (!after || validId(after)),
  );
  const rows = await db.list(
    "deskCases",
    { state: "Published", kind },
    26,
    "updated",
    after || undefined,
  );
  const items = [];
  for (const r of rows.slice(0, 25)) {
    let p = r,
      visible = true,
      parentTitle = "";
    for (let i = 0; p.parent !== "-" && i < 2; i++) {
      p = await db.get("deskCases", p.parent);
      if (i === 0) parentTitle = p?.title;
      if (p?.state !== "Published") {
        visible = false;
        break;
      }
    }
    if (visible)
      items.push({
        id: r.$id,
        title: r.title,
        country: r.country,
        stage: r.stage,
        source: r.source,
        summary: r.summary,
        occurred: r.occurred,
        parent: r.parent,
        parentTitle,
      });
  }
  return { items, next: rows.length > 25 ? rows[24].$id : null };
}
