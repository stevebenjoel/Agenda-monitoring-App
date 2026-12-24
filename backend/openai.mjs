// Keep OpenAI credentials separate from configurable compatible endpoints.
export const endpoint = "https://api.openai.com/v1/chat/completions";
export const luna = "gpt-6-luna";
const prices = new Map([
  [luna, [0.1, 0.5]],
  ["gpt-6.2-sol", [2, 10]],
  ["gpt-6.3-astra", [8, 40]],
]);
export function directSettings(env, base) {
  const report = env.ARD_OPENAI_REPORT_MODEL || luna;
  if (
    !prices.has(report) ||
    base.model !== luna ||
    base.input !== 0.1 ||
    base.output !== 0.5 ||
    base.daily > 1000000 ||
    base.monthly > 15000000 ||
    env.ARD_OPENAI_KEY.trim() !== env.ARD_OPENAI_KEY ||
    env.ARD_OPENAI_KEY.startsWith("sk-or-")
  )
    throw Error("Check OpenAI models, rates, key and spending caps");
  const policy = { ...base, direct: true, report };
  const [input, output] = prices.get(report);
  const outputLimit = report === luna ? 256 : 2048;
  const ceiling = Math.ceil(input * 4096 + output * outputLimit);
  if (ceiling > Math.min(base.perRun, base.daily, base.monthly, base.perUser))
    throw Error("OpenAI report exceeds spending limit");
  return {
    policy,
    reportPolicy: {
      ...policy,
      model: report,
      input,
      output,
      outputLimit,
      ceiling,
    },
  };
}
export const accessState = (policy) => "OpenAI access · " + policy.report;
export async function probe(settings, send) {
  for (const model of new Set([luna, settings.policy.report])) {
    const response = await send("https://api.openai.com/v1/models/" + model, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + settings.secret },
    });
    if (!response.ok)
      throw Object.assign(Error("Model access unavailable"), {
        status: response.status,
      });
    if ((await response.json()).id !== model) throw Error("Model mismatch");
  }
}
export function openAIRequest(settings, messages, limit) {
  const { policy, schema, url } = settings;
  if (url !== endpoint || !prices.has(policy.model))
    throw Error("Unexpected OpenAI route");
  return {
    model: policy.model,
    messages,
    store: false,
    stream: false,
    service_tier: "default",
    reasoning_effort: policy.model === luna ? "none" : "low",
    max_completion_tokens: limit,
    response_format: schema
      ? {
          type: "json_schema",
          json_schema: { name: "news_research", strict: true, schema },
        }
      : { type: "json_object" },
  };
}
