import { usage } from "./premium.mjs";
import { randomBytes, createHash } from "node:crypto";
import { Failure } from "./administration.mjs";
import { key, iso, day } from "./spending.mjs";
import { validId } from "./config.mjs";
import { adapters, switchPartner, receive } from "./partners.mjs";
import { countries, metrics, value, years } from "../src/atlasData.ts";
import { indicators } from "./studies.mjs";
import { registry } from "./registry.mjs";
import { study } from "../src/study.ts";
import { framework } from "../research/framework.mjs";
import snapshot from "../src/atlas.json" with { type: "json" };

function check(ok, status = 403, message = "Developer access denied.") {
  if (!ok) throw new Failure(status, message);
}
const hash = (s) => createHash("sha256").update(s).digest("hex");
const terms = "internal-v1";
const scopes = ["countries", "indicators"];
async function enabled(t, id) {
  const p = await t.get("profiles", id);
  check(p && !p.disabled && !p.removal && !(await t.get("sessionLocks", id)));
  return p;
}
async function paid(t, id, now, c) {
  if (!c.billing) return null;
  const [m] = await t.list("memberships", { lockKey: "account-" + id }, 1);
  return m?.account === id && m.state === "Active" && Date.parse(m.until) > now
    ? m.$id
    : null;
}

