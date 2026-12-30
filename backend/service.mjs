import { registry } from "./registry.mjs";
import { adjudicate, benchmarks } from "./adjudication.mjs";
import { contribution, enqueueFeedback, reviewContext } from "./feedback.mjs";
import { developer } from "./developer.mjs";
import { createHash, randomUUID } from "node:crypto";
import { connect, repository } from "./sdk.mjs";
import { validId } from "./config.mjs";
import { impactView, impactAction } from "./impact.mjs";
import { pressRoom, currentRelease } from "./press.mjs";
import {
  cancelDelivery,
  distributionStatus,
  distributionTick,
} from "./distribution.mjs";
import { honours } from "./honours.mjs";
import { awardView } from "./award-view.mjs";
import { deploymentTick } from "./reliability.mjs";
import { awardAction, nominationTick } from "./awards.mjs";
import { enqueue, command, monitor, options } from "./director.mjs";
import { desk, publishedDesk, applyInstitution } from "./desk.mjs";
import { requestData, listRequests } from "./retrieval.mjs";
import { newsView } from "./news.mjs";
import { validateBucket } from "./migrate.mjs";
import { bucket } from "./schema.mjs";
import { publicDesk } from "./dispatches.mjs";
import {
  directory,
  details,
  descriptions,
  confirmed,
  targetName,
  verifiedOrgs,
} from "./participation.mjs";
import { billing } from "./billing.mjs";
import {
  library,
  publicationAction,
  validateStorage,
} from "./publications.mjs";
import { inbox, preference, notify } from "./notifications.mjs";
import { available, enqueueQuestion, answer } from "./questions.mjs";
import atlas from "../src/atlas.json" with { type: "json" };

