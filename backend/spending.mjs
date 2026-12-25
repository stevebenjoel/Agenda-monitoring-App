import {
  effective,
  enabled,
  policy,
  released,
  attribute,
  record,
} from "./economy.mjs";
import {
  endpoint,
  luna,
  directSettings,
  openAIRequest,
  accessState,
} from "./openai.mjs";
import { createHash } from "node:crypto";
export const key = (...v) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 36);
export const iso = (n) => new Date(n).toISOString();
export const day = (n) => iso(n).slice(0, 10);
export function limits(env) {
  if (!env.ARD_AI_ENABLED || env.ARD_AI_ENABLED === "false") return null;
  const direct = env.ARD_AI_PROVIDER === "openai";
  if (env.ARD_AI_PROVIDER && !direct && env.ARD_AI_PROVIDER !== "openrouter")
    throw Error("Invalid AI provider");
  if (direct) {
    if (env.ARD_AI_ENDPOINT && env.ARD_AI_ENDPOINT !== endpoint)
      throw Error("Unexpected OpenAI endpoint");
    env = {
      ...env,
      ARD_AI_ENDPOINT: endpoint,
      ARD_AI_KEY: env.ARD_OPENAI_KEY,
      ARD_AI_MODEL: env.ARD_AI_MODEL || luna,
      ARD_INPUT_USD_PER_MILLION: env.ARD_INPUT_USD_PER_MILLION || "0.1",
      ARD_OUTPUT_USD_PER_MILLION: env.ARD_OUTPUT_USD_PER_MILLION || "0.5",
    };
  }
  const number = (name) => {
    const n = Number(env[name]);
    if (!Number.isSafeInteger(n) || n < 1 || n > 1e9)
      throw Error("Invalid " + name);
    return n;
  };
  const rate = (name) => {
    const raw = env[name];
    if (!/^(0|[1-9]\d{0,4})(\.\d{1,6})?$/.test(raw) || Number(raw) <= 0)
      throw Error("Invalid " + name);
    return Number(raw);
  };
  if (!URL.canParse(env.ARD_AI_ENDPOINT)) throw Error("Invalid AI endpoint");
  const url = new URL(env.ARD_AI_ENDPOINT);
  if (
    (!direct &&
      (url.hostname === "api.openai.com" ||
        env.ARD_AI_KEY?.startsWith("sk-proj-"))) ||
    (env.ARD_AI_PROVIDER === "openrouter" &&
      url.href !== "https://openrouter.ai/api/v1/chat/completions") ||
    env.ARD_AI_ENABLED !== "true" ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !env.ARD_AI_KEY ||
    !/^[-a-z0-9_./:]{1,80}$/i.test(env.ARD_AI_MODEL || "")
  )
    throw Error("Check worker AI settings");
  const timeoutMs = Number(env.ARD_AI_TIMEOUT_MS || 45000);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 5000 || timeoutMs > 60000)
    throw Error("Invalid ARD_AI_TIMEOUT_MS");
  const policy = {
    creditCheck: url.origin === "https://openrouter.ai",
    model: env.ARD_AI_MODEL,
    daily: number("ARD_DAILY_MICRO_USD"),
    monthly: number("ARD_MONTHLY_MICRO_USD"),
    perUser: number("ARD_USER_DAILY_MICRO_USD"),
    perRun: number("ARD_MISSION_MICRO_USD"),
    calls: number("ARD_DAILY_CALLS"),
    input: rate("ARD_INPUT_USD_PER_MILLION"),
    output: rate("ARD_OUTPUT_USD_PER_MILLION"),
  };
  // Prices in USD per million tokens equal microdollars per token.
  policy.ceiling = Math.ceil(4096 * policy.input + 256 * policy.output);
  if (policy.ceiling > policy.perRun)
    throw Error("Mission limit below maximum request cost");
  const settings = { policy, timeoutMs, url: url.href, secret: env.ARD_AI_KEY };
  if (!direct) return settings;
  const receiptKey = env.ARD_OPENROUTER_RECEIPT_KEY;
  if (
    receiptKey &&
    (receiptKey === settings.secret || !receiptKey.startsWith("sk-or-"))
  )
    throw Error("Invalid receipt key");
  return { ...settings, ...directSettings(env, policy), receiptKey };
}
export async function controls(db) {
  return (
    (await db.get("controls", "director")) ?? {
      paused: false,
      paid: false,
      version: 0,
    }
  );
}
// A unique event per previous revision rejects concurrent stale writers.
export async function switchboard(db, previous, patch, actor, action) {
  const data = {
    paused: previous.paused,
    paid: previous.paid,
    ...patch,
    version: previous.version + 1,
  };
  await db.add("events", key("control", previous.version), {
    actor,
    action,
    subject: "director",
  });
  if (previous.$id) await db.patch("controls", "director", data);
  else await db.add("controls", "director", data);
}
export async function windows(db, stamp, account) {
  const d = day(stamp);
  return Promise.all(
    [
      [d, "daily"],
      [d.slice(0, 7), "monthly"],
      [d, "perUser-" + account],
      [d, "calls"],
    ].map(async ([period, service]) => {
      const id = key(period, service);
      const row = await db.get("usage", id);
      return {
        id,
        period,
        service,
        exists: !!row,
        reserved: row?.reserved ?? 0,
        spent: row?.spent ?? 0,
      };
    }),
  );
}
async function write(db, row, delta, paid) {
  const { id, period, service } = row;
  const data = {
    period,
    service,
    reserved: row.reserved + delta,
    spent: row.spent + paid,
  };
  if (data.reserved < 0) throw Error("Reservation mismatch");
  if (row.exists) await db.patch("usage", id, data);
  else await db.add("usage", id, data);
}
export async function reserve(
  db,
  job,
  at,
  p,
  wait,
  ctx = { module: "reports" },
) {
  const prior = await db.get("charges", job.$id);
  if (
    prior &&
    !(
      prior.state === "RetryReady" &&
      prior.actor === "news-desk" &&
      job.actor === "news-desk" &&
      prior.cost === 0
    )
  )
    return "Already dispatched · never retry";
  const cfg = await controls(db);
  if (!p || cfg.paused || !cfg.paid) return "AI disabled";
  const rules = await policy(db);
  if (
    !(await enabled(db, ctx.module, ctx.translation, rules)) ||
    (ctx.module === "news" && !released(rules, at))
  ) {
    if (wait) {
      wait.until = at + 60000;
      wait.limit = "Module";
    }
    return "Module disabled";
  }
  p = effective(p, rules);
  const rows = await windows(db, at, job.actor);
  const caps = [p.daily, p.monthly, p.perUser, p.calls];
  const exhausted = rows.map(
    (v, i) => v.reserved + v.spent + (i === 3 ? 1 : p.ceiling) > caps[i],
  );
  if (exhausted.some(Boolean) || p.ceiling > p.perRun) {
    if (wait) {
      const d = new Date(at);
      const monthly = exhausted[1];
      wait.limit = monthly
        ? "Monthly spend"
        : exhausted[3]
          ? "Daily calls"
          : exhausted[0]
            ? "Daily spend"
            : exhausted[2]
              ? "News desk spend"
              : "Mission";
      wait.until = Date.UTC(
        d.getUTCFullYear(),
        d.getUTCMonth() + (monthly ? 1 : 0),
        monthly ? 1 : d.getUTCDate() + 1,
      );
      if (rows.some((row, i) => exhausted[i] && row.reserved))
        wait.until = Math.min(wait.until, at + 60000);
    }
    return "Budget exhausted";
  }
  const health = await db.get("aiHealth", "provider");
  if (
    health?.until > iso(at) ||
    (p.direct &&
      (health?.state !== accessState(p) ||
        !(
          at >= Date.parse(health.checked) &&
          at - Date.parse(health.checked) < 120000
        ))) ||
    (p.creditCheck &&
      (!health ||
        health.state !== "Ready" ||
        !(
          at - Date.parse(health.checked) >= 0 &&
          at - Date.parse(health.checked) < 120000
        ) ||
        !(Number(health.headroom) >= p.ceiling) ||
        !(Number(health.account) * 1e6 >= p.ceiling) ||
        (health.remaining !== "Uncapped" &&
          !(Number(health.remaining) * 1e6 >= p.ceiling))))
  ) {
    if (wait) {
      wait.until = Math.max(at + 15000, Date.parse(health?.until) || 0);
      wait.limit = "Provider availability";
    }
    return "Provider unavailable";
  }
  await attribute(db, job, p, ctx, rules);
  if (p.creditCheck)
    await db.patch("aiHealth", "provider", {
      headroom: String(Number(health.headroom) - p.ceiling),
    });
  await switchboard(db, cfg, {}, "worker", "Reserved AI budget");
  for (const [i, r] of rows.entries())
    await write(db, r, i === 3 ? 0 : p.ceiling, i === 3 ? 1 : 0);
  await db[prior ? "patch" : "add"]("charges", job.$id, {
    actor: job.actor,
    day: day(at),
    provider: p.model,
    state: "Reserved",
    ceiling: p.ceiling,
    cost: 0,
    inputTokens: 0,
    outputTokens: 0,
  });
  return "Reserved";
}
export async function settle(
  db,
  id,
  meter,
  actor = "worker",
  retry = false,
  valid = false,
) {
  const charge = await db.get("charges", id);
  if (!charge || charge.state !== "Reserved")
    throw Error("No open reservation");
  const cfg = await controls(db);
  const cost = meter.cost;
  if (!Number.isInteger(cost) || cost < 0 || cost > 1e9)
    throw Error("Invalid cost");
  await record(db, id, meter, valid, actor !== "worker");
  const over = cost > charge.ceiling || meter.over;
  await switchboard(
    db,
    cfg,
    over ? { paid: false } : {},
    actor,
    over ? "AI stopped · metering overrun" : "AI usage reconciled",
  );
  const rows = await windows(db, Date.parse(charge.day), charge.actor);
  for (const r of rows.slice(0, 3)) await write(db, r, -charge.ceiling, cost);
  await db.patch("charges", id, {
    cost,
    state:
      retry && cost === 0 && !over
        ? "RetryReady"
        : over
          ? "Overrun"
          : actor === "worker"
            ? "Metered"
            : "Reconciled",
    inputTokens: meter.input,
    outputTokens: meter.output,
  });
}
export async function infer(cp, settings, send = fetch) {
  const refs = cp.refs
    .filter((r) => r.value !== null)
    .map(({ id, code, value, period, unit }) => ({
      id,
      code,
      value,
      period,
      unit,
    }));
  const messages = [
    {
      role: "system",
      content:
        "Draft an internal research report. Return JSON only: refs (all supplied observation IDs), priority (zero-based index of the most useful question), followup (one neutral English research question without figures), report:{title,overview}. Write a short descriptive English title and one or two interpretive sentences starting with Check, Compare, Review, Examine, Verify or Investigate. Discuss data limitations and needed verification. No numbers, proper names, new claims, causality or scores. The system inserts the cited findings.",
    },
    {
      role: "user",
      content: JSON.stringify({
        refs,
        questions: cp.questions,
        verdict: cp.summary.verdict,
        indicator: cp.name,
        coverage: cp.refs
          .filter((r) => r.id === "snapshot")
          .map(({ reported, eligible, change }) => ({
            reported,
            eligible,
            change,
          })),
        projects: cp.institutions?.count,
        disputed: cp.institutions?.conflicts,
      }),
    },
  ];
  const { meter, content } = await completion(messages, settings, send);
  try {
    const r = JSON.parse(content);
    return validateDraft(cp, refs, meter, r);
  } catch {
    return { meter };
  }
}
export function providerFailure(e) {
  const status =
    Number.isInteger(e?.httpStatus) &&
    e.httpStatus >= 100 &&
    e.httpStatus <= 599
      ? e.httpStatus
      : 0;
  const code = e?.cause?.code;
  const safe =
    e?.beforeResponse === true &&
    !status &&
    [
      "EAI_AGAIN",
      "ENOTFOUND",
      "ECONNREFUSED",
      "UND_ERR_CONNECT_TIMEOUT",
    ].includes(code);
  const category =
    e?.quota === true
      ? "Insufficient quota"
      : {
          400: "Invalid request",
          401: "Authentication failed",
          402: "Insufficient credit",
          403: "Access denied",
          404: "Model or route unavailable",
          408: "Provider timeout",
          429: "Rate limited",
          503: "Provider unavailable",
        }[status] ||
        (status
          ? "Provider HTTP error"
          : safe
            ? "Connection not established"
            : e?.name === "TimeoutError" || e?.name === "AbortError"
              ? "Request timeout"
              : e instanceof SyntaxError
                ? "Invalid provider JSON"
                : [
                      "Response limit",
                      "Unconfirmed usage",
                      "Context limit",
                    ].includes(e?.message)
                  ? e.message
                  : "Transport or provider error");
  return { category, status, safe };
}
export async function completion(messages, settings, send = fetch) {
  const start = Date.now();
  let result;
  try {
    result = await dispatch(messages, settings, send);
  } catch (e) {
    const info = providerFailure(e);
    await settings.observe?.({
      ...info,
      job: settings.jobId || "-",
      elapsed: Math.max(0, Date.now() - start),
      retryMs: e?.retryMs,
    });
    throw e;
  }
  try {
    await settings.observe?.(null);
  } catch {
    /* A diagnostics failure cannot invalidate a received meter. */
  }
  return result;
}
async function dispatch(messages, settings, send) {
  const { policy: p, url, secret } = settings;
  const inputLimit = p.inputLimit ?? 4096;
  const outputLimit = p.outputLimit ?? 256;
  if (Buffer.byteLength(JSON.stringify(messages)) > (p.contextBytes ?? 3000))
    throw Error("Context limit");
  let res;
  try {
    res = await send(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + secret,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(settings.timeoutMs || 45000),
      body: JSON.stringify(
        p.direct
          ? openAIRequest(settings, messages, outputLimit)
          : {
              model: p.model,
              ...(settings.json &&
              url &&
              new URL(url).hostname === "openrouter.ai"
                ? {
                    response_format: settings.schema
                      ? {
                          type: "json_schema",
                          json_schema: {
                            name: "news_research",
                            strict: true,
                            schema: settings.schema,
                          },
                        }
                      : { type: "json_object" },
                    ...(settings.schema
                      ? { provider: { require_parameters: true } }
                      : {}),
                    reasoning: { enabled: false },
                  }
                : {}),
              messages,
              temperature: 0,
              max_tokens: outputLimit,
              stream: false,
            },
      ),
    });
  } catch (e) {
    throw Object.assign(Error("Transport failed"), {
      cause: e?.cause,
      name: e?.name,
      beforeResponse: true,
    });
  }
  if (!res.ok) {
    let generation,
      quota = false;
    try {
      const parts = [];
      let length = 0;
      for await (const b of res.body) {
        if ((length += b.length) > 32768) break;
        parts.push(b);
      }
      if (length <= 32768) {
        const error = JSON.parse(Buffer.concat(parts).toString());
        quota =
          p.direct &&
          res.status === 429 &&
          [error?.error?.code, error?.error?.type].includes(
            "insufficient_quota",
          );
        if (!p.direct) generation = error?.id;
      }
    } catch {
      /* Ignore non-JSON error pages and retain the HTTP status. */
    }
    const raw = res.headers?.get("retry-after");
    const ms =
      raw &&
      (/^\d+$/.test(raw) ? Number(raw) * 1000 : Date.parse(raw) - Date.now());
    throw Object.assign(Error("Unconfirmed dispatch"), {
      httpStatus: res.status,
      quota,
      generation,
      retryMs: Number.isFinite(ms) ? Math.min(86400000, Math.max(ms, 0)) : 0,
    });
  }
  let size = 0;
  const parts = [];
  for await (const b of res.body) {
    if ((size += b.length) > 32768) throw Error("Response limit");
    parts.push(b);
  }
  const data = JSON.parse(Buffer.concat(parts).toString());
  if (data?.error && !data.usage)
    throw Object.assign(Error("Unconfirmed dispatch"), {
      httpStatus: data.error.code,
      generation: p.direct ? undefined : data.id,
    });
  const input = data.usage?.prompt_tokens,
    output = data.usage?.completion_tokens;
  if (
    !Number.isInteger(input) ||
    !Number.isInteger(output) ||
    input <= 0 ||
    output < 0
  )
    throw Object.assign(Error("Unconfirmed usage"), {
      generation: p.direct ? undefined : data.id,
    });
  const meter = {
    truncated: data.choices?.[0]?.finish_reason === "length",
    reported: !!(
      Number.isFinite(data.usage.cost) &&
      data.usage.cost >= 0 &&
      data.usage.cost <= 1000 &&
      url &&
      new URL(url).origin === "https://openrouter.ai"
    ),
    input,
    output,
    cost: Math.ceil(
      Number.isFinite(data.usage.cost) &&
        data.usage.cost >= 0 &&
        data.usage.cost <= 1000 &&
        url &&
        new URL(url).origin === "https://openrouter.ai"
        ? data.usage.cost * 1e6
        : p.input * input + p.output * output,
    ),
    over: input > inputLimit || output > outputLimit,
  };
  return {
    meter,
    content:
      p.direct &&
      (data.choices?.[0]?.finish_reason !== "stop" ||
        data.choices?.[0]?.message?.refusal)
        ? undefined
        : data.choices?.[0]?.message?.content,
    truncated: data.choices?.[0]?.finish_reason === "length",
  };
}
function validateDraft(cp, refs, meter, r) {
  try {
    if (
      r.report !== undefined &&
      (typeof r.report?.title !== "string" ||
        !/^([A-Za-z][a-zA-Z ,'’-]{6,79})$/.test(r.report.title) ||
        typeof r.report.overview !== "string" ||
        !/^(?:(?:Check|Compare|Review|Examine|Verify|Investigate) [A-Za-z ,'’-]{15,210}\. ?){1,2}$/.test(
          r.report.overview,
        ))
    )
      throw Error("Invalid draft");
    if (
      meter.over ||
      !Number.isInteger(r.priority) ||
      !cp.questions[r.priority] ||
      !Array.isArray(r.refs) ||
      r.refs.length !== refs.length ||
      !refs.every((o) => r.refs.includes(o.id)) ||
      typeof r.followup !== "string" ||
      !/^(Which|What|How|Where|Can|When) [a-zA-Z ,'-]{8,180}\?$/.test(
        r.followup,
      )
    )
      throw Error();
    return {
      meter,
      suggestion: {
        ...(r.report
          ? { report: { title: r.report.title, overview: r.report.overview } }
          : {}),
        question: cp.questions[r.priority],
        followup: r.followup,
        refs: r.refs,
      },
    };
  } catch {
    return { meter };
  }
}
