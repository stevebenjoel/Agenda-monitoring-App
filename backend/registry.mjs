import { gunzipSync } from "node:zlib";
import { randomUUID, createHash } from "node:crypto";
import series from "../data/indicators.json" with { type: "json" };
import provenance from "../data/indicator-provenance.json" with { type: "json" };
import seed from "../data/indicator-seed.json" with { type: "json" };
import { normalize, start, wdiCodes } from "../data/observations.mjs";
import { framework } from "../research/framework.mjs";

const byCode = new Map(series.map((m) => [m.code, m]));
export const indicatorCount = byCode.size;
const iso = (t) => new Date(t).toISOString();
const hour = 3600000;
const hash = (s) => createHash("sha256").update(s).digest("hex");
export const registryPath = /^\/api\/registry(?:\/([A-Z0-9._]{1,32}))?$/;
export async function registry(db, code) {
  if (!code)
    return {
      start,
      themes: framework.themes,
      goals: framework.goals,
      series: series.map((m) => ({ ...m, sample: !!seed[m.code] })),
    };
  if (!byCode.has(code)) return null;
  const job = db && (await db.get("indicatorJobs", code));
  const source = provenance.series[code]?.source;
  const release = source ? provenance.inputs[source].updated : null;
  if (
    job?.updated &&
    job.updated !== "-" &&
    (!release || Date.parse(job.updated) >= Date.parse(release))
  ) {
    const chunks = await db.list("indicatorChunks", { series: code }, 10);
    const body = chunks
      .sort((a, b) => a.part - b.part)
      .map((x) => x.body)
      .join("");
    if (hash(body) !== job.digest) throw Error("Series changed during read");
    return {
      ...JSON.parse(body),
      code,
      revision: job.digest,
      updated: job.updated,
      state: job.state,
      origin: "Worker",
    };
  }
  return {
    code,
    values: {},
    unit: "",
    ...(seed[code]
      ? JSON.parse(gunzipSync(Buffer.from(seed[code], "base64")))
      : {}),
    revision: hash(seed[code] ?? code),
    origin: seed[code] ? "Snapshot" : "No snapshot",
    state: job?.state ?? "Unscheduled",
  };
}

export async function pull(metric, send, now, fallback = false) {
  if (!fallback || metric.provider !== "WDI")
    return readSeries(metric, send, now, false, 45000);
  try {
    return await readSeries(metric, send, now, false, 18000, true);
  } catch (e) {
    if (!e.transport) throw e;
    return readSeries(metric, send, now, true, 27000, true);
  }
}
async function readSeries(metric, send, now, world, timeout, strict = false) {
  const year = new Date(now).getUTCFullYear();
  const un = metric.provider === "UN";
  const url = un
    ? new URL("https://unstats.un.org/SDGAPI/v1/sdg/Series/Data")
    : new URL(
        "https://api.worldbank.org/v2/country/" +
          (world ? "all" : wdiCodes.join(";")) +
          "/indicator/" +
          metric.code,
      );
  url.search = new URLSearchParams(
    un
      ? { seriesCode: metric.code, pageSize: "5000" }
      : world
        ? { format: "json", per_page: "20000" }
        : {
            format: "json",
            source: "2",
            date: start + ":" + year,
            per_page: "2000",
          },
  );
  const signal = AbortSignal.timeout(timeout);
  const rows = [];
  let pages = 1,
    total,
    bytes = 0;
  for (let page = 1; page <= pages; page++) {
    if (!world || page > 1) url.searchParams.set("page", String(page));
    let r;
    try {
      r = await send(url.href, {
        signal,
        redirect: "error",
        headers: { Accept: "application/json" },
      });
      if (!r.ok) throw Error("Source unavailable");
    } catch (e) {
      throw Object.assign(new Error("Provider transport failed"), {
        transport: true,
        cause: e,
      });
    }
    const chunks = [];
    for await (const chunk of r.body) {
      bytes += chunk.length;
      if (bytes > 8000000) throw Error("Response too large");
      chunks.push(chunk);
    }
    const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const meta = un ? payload : payload[0];
    const data = un ? payload.data : payload[1];
    if (strict && (!meta.lastupdated || String(meta.sourceid) !== "2"))
      throw Error("Missing WDI release metadata");
    if (!un && meta.lastupdated) {
      const floor = provenance.inputs.WDI.updated;
      if (
        !Number.isFinite(Date.parse(meta.lastupdated)) ||
        Date.parse(meta.lastupdated) < Date.parse(floor)
      )
        throw Error("Stale publisher release");
    }
    const n = Number(un ? meta.totalPages : meta.pages);
    const count = Number(un ? meta.totalElements : meta.total);
    if (
      !Array.isArray(data) ||
      Number(un ? meta.pageNumber : meta.page) !== page ||
      !Number.isInteger(n) ||
      n < 1 ||
      n > 8 ||
      !Number.isInteger(count) ||
      count < 0 ||
      count > 40000 ||
      (page > 1 && (pages !== n || count !== total))
    )
      throw Error("Invalid pagination");
    pages = n;
    total = count;
    rows.push(...data);
  }
  if (rows.length !== total) throw Error("Incomplete series");
  if (strict) {
    const codes = new Set(rows.map((r) => r.countryiso3code));
    if (!wdiCodes.every((c) => codes.has(c)))
      throw Error("Incomplete WDI coverage");
  }
  return normalize(metric, rows, year);
}

