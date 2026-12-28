export const agencies = {
  WDI: "worldbank.org",
  UN: "un.org",
  AfDB: "afdb.org",
  AU: "au.int",
  UNDP: "undp.org",
  UNICEF: "unicef.org",
  FAO: "fao.org",
  UNESCO: "unesco.org",
  WHO: "who.int",
  ILO: "ilo.org",
  IRENA: "irena.org",
  OECD: "oecd.org",
  UNECA: "uneca.org",
  UNHCR: "unhcr.org",
  WFP: "wfp.org",
  UNFPA: "unfpa.org",
  IFAD: "ifad.org",
  UNEP: "unep.org",
  IMF: "imf.org",
  National: "",
};

// Identification is a review hint, never a permission or independent evidence.
const roots = [
  ["Nigeria · National Bureau of Statistics", "nigerianstat.gov.ng"],
  ["South African Government", "www.gov.za"],
  ...Object.entries(agencies).filter(([, root]) => root),
];
export function institution(host, primary = [], now = Date.now()) {
  const known = roots.find(
    ([, root]) => host === root || host.endsWith("." + root),
  );
  if (known) return known[0];
  const national = primary.find(
    (s) =>
      s.agency === "National" &&
      s.state === "Reviewed" &&
      Date.parse(s.expires) > now &&
      URL.canParse(s.url) &&
      new URL(s.url).hostname === host,
  );
  return national ? "National · " + national.country : null;
}
