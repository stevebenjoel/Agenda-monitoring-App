import { indicators } from "./studies.mjs";
import { registry } from "./registry.mjs";
import { directory } from "./participation.mjs";
import { publicDesk } from "./dispatches.mjs";
import { library } from "./publications.mjs";
import { countries } from "../src/atlasData.ts";
import { iso, key } from "./spending.mjs";
import { notify } from "./notifications.mjs";
import { Failure } from "./administration.mjs";
const never = "9999-12-31T00:00:00.000Z";
const hour = 3600000;
const destinations = {
  Indicator: "indicators",
  Projects: "projects",
  Institutions: "institutions",
  Library: "library",
  Intelligence: "intelligence",
};
export async function requestData(t, actor, x, now) {
  const { kind, country } = x,
    code = kind === "Indicator" ? x.code : "-",
    year = kind === "Indicator" ? x.year : 0;
  if (
    !actor.verified ||
    !Object.hasOwn(destinations, kind) ||
    !countries.some((c) => c.code === country) ||
    (kind === "Indicator" &&
      (!indicators.has(code) ||
        !Number.isInteger(year) ||
        year < 2000 ||
        year > new Date(now).getUTCFullYear()))
  )
    throw new Failure(422, "Choose a known series, member and reporting year.");
  const account = actor.account,
    id = key(
      "retrieve",
      account,
      kind,
      country,
      code,
      year,
      iso(now).slice(0, 10),
    );
  if (await t.get("dataRequests", id)) return;
  const recent = await t.list("dataRequests", { account }, 11);
  if (
    recent.filter((r) => r.created.slice(0, 10) === iso(now).slice(0, 10))
      .length >= 10
  )
    throw new Failure(429, "Daily request limit reached.");
  const prior = kind === "Indicator" ? await registry(t, code) : null;
  await t.add("dataRequests", id, {
    kind,
    code,
    country,
    year,
    account,
    created: iso(now),
    wake: iso(now),
    state: "Queued",
    detail: "Waiting for a source check",
    baseline: prior?.revision || "-",
  });
}
export async function listRequests(db, actor) {
  if (!actor.verified) throw new Failure(403, "Verify your email first.");
  return (await db.list("dataRequests", { account: actor.account }, 30)).map(
    ({ kind, code, country, year, state, detail, created }) => ({
      kind,
      code,
      country,
      year,
      state,
      detail,
      created,
    }),
  );
}
async function published(db, r) {
  if (r.kind === "Intelligence") {
    const d = await publicDesk(db);
    return [...d.items, ...d.news].some((x) => x.country === r.country);
  }
  if (r.kind === "Library") {
    let after;
    do {
      const page = await library(db, null, null, null, null, after);
      if (page.items.some((x) => x.place === r.country)) return true;
      after = page.next;
    } while (after);
    return false;
  }
  return (await directory(db)).some(
    (x) =>
      x.country === r.country && (r.kind === "Institutions" || !x.bulletinOnly),
  );
}
export async function requestTick(db, config, news, now) {
  const [r] = await db.due("dataRequests", "wake", iso(now), 1);
  if (!r) return;
  const id = r.$id;
  const finish = async (state, detail) =>
    db.transaction(async (t) => {
      const job = await t.get("dataRequests", id);
      if (!job || job.wake !== r.wake || job.state !== r.state) return;
      const waiting = state === "Checking";
      await t.patch("dataRequests", id, {
        state,
        detail,
        wake: waiting ? iso(now + 300000) : never,
      });
      if (!waiting)
        await notify(
          t,
          r.account,
          id,
          "Retrieval",
          "Data request · " + state,
          r.country + " · " + r.kind + " · " + detail,
          "/" +
            destinations[r.kind] +
            (r.kind === "Indicator"
              ? "?country=" + r.country + "&series=" + r.code
              : ""),
          now,
          { mailAlerts: false },
        );
    });
  const expired = now - Date.parse(r.created) >= 24 * hour;
  if (r.kind !== "Indicator") {
    if (await published(db, r))
      return finish(
        "Available",
        "Reviewed public records found. Reopen the directory for the current edition.",
      );
    if (expired)
      return finish(
        "Unavailable",
        "No cleared public record after 24 hours. Private evidence requires review.",
      );
    if (news && r.state === "Queued") {
      const feeds = await db.list(
        "newsSources",
        { country: r.country, state: "Active" },
        20,
      );
      const f = feeds.find(
        (s) => s.kind === "Feed" && news.hosts.has(new URL(s.url).hostname),
      );
      if (f)
        await db.transaction(async (t) => {
          const live = await t.get("newsSources", f.$id);
          if (
            live?.state === "Active" &&
            live.lease === "-" &&
            !live.failures &&
            live.wake > iso(now) &&
            !(Date.parse(live.checked) > now - hour)
          )
            await t.patch("newsSources", f.$id, { wake: iso(now) });
        });
    }
    return finish(
      "Checking",
      "Watching permitted releases. Source collection cannot authorize publication.",
    );
  }
  const data = await registry(db, r.code);
  if (data.values[r.country]?.[r.year] != null)
    return finish(
      "Available",
      r.code +
        " · " +
        r.year +
        " · " +
        data.origin +
        " · " +
        (data.release || data.updated || "saved edition") +
        (r.baseline === data.revision
          ? " · saved result"
          : " · edition changed"),
    );
  const metric = config?.queue.find((m) => m.code === r.code);
  if (!metric)
    return finish(
      "Unavailable",
      "Statistical provider disabled. Saved observations remain available.",
    );
  const job = await db.get("indicatorJobs", r.code);
  if (
    expired ||
    (job && Date.parse(job.updated) >= Date.parse(r.created)) ||
    (r.state === "Checking" &&
      job?.state === "No observations" &&
      job.wake > iso(now))
  )
    return finish(
      "Unavailable",
      r.code +
        " · " +
        r.year +
        " · " +
        (expired ? "Check timed out" : "Provider has no matching observation") +
        ". Missing is not zero.",
    );
  if (
    r.state === "Queued" &&
    (!job ||
      (job.state !== "Retry" &&
        job.state !== "Refreshing" &&
        !(Date.parse(job.updated) > now - hour)))
  ) {
    if (job)
      await db.transaction(async (t) => {
        const live = await t.get("indicatorJobs", r.code);
        if (
          live?.wake === job.wake &&
          live.lease === "-" &&
          live.wake > iso(now)
        )
          await t.patch("indicatorJobs", r.code, { wake: iso(now) });
      });
    config.next = 0;
    config.due = [
      metric,
      ...(config.due || []).filter((m) => m.code !== r.code),
    ];
  }
  return finish(
    "Checking",
    "Using the official refresh schedule and retry limits. Last good observations remain available.",
  );
}
