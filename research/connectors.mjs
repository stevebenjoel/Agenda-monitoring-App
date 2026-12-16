import { createHash } from "node:crypto";
import { members } from "../data/members.mjs";
export const countries = members.map(({ code, name, region }) => [
  code,
  name,
  region,
]);
export const series = [
  {
    topic: "Rural broadband rollout",
    provider: "World Bank",
    code: "IT.NET.USER.ZS",
    title: "Internet use",
    unit: "% of population",
    url: "https://data.worldbank.org/indicator/IT.NET.USER.ZS",
  },
  {
    topic: "School connectivity",
    provider: "World Bank",
    code: "IT.NET.USER.ZS",
    title: "Internet use",
    unit: "% of population",
    url: "https://data.worldbank.org/indicator/IT.NET.USER.ZS",
  },
  {
    topic: "Solar energy access",
    provider: "World Bank",
    code: "EG.ELC.ACCS.ZS",
    title: "Electricity access",
    unit: "% of population",
    url: "https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS",
  },
  {
    topic: "Primary healthcare access",
    provider: "WHO",
    code: "UHC_INDEX_REPORTED",
    title: "Health service coverage",
    unit: "index (0–100)",
    url: "https://www.who.int/data/gho/data/indicators/indicator-details/GHO/uhc-index-of-service-coverage",
  },
];
export function target({ country, region, topic, year }) {
  const metric = series.find((s) => s.topic === topic);
  if (!country || !metric) return null;
  if (
    !countries.some(([iso, , r]) => iso === country && region === r) ||
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 2100
  )
    throw Error("Invalid scope");
  // Expanding the offline registry must not expand the external retrieval pilot.
  if (!["NGA", "GHA", "KEN", "EGY", "CMR", "ZAF"].includes(country))
    return null;
  const url =
    metric.provider === "WHO"
      ? "https://ghoapi.azureedge.net/api/" +
        metric.code +
        "?$filter=" +
        encodeURIComponent(
          "SpatialDim eq '" + country + "' and TimeDim eq " + year,
        )
      : "https://api.worldbank.org/v2/country/" +
        country +
        "/indicator/" +
        metric.code +
        "?date=" +
        year +
        "&format=json";
  return { ...metric, country, year, request: url };
}
export async function readContext(m, send = fetch) {
  const t = target(m);
  if (!t) throw Error("No approved series");
  const response = await send(t.request, {
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(24000),
    headers: {
      Accept: "application/json",
      "User-Agent": "AgendaMonitor/1.0 (public indicator validation)",
    },
  });
  if (
    !response.ok ||
    !/^application\/json\b/i.test(response.headers.get("content-type") ?? "")
  )
    throw Error("Invalid response");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 65536) throw Error("Too large");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks),
    data = JSON.parse(bytes.toString());
  const who = t.provider === "WHO";
  if (
    who
      ? data["@odata.nextLink"] !== undefined
      : !Array.isArray(data) ||
        data.length !== 2 ||
        String(data[0].sourceid) !== "2" ||
        Number(data[0].pages) > 1
  )
    throw Error("Wrong dataset");
  const rows = who ? data.value : data[1];
  if (!Array.isArray(rows) || rows.length > 1)
    throw Error("Ambiguous observation");
  const r = rows[0];
  let value = null;
  if (rows.length) {
    if (
      !r ||
      (who
        ? r.IndicatorCode !== t.code ||
          r.SpatialDim !== t.country ||
          r.SpatialDimType !== "COUNTRY" ||
          r.TimeDim !== t.year ||
          r.Dim1 ||
          r.Dim2 ||
          r.Dim3
        : r.indicator?.id !== t.code ||
          r.countryiso3code !== t.country ||
          r.date !== String(t.year) ||
          r.obs_status ||
          r.unit)
    )
      throw Error("Scope mismatch");
    value = who ? r.NumericValue : r.value;
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 100))
      throw Error("Out of range");
  }
  return {
    ...t,
    value,
    state: value === null ? "Missing" : "Validated",
    fetched: Date.now(),
    hash: createHash("sha256").update(bytes).digest("hex"),
    locator: who ? "value[0].NumericValue" : "[1][0].value",
  };
}