const catalogue = Array.from(indicators.values(), (m) => ({
  ...m,
  aspiration: framework.goals[m.goal - 1].aspiration,
}));
const catalogueId = hash(JSON.stringify(catalogue));
async function page(t, scope, query, now) {
  const q = new URLSearchParams(query);
  const allowed = [
    "country",
    "limit",
    "after",
    ...(scope === "indicators" ? ["year", "indicator", "catalog"] : []),
  ];
  for (const k of q.keys())
    check(
      allowed.includes(k) && q.getAll(k).length === 1,
      422,
      "Unknown or duplicate filter.",
    );
  const country = q.get("country"),
    indicator = q.get("indicator"),
    year = q.get("year") ?? String(years.at(-1)),
    limit = q.get("limit") ?? "25";
  const catalog = q.has("catalog");
  const metric = indicators.get(indicator);
  check(
    !catalog ||
      (q.get("catalog") === "1" &&
        !q.has("country") &&
        !q.has("year") &&
        !q.has("indicator")),
    422,
    "Use catalog=1 with pagination only.",
  );
  check(
    (country === null || countries.some((c) => c.code === country)) &&
      (indicator === null || metric) &&
      (metric
        ? /^20[0-9]{2}$/.test(year) &&
          Number(year) <= new Date(now).getUTCFullYear()
        : years.map(String).includes(year)) &&
      /^(?:[1-9]|[1-4]\d|50)$/.test(limit),
    422,
    "Invalid filter or page size.",
  );
  let revision = snapshot.version,
    rows;
  if (catalog) {
    rows = catalogue;
    revision = catalogueId;
  } else if (metric) {
    const data = await registry(t, indicator);
    revision = hash(JSON.stringify([catalogueId, data.revision]));
    const meta = study(
      metric,
      data,
      "AFR",
      countries.map((c) => c.code),
      Number(year),
      Number(year),
    );
    rows = countries
      .filter((c) => !country || country === c.code)
      .map(({ code, name, region }) => {
        const value = data.values[code]?.[year] ?? null;
        return {
          code,
          name,
          region,
          indicator,
          label: metric.name,
          year: Number(year),
          value,
          unit: meta.unit,
          ...(meta.suffix === "%" ? { percent: value } : {}),
          goal: metric.goal,
          aspiration: framework.goals[metric.goal - 1].aspiration,
          context: metric.context,
          publisher: meta.publisher,
          source: meta.url,
          updated: meta.updated,
          origin: data.origin,
          revision: data.revision,
        };
      });
  } else
    rows = countries
      .filter((c) => !country || c.code === country)
      .flatMap(({ code, name, region }) => {
        const place = { code, name, region };
        return scope === "countries"
          ? [place]
          : metrics.map((m, i) => ({
              ...place,
              indicator: m.code,
              label: m.name,
              year: Number(year),
              percent: value(code, i, Number(year)),
              source: m.url,
              publisher: m.publisher,
            }));
      });
  const cursor = (i) => key(revision, scope, country, indicator, year, i);
  const index = q.has("after")
    ? rows.findIndex((_, i) => cursor(i) === q.get("after"))
    : 0;
  check(index >= 0, 422, "Invalid cursor.");
  const end = index + Number(limit);
  return {
    version: 1,
    snapshot: revision,
    terms,
    rows: rows.slice(index, end),
    next: end < rows.length ? cursor(end) : null,
  };
}
export function developer(db, c, users, clock = Date.now) {
  async function view(a, admin = false, after) {
    check(a.verified && (!admin || a.permissions.includes("audit")));
    const period = day(clock());
    const common = {
      period,
      terms,
      years: Array.from(
        { length: new Date(clock()).getUTCFullYear() - 1999 },
        (_, i) => 2000 + i,
      ),
      metrics: catalogue,
      scopes,
    };
    const where = admin ? {} : { account: a.account };
    check(!after || (admin && validId(after)), 422, "Invalid page.");
    const licenses = admin
      ? await db.list("apiLicenses", {}, 26, "$createdAt", after)
      : [await db.get("apiLicenses", a.account)].filter(Boolean);
    const membership = admin ? null : await paid(db, a.account, clock(), c);
    const calls = await db.list("apiCalls", where, 30);
    return {
      ...common,
      manage: admin && a.permissions.includes("manage"),
      next: licenses.length > 25 ? licenses[24].$id : null,
      licenses: licenses
        .slice(0, 25)
        .map(
          ({
            account,
            scope,
            state,
            version,
            quota,
            hint,
            expires,
            issued,
            membership: original,
          }) => ({
            current: original === membership,
            account,
            scope,
            state,
            version,
            quota,
            hint,
            expires,
            issued,
          }),
        ),
      calls: calls.map(({ account, at, scope, records, requestId }) => ({
        account,
        at,
        scope,
        records,
        requestId,
      })),
      used: await db.count("apiCalls", { ...where, period }),
      ...(admin
        ? {
            partners: await adapters(db, c.partners),
            imports: (await db.list("partnerImports", {}, 30)).map(
              ({
                partner,
                metric,
                country,
                year,
                total,
                received,
                eventId,
              }) => ({
                partner,
                metric,
                country,
                year,
                total,
                received,
                eventId,
              }),
            ),
          }
        : { subscribed: !!membership }),
    };
  }
  async function action(a, x) {
    check(a.verified);
    const now = clock(),
      op = x.op;
    return db.transaction(async (t) => {
      const p = await enabled(t, a.account);
      const admin = ["approve", "withdraw", "partner"].includes(op);
      if (admin)
        check(p.role === "Administrator" && a.permissions.includes("manage"));
      if (op === "partner") {
        await switchPartner(t, a, x, c.partners);
        return {};
      }
      const id = admin ? x.account : a.account;
      check(validId(id) && (!admin || id !== a.account));
      const old = await t.get("apiLicenses", id);
      check(
        (old?.version ?? 0) === x.version,
        409,
        "Refresh the licence before continuing.",
      );
      const version = x.version + 1;
      const blank = { digest: "-", hint: "-", expires: "-", issued: "-" };
      let changes, token;
      if (op === "withdraw") {
        check(old && old.state !== "Revoked");
        changes = { ...blank, state: "Revoked" };
      } else if (op === "revoke") {
        check(old?.hint && old.hint !== "-");
        changes = blank;
      } else {
        await enabled(t, id);
        const membership = await paid(t, id, now, c);
        check(membership, 403, "An active subscription is required.");
        if (op === "request") {
          check(
            scopes.includes(x.scope) && x.terms === terms,
            422,
            "Choose a scope and accept the licence.",
          );
          check(
            !old || old.state === "Revoked" || old.membership !== membership,
            409,
            "Licence already requested.",
          );
          changes = {
            ...blank,
            account: id,
            membership,
            scope: x.scope,
            terms,
            state: "Pending",
            quota: 0,
          };
        } else {
          check(old?.membership === membership && old.terms === terms);
          if (op === "approve") {
            check(
              old.state === "Pending" &&
                x.consent === true &&
                Number.isInteger(x.quota) &&
                x.quota >= 1 &&
                x.quota <= 10000,
              422,
              "Confirm approval and a daily limit of 1 to 10,000.",
            );
            changes = { state: "Approved", quota: x.quota };
          } else {
            check(
              op === "issue" && old.state === "Approved" && x.consent === true,
            );
            token = "ag19_" + randomBytes(32).toString("base64url");
            changes = {
              digest: hash(token),
              hint: token.slice(-6),
              issued: iso(now),
              expires: iso(now + 90 * 86400000),
            };
          }
        }
      }
      const row = { ...changes, version };
      await t.add("events", key("apiLicense", id, version), {
        actor: a.account,
        subject: id,
        action:
          "API " +
          op +
          " v" +
          version +
          " " +
          (changes.scope ?? old.scope) +
          " " +
          (changes.quota ?? old?.quota ?? 0) +
          " " +
          terms,
      });
      if (old) await t.patch("apiLicenses", id, row);
      else await t.add("apiLicenses", id, row);
      return token ? { token } : {};
    });
  }
  async function data(authorization, scope, query, requestId) {
    const token = /^Bearer (ag19_[A-Za-z0-9_-]{43})$/.exec(authorization)?.[1];
    check(token, 401, "Bearer key required.");
    check(scopes.includes(scope), 404, "Unknown dataset.");
    const digest = hash(token);
    const [candidate] = await db.list("apiLicenses", { digest }, 1);
    check(candidate, 401, "Invalid key.");
    const id = candidate.account;
    const user = await users.get({ userId: id });
    return db.transaction(async (t) => {
      const now = clock(),
        period = day(now);
      const r = await t.get("apiLicenses", id);
      check(
        r?.digest === digest && Date.parse(r.expires) > now,
        401,
        "Expired or revoked key.",
      );
      check(
        r.state === "Approved" &&
          r.terms === terms &&
          (scope === "countries" || r.scope === "indicators"),
      );
      const profile = await enabled(t, id);
      check(
        user.$id === id &&
          user.status &&
          user.emailVerification &&
          profile.registered === user.registration,
      );
      check(r.membership === (await paid(t, id, now, c)));
      const used = await t.count("apiCalls", { account: id, period });
      check(
        used < r.quota,
        429,
        "Daily quota reached. Resets at midnight UTC.",
      );
      const body = await page(t, scope, query, now);
      if (
        scope === "indicators" &&
        !new URLSearchParams(query).has("catalog")
      ) {
        const membership = await t.get("memberships", r.membership);
        check(membership?.account === id);
        await usage(
          t,
          membership.plan,
          new URLSearchParams(query).get("indicator") ?? "all",
          "API",
          now,
        );
      }
      // One deterministic slot per successful call across replicas and key rotations.
      await t.add("apiCalls", key("call", id, period, used), {
        account: id,
        at: iso(now),
        period,
        scope,
        records: body.rows.length,
        requestId,
        revision: r.version,
      });
      return {
        body,
        remaining: r.quota - used - 1,
        quota: r.quota,
        etag: '"' + hash(JSON.stringify(body)) + '"',
      };
    });
  }
  return {
    view,
    action,
    data,
    receive: (id, h, b) => receive(db, c.partners, id, h, b, clock()),
  };
}
