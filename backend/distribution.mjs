import { createHmac } from "node:crypto";
import { languages } from "../research/briefing.mjs";
import { controls, iso, key } from "./spending.mjs";
import { cleanUrl } from "./feeds.mjs";
import { Failure, event } from "./administration.mjs";

const never = "9999-12-31T23:59:59.999Z";
export function channels(env, allowed, reserved) {
  const get = (k) => env[k]?.trim() || "";
  const check = (ok) => {
    if (!ok) throw Error("Invalid press distribution configuration");
  };
  const enabled = get("PRESS_AUTO_PUBLISH");
  check(["", "true", "false"].includes(enabled));
  const out = [];
  const secrets = new Set(reserved);
  for (const [name, prefix] of [
    ["Mastodon", "MASTODON"],
    ["Media", "MEDIA"],
  ]) {
    const url = get("PRESS_" + prefix + "_URL"),
      secret = get("PRESS_" + prefix + "_SECRET");
    if (!url && !secret) continue;
    check(
      allowed &&
        cleanUrl(url) &&
        secret.length >= 32 &&
        !/\s/.test(secret) &&
        !secrets.has(secret),
    );
    secrets.add(secret);
    const u = new URL(url);
    check(
      !u.search &&
        !u.hash &&
        u.hostname !== new URL(get("SITE_ORIGIN")).hostname,
    );
    if (name === "Mastodon") check(u.pathname === "/");
    const endpoint = name === "Media" ? u.href : u.origin + "/api/v1/statuses";
    out.push({
      name,
      secret,
      endpoint,
      destination: key(name, endpoint, get("SITE_ORIGIN")),
    });
  }
  if (enabled !== "true") return;
  const selected = get("PRESS_LANGUAGES")
    .split(",")
    .map((s) => s.trim());
  check(
    allowed &&
      out.length &&
      selected.every((s) => languages.includes(s)) &&
      new Set(selected).size === selected.length,
  );
  return { selected, out };
}

export async function enqueuePress(t, config, kind, source, binding, now) {
  if (!config) return;
  for (const target of config.out)
    for (const lang of config.selected) {
      const id = key("press-v1", kind, source, binding, target.name, lang);
      await t.add("pressDeliveries", id, {
        kind,
        source,
        binding,
        channel: target.name,
        destination: target.destination,
        lang,
        state: "Queued",
        attempts: 0,
        wake: iso(now),
        created: iso(now),
        updated: iso(now),
        code: 0,
      });
    }
}

export async function distributionStatus(db, config) {
  const jobs = await db.list("pressDeliveries", {}, 50, "created");
  return {
    channels: config?.out.map((t) => t.name) ?? [],
    languages: config?.selected ?? [],
    jobs: jobs.map(
      ({
        $id,
        kind,
        source,
        lang,
        channel,
        state,
        created,
        updated,
        attempts,
        code,
      }) => ({
        id: $id,
        kind,
        source,
        lang,
        channel,
        state,
        created,
        updated,
        attempts,
        code,
      }),
    ),
  };
}

export async function cancelDelivery(t, actor, id, now) {
  if (!actor.permissions.includes("manage"))
    throw new Failure(403, "Administrator access required.");
  const job = await t.get("pressDeliveries", id);
  if (!job || !["Queued", "Retry"].includes(job.state))
    throw new Failure(409, "Refresh delivery status.");
  await t.patch("pressDeliveries", id, {
    state: "Cancelled",
    updated: iso(now),
    wake: never,
  });
  await event(t, actor.account, "Cancelled press delivery", id);
}

async function post(target, job, release, at, send) {
  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": job.$id,
  };
  let body;
  if (target.name === "Mastodon") {
    headers.Authorization = "Bearer " + target.secret;
    body = JSON.stringify({
      status: release.social,
      visibility: "public",
      language: job.lang,
    });
  } else {
    const timestamp = String(Math.floor(at / 1000));
    body = JSON.stringify({ event: "press.published", id: job.$id, release });
    headers["X-Agenda-Timestamp"] = timestamp;
    headers["X-Agenda-Signature"] =
      "sha256=" +
      createHmac("sha256", target.secret)
        .update(timestamp + "." + body)
        .digest("hex");
  }
  const response = await send(target.endpoint, {
    method: "POST",
    body,
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  await response.body?.cancel().catch(() => {});
  return response.status;
}

// Only explicit throttling is safe to retry automatically. An interrupted
// request may already have reached a publisher.
export async function distributionTick(
  db,
  config,
  resolve,
  clock = Date.now,
  send = fetch,
) {
  if (!config) return;
  const at = clock();
  const [job] = await db.due("pressDeliveries", "wake", iso(at), 1);
  if (!job) return;
  const id = job.$id;
  const target = config.out.find(
    (t) => t.name === job.channel && t.destination === job.destination,
  );
  const claimed = await db.transaction(async (t) => {
    const current = await t.get("pressDeliveries", id);
    if (!current || current.wake > iso(at) || (await controls(t)).paused)
      return;
    const state =
      current.state === "Sending"
        ? "Unconfirmed"
        : !target ||
            !config.selected.includes(job.lang) ||
            at - Date.parse(job.created) >= 86400000
          ? "Cancelled"
          : "Sending";
    if (!["Queued", "Retry", "Sending"].includes(current.state)) return;
    await t.add(
      "events",
      key("dispatch", id, current.state, current.attempts),
      { actor: "press", action: "Press " + state, subject: id },
    );
    await t.patch("pressDeliveries", id, {
      state,
      attempts: current.attempts + (state === "Sending" ? 1 : 0),
      updated: iso(at),
      wake: state === "Sending" ? iso(at + 60000) : never,
    });
    return state === "Sending";
  });
  if (!claimed) return;
  let state = "Cancelled",
    code = 0;
  try {
    const release = await resolve(job);
    if (
      release &&
      clock() < at + 45000 &&
      !(await controls(db)).paused &&
      (await db.get("pressDeliveries", id)).state === "Sending"
    ) {
      state = "Unconfirmed";
      code = await post(target, job, release, clock(), send);
      state =
        code >= 200 && code < 300
          ? "Accepted"
          : code === 429 && job.attempts < 2
            ? "Retry"
            : code >= 500
              ? "Unconfirmed"
              : "Rejected";
    }
  } catch {
    if (state !== "Unconfirmed") state = "Source error";
  }
  await db.transaction(async (t) => {
    const current = await t.get("pressDeliveries", id);
    if (current.state !== "Sending" || current.attempts !== job.attempts + 1)
      return;
    await t.patch("pressDeliveries", id, {
      state,
      code,
      updated: iso(clock()),
      wake: state === "Retry" ? iso(clock() + 60000 * current.attempts) : never,
    });
    await event(t, "press", "Press " + state, id);
  });
}
