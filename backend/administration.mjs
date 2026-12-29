import { createHash, randomUUID } from "node:crypto";
import { validId } from "./config.mjs";
import { notify } from "./notifications.mjs";

export const roles = {
  Member: [],
  Researcher: ["research"],
  FieldOfficer: ["field"],
  ProjectOfficer: ["research"],
  InstitutionalRelations: ["research"],
  DataAnalyst: ["research"],
  VerificationOfficer: ["review"],
  Editor: ["review"],
  Auditor: ["audit"],
  Judge: ["judge"],
  Integrity: ["integrity"],
  Administrator: ["research", "review", "audit", "manage"],
};
export class Failure extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function requireAccess(ok, status = 403, message = "Access denied.") {
  if (!ok) throw new Failure(status, message);
}
export const event = (db, actor, action, subject = "-") =>
  db.add("events", randomUUID(), { actor, action, subject });
const state = (p) => p.role + (p.disabled ? " · suspended" : " · enabled");
const digest = (r) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        r.revision,
        r.previous,
        r.at,
        r.actor,
        r.subject,
        r.action,
        r.prior,
        r.result,
        r.reason,
      ]),
    )
    .digest("hex");
const origin = "0".repeat(64);
export async function changeAccess(db, users, actor, x) {
  const { account, permissions } = actor,
    { id, op } = x;
  requireAccess(
    permissions.includes("manage") && validId(id) && id !== account,
  );
  const changeId = await db.transaction(async (t) => {
    // Every decision competes for a unique revision, including concurrent administrator changes.
    const [last] = await t.list("accessChanges", {}, 1, "revision");
    const admin = await t.get("profiles", account),
      p = await t.get("profiles", id);
    requireAccess(
      admin?.role === "Administrator" &&
        !admin.disabled &&
        !(await t.get("sessionLocks", account)) &&
        p,
    );
    const pending = await t.get("sessionLocks", id);
    if (op === "retrySessions") {
      requireAccess(
        pending && x.changeId === pending.changeId,
        409,
        "Refresh the pending session list.",
      );
      return pending.changeId;
    }
    requireAccess(
      !pending &&
        x.expectedRole === p.role &&
        x.expectedDisabled === p.disabled,
      409,
      "Account changed or locked. Refresh and check its status.",
    );
    requireAccess(
      x.consent === true &&
        typeof x.reason === "string" &&
        x.reason.trim().length >= 8 &&
        x.reason.length <= 300 &&
        !/[\x00-\x1f\x7f]/.test(x.reason),
      422,
      "Confirm the action and provide a short reason.",
    );
    const patch = {};
    if (op === "role") {
      requireAccess(
        typeof x.role === "string" &&
          Object.hasOwn(roles, x.role) &&
          x.role !== p.role &&
          !p.disabled,
        422,
        "Choose a different valid role for an enabled account.",
      );
      patch.role = x.role;
    } else if (op === "disable") {
      requireAccess(
        typeof x.disabled === "boolean" && x.disabled !== p.disabled,
        422,
        "Invalid account state.",
      );
      patch.disabled = x.disabled;
    } else requireAccess(op === "revokeSessions");
    requireAccess(
      !last || digest(last) === last.digest,
      409,
      "Access history requires integrity review.",
    );
    const change = {
      actor: account,
      subject: id,
      action:
        op === "role"
          ? "Role changed"
          : op === "disable"
            ? x.disabled
              ? "Suspended"
              : "Restored"
            : "Session reset",
      prior: state(p),
      result: state({ ...p, ...patch }),
      reason: x.reason.trim(),
      at: new Date().toISOString(),
      revision: (last?.revision ?? 0) + 1,
      previous: last?.digest ?? origin,
    };
    const key = randomUUID();
    await t.add("accessChanges", key, { ...change, digest: digest(change) });
    await t.add("sessionLocks", id, { changeId: key });
    if (Object.keys(patch).length) await t.patch("profiles", id, patch);
    await event(t, account, change.action, id);
    await notify(
      t,
      id,
      key,
      "Access",
      "Account access updated",
      change.action +
        " · " +
        change.result +
        ". Review your account and contact the administrator if unexpected.",
      "/account",
    );
    return key;
  });
  // Auth operations cannot be part of the TablesDB transaction. Deny access until confirmed.
  try {
    await users.deleteSessions({ userId: id });
    await db.transaction(async (t) => {
      const lock = await t.get("sessionLocks", id);
      if (lock?.changeId !== changeId) return;
      await t.remove("sessionLocks", id);
      await event(t, account, "Sessions revoked", id);
    });
  } catch {
    await event(db, account, "Session revocation pending", id).catch(() => {});
    throw new Failure(
      503,
      "Decision recorded. Account locked until session revocation succeeds. Refresh Accounts to retry.",
    );
  }
  return {};
}
export async function operations(db) {
  const counts = {
    accounts: ["profiles"],
    suspended: ["profiles", { disabled: true }],
    removals: ["profiles", { removal: true }],
    locked: ["sessionLocks"],
    queuedQuestions: ["questions", { state: "Queued" }],
    runningQuestions: ["questions", { state: "Running" }],
    pendingSources: ["leads", { state: "Pending" }],
    reserved: ["charges", { state: "Reserved" }],
    releases: ["releases", { state: "Public" }],
    queuedMail: ["notifications", { state: "Queued" }],
    failedMail: ["notifications", { state: "Failed" }],
    uncertainMail: ["notifications", { state: "Unconfirmed" }],
  };
  const entries = await Promise.all(
    Object.entries(counts).map(async ([k, args]) => [
      k,
      await db.count(...args),
    ]),
  );
  const now = Date.now();
  const denied = await db.list(
    "events",
    {
      action: [
        "Authentication denied",
        "Administration denied",
        "Billing denied",
          "Developer denied",
        "Dashboard denied",
        "Privileged action denied",
      ],
    },
    100,
  );
  const recentDenials = denied.filter(
    (e) => Date.parse(e.$createdAt) >= now - 900000,
  ).length;
  return {
    at: new Date(now).toISOString(),
    recentDenials,
    ...Object.fromEntries(entries),
  };
}
export async function adminPage(db, actor, section, query = {}) {
  const users = section === "users",
    changes = section === "changes",
    locks = section === "locks";
  requireAccess(
    ["users", "locks", "changes", "audit"].includes(section) &&
      actor.permissions.includes(users || locks ? "manage" : "audit"),
  );
  const after = query.after || undefined;
  requireAccess(!after || validId(after), 422, "Invalid page.");
  const where = {};
  requireAccess(
    (query.value === undefined || typeof query.value === "string") &&
      (!query.filter || typeof query.filter === "string"),
    422,
    "Invalid filter.",
  );
  const filter = query.filter,
    value = query.value?.trim();
  requireAccess(!value || filter, 422, "Choose a filter.");
  if (filter && value) {
    const allowed = users
      ? ["role", "email", "disabled", "removal", "$id"]
      : locks
        ? []
        : changes
          ? ["actor", "subject"]
          : ["actor", "subject", "action"];
    requireAccess(
      allowed.includes(filter) && value.length <= 180,
      422,
      "Invalid filter.",
    );
    if (["disabled", "removal"].includes(filter))
      requireAccess(["true", "false"].includes(value), 422, "Invalid status.");
    if (filter === "role")
      requireAccess(Object.hasOwn(roles, value), 422, "Invalid role.");
    if (["actor", "$id"].includes(filter))
      requireAccess(validId(value), 422, "Invalid identifier.");
    where[filter] = ["disabled", "removal"].includes(filter)
      ? value === "true"
      : filter === "email"
        ? value.toLowerCase()
        : value;
  }
  const table = users
    ? "profiles"
    : locks
      ? "sessionLocks"
      : changes
        ? "accessChanges"
        : "events";
  const rows = await db.list(
    table,
    where,
    21,
    changes ? "revision" : "$createdAt",
    after,
  );
  const page = rows.slice(0, 20);
  const next = rows.length > 20 ? page.at(-1).$id : null;
  if (users || locks) {
    const ids = page.map((r) => r.$id);
    const related = ids.length
      ? await db.list(
          users ? "sessionLocks" : "profiles",
          { $id: ids },
          ids.length,
        )
      : [];
    const profiles = users ? page : related,
      pending = locks ? page : related;
    return {
      next,
      users: profiles.map((p) => ({
        id: p.$id,
        name: p.name,
        email: p.email,
        role: p.role,
        disabled: p.disabled,
        removal: p.removal,
        registered: p.registered,
        lock: pending.find((l) => l.$id === p.$id)?.changeId,
      })),
    };
  }
  return {
    next,
    events: page.map((r, i) => {
      const basic = {
        id: r.$id,
        actor: r.actor,
        action: r.action,
        subject: r.subject,
        at: changes ? r.at : r.$createdAt,
      };
      if (!changes) return basic;
      const prev = rows[i + 1];
      const intact =
        r.digest === digest(r) &&
        (value ||
          (r.revision === 1
            ? !prev && r.previous === origin
            : prev?.digest === r.previous &&
              prev?.revision === r.revision - 1));
      return {
        ...basic,
        prior: r.prior,
        result: r.result,
        reason: r.reason,
        revision: r.revision,
        digest: r.digest,
        previous: r.previous,
        intact: !!intact,
      };
    }),
  };
}