export function registrySettings(env) {
  const providers = new Set(
    (env.ARD_REGISTRY_SOURCES || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  );
  if (!providers.size) return null;
  const hours = Number(env.ARD_REGISTRY_HOURS || 168);
  if (
    [...providers].some((p) => !["UN", "WDI"].includes(p)) ||
    !Number.isInteger(hours) ||
    hours < 12 ||
    hours > 720
  )
    throw Error("Invalid registry settings");
  // Interleave providers and start each goal before processing large subject groups.
  const groups = Object.values(
    Object.groupBy(
      series.filter((m) => providers.has(m.provider)),
      (m) => m.goal,
    ),
  );
  const queue = [];
  while (groups.some((g) => g.length))
    for (const g of groups) if (g.length) queue.push(g.shift());
  return { queue, hours, next: 0 };
}

export async function registryTick(db, config, send, clock) {
  const now = clock();
  if (now < config.next) return;
  config.next = now + 15000;
  // Rebuild the due queue from persisted checkpoints after restart or idle time.
  if (!config.due?.length) {
    const jobs = new Map(
      (await db.list("indicatorJobs")).map((x) => [x.$id, x.wake]),
    );
    config.due = config.queue.filter(
      (m) => !jobs.has(m.code) || jobs.get(m.code) <= iso(now),
    );
    if (!config.due.length) {
      config.next = now + 300000;
      return;
    }
  }
  const metric = config.due.shift(),
    id = metric.code,
    lease = randomUUID();
  const claimed = await db.transaction(async (t) => {
    const job = await t.get("indicatorJobs", id);
    if (job && job.wake > iso(now)) return false;
    const claim = { wake: iso(now + 120000), state: "Refreshing", lease };
    if (job) await t.patch("indicatorJobs", id, claim);
    else
      await t.add("indicatorJobs", id, {
        ...claim,
        updated: "-",
        digest: "-",
        attempts: 0,
      });
    return true;
  });
  if (!claimed) return;
  let body, state;
  try {
    const result = await pull(metric, send, now, config.worldFallback);
    state = Object.keys(result.values).length ? "Current" : "No observations";
    if (state === "Current") {
      body = JSON.stringify(result);
      if (body.length > 100000) throw Error("Oversize series");
    }
  } catch {
    state = "Retry";
    body = undefined;
  }
  await db.transaction(async (t) => {
    const job = await t.get("indicatorJobs", id);
    if (job.lease !== lease) return;
    const attempts = state === "Retry" ? Math.min(8, job.attempts + 1) : 0;
    const delay = attempts
      ? Math.min(config.hours, 2 ** (attempts - 1))
      : config.hours;
    const patch = {
      state,
      attempts,
      wake: iso(clock() + delay * hour),
      lease: "-",
    };
    if (body) {
      patch.updated = iso(clock());
      patch.digest = hash(body);
      if (job.digest !== patch.digest) {
        const old = await t.list("indicatorChunks", { series: id }, 10);
        const parts = body.match(/.{1,10000}/g);
        for (const [part, chunk] of parts.entries()) {
          const data = { series: id, part, body: chunk };
          await t[old.some((x) => x.part === part) ? "patch" : "add"](
            "indicatorChunks",
            id + "-" + part,
            data,
          );
        }
        for (const row of old)
          if (row.part >= parts.length)
            await t.remove("indicatorChunks", row.$id);
      }
    }
    await t.patch("indicatorJobs", id, patch);
  });
}
