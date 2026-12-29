import { createHash } from "node:crypto";
import { tables, bucket, publicationBucket } from "./schema.mjs";
import { isIP } from "node:net";
import { channels } from "./distribution.mjs";
import { partnerSecrets } from "./partners.mjs";
export function deploymentId(c) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        c.endpoint,
        c.project,
        c.databaseId,
        c.bucketId,
        tables,
        bucket,
        publicationBucket,
      ]),
    )
    .digest("hex")
    .slice(0, 24);
}
export function validId(value) {
  return (
    typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(value)
  );
}
function ensure(ok, key) {
  if (!ok) throw Error("Invalid or missing " + key);
}
function https(value, key, path) {
  let url;
  try {
    url = new URL(value);
  } catch {}
  ensure(
    url?.protocol === "https:" &&
      url.pathname === path &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash,
    key,
  );
  return url.origin + (path === "/" ? "" : path);
}
export function config(env, provision = false, worker = false) {
  const get = (k) => env[k]?.trim() || "";
  const mode = get("BACKEND_MODE") || "offline";
  const surface = worker || provision ? "" : get("AGENDA_SURFACE");
  ensure(["", "public", "admin"].includes(surface), "AGENDA_SURFACE");
  if (surface === "admin") ensure(mode === "appwrite", "admin backend");
  if (!provision && mode === "offline") return null;
  if (!provision) ensure(mode === "appwrite", "BACKEND_MODE");
  const proxy = get("TRUSTED_PROXY_IP");
  ensure(!proxy || (!worker && !provision && isIP(proxy)), "TRUSTED_PROXY_IP");
  for (const name of [
    "APPWRITE_BACKUP_KEY",
    "APPWRITE_RESTORE_KEY",
    "BACKUP_ENCRYPTION_KEY",
    "DR_APPWRITE_ENDPOINT",
  ])
    ensure(!get(name), "operations key separation");
  if (!provision)
    ensure(
      !get(worker ? "APPWRITE_API_KEY" : "APPWRITE_WORKER_KEY"),
      "web and worker key separation",
    );
  const keyName = provision
    ? "APPWRITE_SCHEMA_KEY"
    : worker
      ? "APPWRITE_WORKER_KEY"
      : "APPWRITE_API_KEY";
  const key = get(keyName);
  ensure(key.length >= 32 && !/\s/.test(key), keyName);
  const awardKey = worker || provision ? "" : get("AWARDS_SIGNING_KEY");
  const stripeKey = get("STRIPE_TEST_SECRET_KEY"),
    signing = get("STRIPE_TEST_WEBHOOK_SECRET");
  if (stripeKey || signing)
    ensure(
      !worker &&
        !provision &&
        /^sk_test_[A-Za-z0-9]{16,}$/.test(stripeKey) &&
        /^whsec_[A-Za-z0-9]{16,}$/.test(signing) &&
        key !== stripeKey,
      "test billing configuration",
    );
  if (awardKey)
    ensure(
      /^[a-f0-9]{64}$/i.test(awardKey) && awardKey !== key,
      "AWARDS_SIGNING_KEY",
    );
  if (!provision) ensure(!get("APPWRITE_SCHEMA_KEY"), "runtime key separation");
  for (const k of [
    "APPWRITE_PROJECT_ID",
    "APPWRITE_DATABASE_ID",
    "APPWRITE_BUCKET_ID",
  ])
    ensure(validId(get(k)), k);
  const press = channels(env, !worker && !provision, [
    key,
    awardKey,
    stripeKey,
    signing,
  ]);
  return {
    ...(surface ? { surface } : {}),
    ...(surface === "public" && get("ADMIN_ORIGIN")
      ? { adminOrigin: https(get("ADMIN_ORIGIN"), "ADMIN_ORIGIN", "/") } : {}),
    ...(press ? { press } : {}),
    ...(proxy ? { proxy } : {}),
    partners: partnerSecrets(env, !worker && !provision, [
      key,
      awardKey,
      stripeKey,
      signing,
      ...(press?.out.map((d) => d.secret) ?? []),
    ]),
    ...(stripeKey ? { billing: { stripeKey, signing } } : {}),
    ...(awardKey ? { awardKey } : {}),
    key,
    project: get("APPWRITE_PROJECT_ID"),
    databaseId: get("APPWRITE_DATABASE_ID"),
    bucketId: get("APPWRITE_BUCKET_ID"),
    endpoint: https(get("APPWRITE_ENDPOINT"), "APPWRITE_ENDPOINT", "/v1"),
    origin:
      provision || worker
        ? null
        : https(get("SITE_ORIGIN"), "SITE_ORIGIN", "/"),
  };
}
