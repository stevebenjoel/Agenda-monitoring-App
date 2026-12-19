import { members } from "./members.mjs";
export const m49 = {
  DZA: 12,
  AGO: 24,
  BEN: 204,
  BWA: 72,
  BFA: 854,
  BDI: 108,
  CPV: 132,
  CMR: 120,
  CAF: 140,
  TCD: 148,
  COM: 174,
  COG: 178,
  COD: 180,
  CIV: 384,
  DJI: 262,
  EGY: 818,
  GNQ: 226,
  ERI: 232,
  SWZ: 748,
  ETH: 231,
  GAB: 266,
  GMB: 270,
  GHA: 288,
  GIN: 324,
  GNB: 624,
  KEN: 404,
  LSO: 426,
  LBR: 430,
  LBY: 434,
  MDG: 450,
  MWI: 454,
  MLI: 466,
  MRT: 478,
  MUS: 480,
  MAR: 504,
  MOZ: 508,
  NAM: 516,
  NER: 562,
  NGA: 566,
  RWA: 646,
  ESH: 732,
  STP: 678,
  SEN: 686,
  SYC: 690,
  SLE: 694,
  SOM: 706,
  ZAF: 710,
  SSD: 728,
  SDN: 729,
  TZA: 834,
  TGO: 768,
  TUN: 788,
  UGA: 800,
  ZMB: 894,
  ZWE: 716,
};
const unCodes = new Map(members.map((m) => [m49[m.code], m.code]));
export const wdiCodes = members.flatMap((m) =>
  m.seriesCode ? [m.seriesCode] : [],
);
export const start = 2000;
// Only enforce bounds where the definition requires them. Gross enrolment and many economic percentages can exceed 100.
export function validateObservation(code, v) {
  if (!Number.isFinite(v)) throw Error("Non-finite observation");
  if (
    /^(EG\.(CFT|ELC)\.ACCS|IT\.NET\.USER|SH\.(H2O|STA\.(BASS|SMSS|ODFC|HYGN)|IMM|ANM))\./.test(
      code,
    ) &&
    (v < 0 || v > 100)
  )
    throw Error("Invalid coverage " + code);
  if (code === "SG_NHR_CMPLNC" && ![0, 1, 2].includes(v))
    throw Error("Invalid compliance class");
  if (code === "SP.POP.TOTL" && v < 0) throw Error("Negative population");
}
export function normalize(metric, rows, end) {
  const values = {};
  let unit = "";
  for (const row of rows) {
    const un = metric.provider === "UN";
    if ((un ? row.series : row.indicator?.id) !== metric.code)
      throw Error("Series mismatch");
    const country = un
      ? unCodes.get(Number(row.geoAreaCode))
      : row.countryiso3code;
    if (un ? !country : !wdiCodes.includes(country)) continue;
    const year = Number(un ? row.timePeriodStart : row.date);
    if (!Number.isInteger(year)) throw Error("Invalid period");
    if (year < start || year > end || row.value === null) continue;
    if (un) {
      // Never merge national and global reporting or sum demographic breakdowns.
      if (
        row.dimensions?.["Reporting Type"] !== "G" ||
        Object.entries(row.dimensions).some(
          ([key, v]) =>
            key !== "Reporting Type" &&
            !["_T", "ALLAGE", "BOTHSEX"].includes(v),
        )
      )
        continue;
      const u = row.attributes?.Units;
      if (typeof u !== "string" || !u || u.length > 48 || (unit && unit !== u))
        throw Error("Inconsistent unit");
      unit = u;
      if (
        typeof row.value === "string" &&
        !/^[+-]?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(row.value)
      )
        continue;
    } else if (typeof row.value !== "number")
      throw Error("Invalid WDI observation");
    if (
      !["number", "string"].includes(typeof row.value) ||
      !Number.isFinite(Number(row.value))
    )
      throw Error("Invalid value");
    const series = (values[country] ??= {});
    if (Object.hasOwn(series, year)) throw Error("Ambiguous observation");
    validateObservation(metric.code, Number(row.value));
    series[year] = Number(row.value);
  }
  return { values, unit };
}