import {
  roles,
  Failure,
  event,
  adminPage,
  changeAccess,
  operations,
} from "./administration.mjs";
export { Failure };
const languages = ["English", "French", "Swahili", "Arabic", "Portuguese"];
const hash = (data) => createHash("sha256").update(data).digest("hex");
const key = (...pieces) => hash(JSON.stringify(pieces));
const identifier = (...parts) => key(...parts).slice(0, 36);
function check(ok, status = 403, message = "Access denied.") {
  if (!ok) throw new Failure(status, message);
}
function text(s, min, max) {
  check(
    typeof s === "string" &&
      s.trim().length >= min &&
      s.length <= max &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f\uFFFD]/.test(s),
    422,
    "Check input length and formatting.",
  );
  return s.trim();
}
function password(s) {
  text(s, 12, 128);
  return s;
}
function email(s) {
  const value = text(s, 5, 180).toLowerCase();
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 422, "Invalid email.");
  return value;
}
function otp(s) {
  check(
    typeof s === "string" && /^\d{6}$/.test(s),
    422,
    "Enter the six-digit code.",
  );
  return s;
}
const view = (p) => ({
  id: p.$id,
  name: p.name,
  email: p.email,
  disabled: p.disabled,
  role: p.role,
  removal: p.removal,
});
const request = (r) => ({
  id: r.$id,
  account: r.account,
  org: r.org,
  kind: r.kind,
  body: r.body,
  state: r.state,
  reason: r.reason === "-" ? "" : r.reason,
  at: Date.parse(r.$createdAt),
  attached: r.attached,
});
const activeClaim = async (db, account, org) => {
  const [claim] = await db.list(
    "requests",
    { account, org, kind: "Claim", state: "Approved" },
    1,
  );
  return (
    !!claim &&
    confirmed(
      await db.get("profiles", account),
      await db.get("participation", claim.$id),
    ) &&
    !(await db.get("sessionLocks", account))
  );
};
export function service(
  c,
  sdk = connect(c),
  db = repository(sdk.db, c.databaseId),
  stripe,
) {
  db.deskEnabled = Boolean(c.surface);
  const { bucketId } = c;
  const dev = developer(db, c, sdk.users);
  const payments = billing(db, c, stripe);
  async function identity(secret) {
    check(secret, 401, "Please sign in.");
    const auth = sdk.session(secret);
    const user = await auth.get();
    const profile = await db.get("profiles", user.$id);
    check(
      user.status &&
        profile &&
        !profile.disabled &&
        !(await db.get("sessionLocks", user.$id)) &&
        user.registration === profile.registered &&
        Object.hasOwn(roles, profile.role),
    );
    const verified = user.emailVerification === true;
    const staff = profile.role !== "Member";
    const mfa = user.mfa === true;
    if (mfa) {
      const current = await auth.getSession({ sessionId: "current" });
      if (new Set(current.factors ?? []).size < 2) {
        throw Object.assign(new Failure(401, "Two-step sign-in required."), {
          type: "user_more_factors_required",
        });
      }
    }
    const permissions = verified && staff && mfa && c.surface !== "public" ? roles[profile.role] : [];
    return {
      auth,
      user,
      profile,
      verified,
      mfa,
      permissions,
      account: user.$id,
    };
  }
  async function site(secret) {
    const records = await directory(db);
    const represented = await verifiedOrgs(db);
    for (const r of records) r.represented = represented.has(r.alias);
    const ids = new Map(
      records.flatMap((r) => [
        [r.alias, r.id],
        [r.id, r.id],
      ]),
    );
    const data = {
      records,
      backend: "appwrite",
      registerEnabled:c.surface==="public",
      staffSite:c.surface==="admin",
      setup: false,
      languages,
      me: null,
      updates: (
        await db.list("requests", { kind: "Profile", state: "Approved" })
      )
        .filter((r) => ids.has(r.org))
        .map((r) => ({
          org: ids.get(r.org),
          body: r.body,
          decided: Date.parse(r.$updatedAt),
        }))
        .sort((a, b) => a.decided - b.decided),
    };
    if (!secret) return data;
    let actor;
    try {
      actor = await identity(secret);
    } catch (e) {
      if (e.code === 401 || [401, 403].includes(e.status)) return data;
      throw e;
    }
    const { account, profile: p, user, permissions, verified, mfa } = actor;
    data.assistance = verified && (await available(db));
    const mine = verified ? await db.list("requests", { account }) : [];
    const describe = await descriptions(db, mine);
    const history = await reviewContext(db, mine);
    data.me = {
      ...view(p),
      ...(c.surface === "public" ? { role: "Member" } : {}),
      applications: verified&&c.surface==="public"?(await db.list("deskCases",{author:account,kind:"Institution"},50)).map(r=>({id:r.$id,title:r.title,state:r.state})):[],
      unread: verified
        ? await db.count("notifications", { account, unread: true })
        : 0,
      email: user.email,
      locale: p.locale,
      country: p.country === "-" ? "" : p.country,
      updates: p.updates,
      permissions,
      verified,
      mfa,
      saved: verified
        ? (await db.list("bookmarks", { account })).map((b) => b.org)
        : [],
      requests: mine.map((r) => ({
        ...request(r),
        ...describe(r),
        resolution: history(r.$id).decision?.stage,
        org: ids.get(r.org) ?? r.org,
      })),
    };
    return data;
  }
  async function googleStart(success, failure) {
    return sdk.guest.createOAuth2Token({
      provider: "google",
      success,
      failure,
    });
  }
  async function googleComplete(userId, token) {
    check(
      validId(userId) &&
        typeof token === "string" &&
        /^[!-~]{16,256}$/.test(token),
      400,
      "Invalid Google sign-in.",
    );
    const session = await sdk.login.createSession({ userId, secret: token });
    check(session.secret, 503, "Appwrite session configuration unavailable.");
    try {
      const user = await sdk.session(session.secret).get();
      check(
        user.$id === userId && user.status && user.emailVerification === true,
      );
      await db.transaction(async (t) => {
        if (await t.get("profiles", userId)) return;
        check(!(await t.get("sessionLocks", userId)));
        const name =
          typeof user.name === "string" && user.name.trim().length >= 2
            ? user.name.trim().slice(0, 60)
            : "Google user";
        await t.add("profiles", userId, {
          registered: user.registration,
          name,
          email: email(user.email),
          role: "Member",
          disabled: false,
          removal: false,
          locale: "English",
          country: "-",
          updates: false,
          consentVersion: "preview-1",
        });
        await event(t, userId, "Registered");
      });
      const actor = await identity(session.secret);
      await event(db, actor.account, "Signed in");
      return { cookie: session.secret };
    } catch (e) {
      if (e.type === "user_more_factors_required") {
        const challenge = await sdk
          .session(session.secret)
          .createMfaChallenge({ factor: "email" });
        return { cookie: session.secret, challenge: challenge.$id };
      }
      await sdk
        .session(session.secret)
        .deleteSession({ sessionId: "current" })
        .catch(() => {});
      throw e;
    }
  }
  async function dashboard(secret) {
    const actor = await identity(secret);
    const { permissions } = actor;
    check(
      permissions.some((p) =>
        ["manage", "review", "research", "audit","field"].includes(p),
      ),
    );
    const can = (p) => permissions.includes(p);
    const publicNames = new Map(
      (await directory(db)).flatMap((r) => [
        [r.id, r.name],
        [r.alias, r.name],
      ]),
    );
    const [
      missions,
      backlog,
      projects,
      reviewed,
      sourceCount,
      allowed,
      profiles,
      rows,
    ] = await Promise.all([
      db.count("missions"),
      db.count("requests", { state: "Pending" }),
      db.count("projects"),
      db.count("institutions", { state: "Reviewed" }),
      db.count("sources"),
      db.count("sources", { state: "Allowed" }),
      [],
      can("review")
        ? db.list("requests", { state: ["Pending", "Approved"] })
        : [],
    ]);
    const ids = [...new Set(rows.map((r) => r.account))];
    for (let i = 0; i < ids.length; i += 50)
      profiles.push(
        ...(await db.list("profiles", { $id: ids.slice(i, i + 50) }, 50)),
      );
    const describe = await descriptions(db, rows);
    const review = await reviewContext(db, rows);
    const indicators = rows.some((r) => contribution(r.kind))
      ? await benchmarks(db)
      : new Map();
    const byId = new Map(profiles.map((p) => [p.$id, p]));
    return {
      summary: {
        missions,
        backlog,
        projects,
        reviewed,
        sourceCount,
        allowed,
        profiles: publicNames.size,
        remaining: 0,
        model: false,
        failures: 0,
      },
      hosted: true,
      distribution: can("manage")
        ? await distributionStatus(db, c.press)
        : undefined,
      deskEnabled:c.surface==="admin",
      director: can("field")&&!can("research") ? undefined : await monitor(db, actor),
      roles: Object.keys(roles),
      access: can("audit") ? roles : undefined,
      operations: can("audit")
        ? {
            ...(await operations(db)),
            storage: await ready().then(
              () => true,
              () => false,
            ),
          }
        : undefined,
      users: [],
      queue: rows
        .filter((r) => byId.has(r.account) && !byId.get(r.account).disabled)
        .map((r) => ({
          ...request(r),
          ...describe(r),
          ...review(r.$id),
          indicator: indicators.get(describe(r).target)?.summary,
          institution: publicNames.get(r.org) ?? "Unavailable institution",
          name: byId.get(r.account).name,
          applicantEmail:
            r.kind === "Claim" ? byId.get(r.account).email : undefined,
        })),
      events: [],
      missions: can("research")
        ? (
            await db.list(
              "missions",
              can("review") ? {} : { actor: actor.account },
              100,
            )
          ).map((m) => ({
            id: m.$id,
            objective: m.objective,
            status: m.state,
            created: Date.parse(m.$createdAt),
          }))
        : [],
    };
  }
  async function submit(actor, x) {
    const { account } = actor,
      kind = {
        claim: "Claim",
        profile: "Profile",
        correction: "Correction",
        evidence: "Evidence",
        observation: "Observation",
      }[x.op],
      id = randomUUID();
    // The ranked public ID survives changes in catalogue coverage.
    const records = await directory(db);
    const org = records.find((r) => r.id === x.org || r.alias === x.org)?.alias;
    check(org, 422, "Choose a published institution.");
    const detail = details(
      records,
      actor,
      { ...x, org, target: x.target === x.org ? org : x.target },
      kind,
    );
    const body = text(x.body, 12, 800);
    let attachment;
    if (x.attachment !== undefined) {
      text(x.attachment, 1, bucket.maximumFileSize);
      const value = x.attachment;
      check(
        !/[<>\x00-\x08\x0e-\x1f]/.test(value) &&
          Buffer.byteLength(value) <= bucket.maximumFileSize,
        422,
        "Only plain UTF-8 text up to 8 KiB is supported.",
      );
      attachment = Buffer.from(value, "utf8");
    }
    const lockKey =
      detail.target === org
        ? key(account, org, kind)
        : key(account, org, kind, detail.target);
    async function validate(t) {
      check(
        !(await t.list("requests", { lockKey }, 1)).length,
        409,
        "You already have an open request for this subject.",
      );
      if (detail.capacity === "Institution")
        check(await activeClaim(t, account, org));
    }
    await validate(db);
    if (attachment) {
      await sdk.storage.createFile({
        bucketId,
        fileId: id,
        file: new File([attachment], "evidence.txt", { type: "text/plain" }),
        permissions: [],
      });
    }
    try {
      await db.transaction(async (t) => {
        await validate(t);
        await t.add("participation", id, detail);
        if (contribution(kind)) await enqueueFeedback(t, id, x);
        await t.add("requests", id, {
          account,
          org,
          kind,
          body,
          state: "Pending",
          lockKey,
          reason: "-",
          reviewer: "-",
          attached: !!attachment,
        });
        if (attachment)
          await t.add("attachments", id, {
            account,
            requestId: id,
            digest: hash(attachment),
            bytes: attachment.length,
          });
        await event(t, account, "Submitted " + kind, id);
      });
    } catch (e) {
      // A timeout can mean the commit succeeded. Never delete a referenced file.
      if (
        attachment &&
        (e instanceof Failure || e.code === 409 || e.code === 400)
      )
        await sdk.storage.deleteFile({ bucketId, fileId: id }).catch(() => {});
      throw e;
    }
  }
  async function download(secret, id) {
    const actor = await identity(secret);
    check(actor.verified && validId(id));
    const r = await db.get("requests", id);
    check(
      r?.attached &&
        (r.account === actor.account || actor.permissions.includes("review")),
    );
    const file = await checkedFile(db, r);
    await event(db, actor.account, "Downloaded attachment", id);
    return file;
  }
  async function checkedFile(store, r) {
    const id = r.$id;
    const meta = await store.get("attachments", id);
    check(meta?.account === r.account && meta.requestId === id);
    const file = Buffer.from(
      await sdk.storage.getFileDownload({ bucketId, fileId: id }),
    );
    check(
      file.length === meta.bytes && hash(file) === meta.digest,
      409,
      "File integrity check failed.",
    );
    return file;
  }
  async function account(secret, x) {
    const { op, id, org } = x;
    if (op === "logout") {
      if (secret)
        await sdk
          .session(secret)
          .deleteSession({ sessionId: "current" })
          .catch((e) => {
            if (e.code !== 401 && e.code !== 404) throw e;
          });
      return { cookie: "" };
    }
    if (op === "recover") {
      const address = email(x.email);
      try {
        await sdk.guest.createRecovery({
          email: address,
          url: c.origin + "/auth/reset",
        });
      } catch (e) {
        if (e.code !== 404) throw e;
      }
      return {};
    }
    if (op === "reset" || op === "verify") {
      const { userId } = x;
      check(
        validId(userId) &&
          typeof x.secret === "string" &&
          /^[!-~]{16,256}$/.test(x.secret),
        422,
        "Open the complete link from your email.",
      );
      const token = { userId, secret: x.secret };
      if (op === "verify") {
        await sdk.guest.updateEmailVerification(token);
        return {};
      }
      await sdk.guest.updateRecovery({
        ...token,
        password: password(x.password),
      });
      await sdk.users.deleteSessions({ userId });
      return { cookie: "", signedOut: true };
    }
    if (op === "login" || op === "register") {
      const credentials = {
        email: email(x.email),
        password: password(x.password),
      };
      if (op === "register") {
        check(x.consent === true && !x.code, 422, "Consent is required.");
        const name = text(x.name, 2, 60);
        const user = await sdk.guest.create({
          userId: randomUUID(),
          name,
          ...credentials,
        });
        await db.transaction(async (t) => {
          await t.add("profiles", user.$id, {
            registered: user.registration,
            name,
            email: user.email,
            role: "Member",
            disabled: false,
            removal: false,
            locale: "English",
            country: "-",
            updates: false,
            consentVersion: "preview-1",
          });
          await event(t, user.$id, "Registered");
        });
      }
      const session = await sdk.login.createEmailPasswordSession(credentials);
      check(session.secret, 503, "Appwrite session configuration unavailable.");
      try {
        const a = await identity(session.secret);
        await event(db, a.account, "Signed in");
      } catch (e) {
        if (e.type === "user_more_factors_required") {
          const challenge = await sdk
            .session(session.secret)
            .createMfaChallenge({ factor: "email" });
          return { cookie: session.secret, challenge: challenge.$id };
        }
        await sdk
          .session(session.secret)
          .deleteSession({ sessionId: "current" })
          .catch(() => {});
        throw e;
      }
      return { cookie: session.secret };
    }
    if (op === "challenge") {
      check(secret && validId(x.challenge));
      const session = await sdk
        .session(secret)
        .updateMfaChallenge({ challengeId: x.challenge, otp: otp(x.otp) });
      const a = await identity(session.secret || secret);
      await event(db, a.account, "Signed in with MFA");
      return { cookie: session.secret || secret };
    }
    const actor = await identity(secret);
    const { account, permissions, auth } = actor;
    if (op === "sendVerification") {
      await auth.createEmailVerification({ url: c.origin + "/auth/verify" });
      return {};
    }
    check(actor.verified, 403, "Verify your email first.");
    if(op==="applyInstitution"){
      check(c.surface==="public");
      return applyInstitution(db,actor,x);
    }
    if (["readNotice", "subscribe", "unsubscribe"].includes(op)) {
      try {
        return await db.transaction(async (t) => {
          const profile = await t.get("profiles", account);
          check(
            profile &&
              !profile.disabled &&
              !(await t.get("sessionLocks", account)),
          );
          return preference(t, { ...actor, profile }, x);
        });
      } catch (e) {
        if (e.notice) throw new Failure(422, e.message);
        throw e;
      }
    }
    if (op === "ask") {
      try {
        return await db.transaction((t) => enqueueQuestion(t, actor, x));
      } catch (e) {
        if (e.name === "ImpactError") throw new Failure(422, e.message);
        throw e;
      }
    }
    if (op === "enableMfa") {
      await auth.updateMFA({ mfa: true });
      await auth.deleteSessions();
      await event(db, account, "MFA enabled");
      return { cookie: "", signedOut: true };
    }
    if (op === "password") {
      await auth.updatePassword({
        oldPassword: password(x.current),
        password: password(x.password),
      });
      await auth.deleteSessions();
      await event(db, account, "Password changed");
      return { cookie: "", signedOut: true };
    }
    if (
      ["claim", "profile", "correction", "observation", "evidence"].includes(op)
    ) {
      await submit(actor, x);
      return {};
    }
    if (["role", "disable", "revokeSessions", "retrySessions"].includes(op))
      return changeAccess(db, sdk.users, actor, x);
    if (op === "publication" && x.action === "publish") {
      check(
        permissions.includes("review") && validId(x.id) && x.consent === true,
      );
      const candidate = await db.get("publications", x.id);
      check(
        candidate?.state === "Review" &&
          candidate.actor !== account &&
          candidate.version === x.version,
      );
      // Verify both stored artifacts before starting the short release transaction.
      for (const ext of ["pdf", "pptx"])
        await library(db, sdk.storage, actor, x.id, ext);
    }
    await db.transaction(async (t) => {
      const latest = await t.get("profiles", account);
      check(
        latest &&
          !latest.disabled &&
          latest.role === actor.profile.role &&
          !(await t.get("sessionLocks", account)),
      );
      let subject = account,
        action = op;
      if (op === "retrieve") return requestData(t, actor, x, Date.now());
      if (op === "adjudicate") {
        check(permissions.includes("review") && validId(id));
        const r = await t.get("requests", id);
        check(
          r && r.account !== account && !(await activeClaim(t, account, r.org)),
        );
        if (
          r.attached &&
          ["Confirmed", "Proposed", "Applied"].includes(x.stage)
        )
          await checkedFile(t, r);
        return adjudicate(
          t,
          actor,
          r,
          await t.get("participation", id),
          x,
          activeClaim,
          Date.now(),
        );
      }
      if (op === "cancelDelivery") {
        check(validId(id));
        return cancelDelivery(t, actor, id, Date.now());
      }
      if (op === "publication")
        return publicationAction(t, actor, x, Date.now(), c.press);
      if (op === "awards") {
        try {
          return await awardAction(
            t,
            actor,
            x,
            c.awardKey,
            Date.now(),
            c.press,
          );
        } catch (e) {
          if (e.name === "ImpactError") throw new Failure(422, e.message);
          throw e;
        }
      } else if (op === "impact") {
        try {
          return await impactAction(t, actor, x);
        } catch (e) {
          if (e.name === "ImpactError") throw new Failure(422, e.message);
          throw e;
        }
      } else if (op === "director") {
        try {
          return await command(t, actor, x, Date.now());
        } catch (e) {
          if (e.director)
            throw new Failure(
              403,
              "Check permission, action and current mission state.",
            );
          throw e;
        }
      } else if (op === "preferences") {
        check(
          languages.includes(x.locale) &&
            (x.country === "" ||
              atlas.countries.some((v) => v.code === x.country)),
          422,
        );
        await t.patch("profiles", account, {
          name: text(x.name, 2, 60),
          locale: x.locale,
          country: x.country || "-",
        });
      } else if (op === "removal") {
        if (x.request === true)
          await preference(t, actor, { op: "unsubscribe" });
        await t.patch("profiles", account, { removal: x.request === true });
      } else if (op === "save") {
        check(
          validId(org) &&
            typeof x.saved === "boolean" &&
            (!x.saved || (await directory(t)).some((o) => o.id === org)),
        );
        const rowId = identifier(account, org),
          exists = await t.get("bookmarks", rowId);
        if (x.saved === true && !exists)
          await t.add("bookmarks", rowId, { account, org });
        if (!x.saved && exists) await t.remove("bookmarks", rowId);
        subject = org;
      } else if (op === "decide" || op === "withdraw") {
        check(validId(id));
        const r = await t.get("requests", id);
        check(r);
        const withdrawing = op === "withdraw";
        const release = r.kind === "Claim" && r.state === "Approved";
        if (withdrawing)
          check(r.account === account && (r.state === "Pending" || release));
        else {
          check(
            permissions.includes("review") &&
              x.consent === true &&
              r.account !== account &&
              !(await activeClaim(t, account, r.org)),
          );
          const owner = await t.get("profiles", r.account);
          check(owner && !owner.disabled);
          check(
            r.state === "Pending"
              ? ["Approved", "Rejected"].includes(x.state)
              : r.state === "Approved" &&
                  ["Profile", "Claim"].includes(r.kind) &&
                  x.state === "Revoked",
          );
          if (x.state === "Approved") {
            const d = await t.get("participation", id);
            check(!owner.removal && !(await t.get("sessionLocks", r.account)));
            targetName(await directory(t), r.org, d?.target ?? r.org);
            if (r.attached) await checkedFile(t, r);
            if (r.kind === "Claim") {
              check(
                d &&
                  [
                    "Official register",
                    "Independent callback",
                    "Authorization letter",
                  ].includes(x.method) &&
                  confirmed(owner, { ...d, method: x.method }),
                422,
                "Check the authority independently and record a verification method. Legacy applicants must resubmit.",
              );
              await t.patch("participation", id, { method: x.method });
            }
            if (r.kind === "Profile" || d?.capacity === "Institution")
              check(await activeClaim(t, r.account, r.org));
          }
        }
        const state = withdrawing
          ? release
            ? "Revoked"
            : "Withdrawn"
          : x.state;
        const lockKey =
          state === "Approved" && r.kind === "Claim" ? r.lockKey : id;
        await t.patch("requests", id, {
          state,
          lockKey,
          reviewer: account,
          reason: withdrawing ? state : text(x.reason, 8, 400),
        });
        if (r.kind === "Claim" && state === "Revoked") {
          for (const p of await t.list("requests", {
            account: r.account,
            org: r.org,
            state: "Pending",
          }))
            if (
              p.kind === "Profile" ||
              (await t.get("participation", p.$id))?.capacity === "Institution"
            )
              await t.patch("requests", p.$id, {
                state: "Rejected",
                lockKey: p.$id,
                reviewer: account,
                reason: "Representation revoked",
              });
        }
        action = r.kind + " " + state;
        await notify(
          t,
          r.account,
          id + "-" + state,
          "Profile",
          r.kind + " · " + state,
          "Your institutional request has been updated. Sign in to review the decision.",
          "/account",
        );
        subject = id;
      } else if (op === "create") {
        check(
          permissions.includes("research") &&
            atlas.countries.some((v) => v.region === x.region) &&
            Number.isInteger(x.year) &&
            x.year >= 1900 &&
            x.year <= 2100,
        );
        subject = randomUUID();
        let opt;
        try {
          opt = options(x);
        } catch {
          throw new Failure(422, "Check country, indicator or schedule.");
        }
        await enqueue(
          t,
          subject,
          {
            actor: account,
            objective: text(x.objective, 4, 180),
            region: x.region,
            period: x.year,
            depth: "Rapid",
            cap: 20,
          },
          opt,
          Date.now(),
        );
      } else check(false, 422, "Unknown action.");
      await event(t, account, action, subject);
    });
    return {};
  }
  async function ready() {
    await Promise.all([
      ...[
        "profiles",
        "apiLicenses",
        "memberships",
        "publications",
        "workers",
        ...(c.surface?["deskCases","deskHistory","deskRuns"]:[]),
      ].map((table) => db.list(table, {}, 1)),
      sdk.storage.getBucket({ bucketId }).then((v) => validateBucket(v)),
      validateStorage(sdk.storage),
    ]);
  }
  async function impact(secret, id) {
    const actor = await identity(secret);
    check(actor.verified);
    try {
      return await impactView(db, actor, id);
    } catch (e) {
      if (e.name === "ImpactError") throw new Failure(422, e.message);
      throw e;
    }
  }
  async function awards(secret, id) {
    const actor = secret ? await identity(secret) : null;
    try {
      return await awardView(db, actor, id, c.awardKey);
    } catch (e) {
      if (e.name === "ImpactError") throw new Failure(422, e.message);
      throw e;
    }
  }
  async function guarded(secret, category, fn) {
    try {
      return await fn();
    } catch (e) {
      if (
        [401, 403].includes(e.status ?? e.code) &&
        e.type !== "user_more_factors_required"
      ) {
        const id =
          secret && category !== "Authentication"
            ? await identity(secret)
                .then((a) => a.account)
                .catch(() => "anonymous")
            : "anonymous";
        await event(db, id, category + " denied").catch(() =>
          console.error("Access event unavailable"),
        );
      }
      throw e;
    }
  }
  async function question(secret, id) {
    const actor = await identity(secret);
    try {
      return await answer(db, actor, id);
    } catch (e) {
      if (e.name === "ImpactError")
        throw new Failure(404, "Unavailable request.");
      throw e;
    }
  }
  return {
    honours: (citation) => honours(db, c.awardKey, citation),
    pressRoom: (lang, id) => pressRoom(db, c, lang, id),
    deploymentTick: () => deploymentTick(db),
    distributionTick: c.press
      ? () => distributionTick(db, c.press, (job) => currentRelease(db, c, job))
      : undefined,
    nominationTick: c.awardKey
      ? () => nominationTick(db, c.awardKey, Date.now, c.press)
      : undefined,
    registry: (code) => registry(db, code),
    site,
    googleStart,
    googleComplete,
    webhook: payments.webhook,
    licensed: dev.data,
    partner: dev.receive,
    async developer(secret, admin, x, after) {
      return guarded(secret, "Developer", async () => {
        const actor = await identity(secret);
        return x ? dev.action(actor, x) : dev.view(actor, admin, after);
      });
    },
    async billing(secret, section, x, query) {
      return guarded(secret, "Billing", async () => {
        const actor = await identity(secret);
        if (x) return payments.action(actor, x);
        if (section === "premium" || section === "premium.csv")
          return payments.premium(actor, section === "premium.csv", query);
        return payments.view(actor, section === "admin/billing");
      });
    },
    async library(secret, internal, id, format, after) {
      return library(
        db,
        sdk.storage,
        internal ? await identity(secret) : null,
        id,
        format,
        after,
      );
    },
    async retrieval(secret) {
      return listRequests(db, await identity(secret));
    },
    async inbox(secret, after) {
      const actor = await identity(secret);
      check(actor.verified);
      try {
        return await inbox(db, actor, after);
      } catch (e) {
        if (e.notice) throw new Failure(422, e.message);
        throw e;
      }
    },
    publishedDesk: (kind,after)=>{check(c.surface==="public",404,"Register unavailable.");return publishedDesk(db,kind,after);},
    async desk(secret, input) {
      return guarded(secret, "Administration", async () => {
        check(c.surface === "admin");
        return desk(db, await identity(secret), input);
      });
    },
    async dashboard(secret) {
      return guarded(secret, "Dashboard", () => dashboard(secret));
    },
    dispatches: () => publicDesk(db),
    async news(secret, query) {
      return newsView(db, await identity(secret), query);
    },
    async administration(secret, section, query) {
      return guarded(secret, "Administration", async () => {
        const actor = await identity(secret);
        const result = await adminPage(db, actor, section, query);
        if (section !== "audit")
          await event(
            db,
            actor.account,
            "Viewed administration records",
            section,
          );
        return result;
      });
    },
    async account(secret, x) {
      const category = [
        "login",
        "challenge",
        "reset",
        "verify",
        "password",
        "enableMfa",
      ].includes(x.op)
        ? "Authentication"
        : [
              "role",
              "disable",
              "revokeSessions",
              "retrySessions",
              "publication",
              "director",
              "decide",
              "create",
              "awards",
              "impact",
            ].includes(x.op)
          ? "Privileged action"
          : null;
      return category
        ? guarded(secret, category, () => account(secret, x))
        : account(secret, x);
    },
    download,
    ready,
    impact,
    awards,
    question,
  };
}
