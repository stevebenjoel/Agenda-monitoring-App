import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const read = (id) =>
  JSON.parse(
    readFileSync(".local/phase37-" + id + ".json", "utf8").replace(
      /^\uFEFF/,
      "",
    ),
  );
// First matching rule assigns one editorial primary goal. Unmatched series stay out.
const rules = [
  [18, /^SL\..*(1524|NEET)|^SL\.TLF\.0714/],
  [17, /^(SG\.|GD_WBL|IT\.NET\.USER\.FE)/],
  [
    1,
    /^(SH\.(H2O|STA\.(BASS|SMSS)|SHT)|SI\.|SL\.(UEM|EMP|GDP)|SP\.POP\.TOTL$)/,
  ],
  [2, /^(SE\.(PRM|SEC|TER|XPD|ADT|PRE|COM)|IP\.|GB\.)/],
  [3, /^(SH\.(DYN|STA|MED|XPD|IMM|TBS|HIV|MLR|PRV|MAL|ANM)|SP\.DYN)/],
  [4, /^(NV\.|NY\.GDP|ST\.|FP\.CPI|NE\.EXP)/],
  [5, /^AG\./],
  [6, /^(ER\.(FSH|MRN)|IS\.SHP)/],
  [10, /^(IS\.|IT\.|EG\.ELC\.ACCS|LP\.)/],
  [7, /^(ER\.|EN\.|EG\.)/],
  [8, /^SM\.POP\.(NETM|TOTL)/],
  [9, /^(FB\.|FI\.|FM\.|FS\.|FD\.)/],
  [11, /^GOV_WGI_(RL|VA)/],
  [12, /^(GOV_WGI_(GE|CC|RQ)|IQ\.SPI)/],
  [13, /^(VC\.(IHR|BTL)|GOV_WGI_PV)/],
  [14, /^(VC\.IDP\.NWCV|SM\.POP\.(FDIP|IDPC|RHCR))/],
  [15, /^MS\./],
  [19, /^(DT\.ODA|DC\.ODA|TX\.VAL|TM\.VAL)/],
  [20, /^(GC\.(REV|TAX|DOD|BAL)|DT\.DOD)/],
];
const series = [];
function add(provider, code, name, goal) {
  assert.match(code, /^[A-Z0-9._]{1,32}$/);
  assert.ok(name && goal);
  series.push({
    provider,
    code,
    name: name.trim(),
    goal,
    context: [8, 9, 14, 15, 19].includes(goal) || code === "SP.POP.TOTL",
  });
}
for (const { id, name } of read("wdi")[1]) {
  const rule = rules.find(([, pattern]) => pattern.test(id));
  if (rule) add("WDI", id, name, rule[0]);
}
const un = {
  GB_XPD_CULNAT_PBPV: 16,
  GB_XPD_CULNAT_PB: 16,
  GB_XPD_CULNAT_PV: 16,
  GB_XPD_CUL_PBPV: 16,
  VC_DTH_TOTR: 14,
  SG_NHR_CMPLNC: 11,
  EG_TBA_H2CO: 8,
  VC_ARM_SZTRACE: 15,
};
for (const code of Object.keys(un))
  add(
    "UN",
    code,
    read("sdg").find((r) => r.code === code).description,
    un[code],
  );
assert.equal(new Set(series.map((s) => s.code)).size, series.length);
assert.equal(new Set(series.map((s) => s.goal)).size, 20);
assert.ok(series.length >= 300);
console.log(series.length);
writeFileSync(
  "data/indicators.json",
  "[\n" + series.map((x) => JSON.stringify(x)).join(",\n") + "\n]\n",
);
