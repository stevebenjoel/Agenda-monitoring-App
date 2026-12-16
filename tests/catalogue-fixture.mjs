import { digest } from "../backend/discovery.mjs";
export const origin = "https://catalogue.example";
export const record = {
  publisher: "Example registry",
  institution: "Sample Energy Cooperative",
  registry: "NGA-102",
  category: "Cooperative",
  country: "NGA",
  year: 2024,
  metric: "EG.ELC.ACCS.ZS",
  projectId: "grid",
  project: "Village grid pilot",
  role: "Implements",
  stage: "Planned",
  locator: "Register entry A",
  published: "2025-02-04",
  lineage: "alpha",
};
export function feed(records = [record]) {
  const index = records.map((r, i) => ({
    id: "doc" + i,
    sha256: digest(JSON.stringify(r)),
  }));
  return {
    catalogue: origin,
    index,
    send: async (url, opts) => {
      if (opts.redirect !== "error" || !url.startsWith(origin + "/agenda/v1/"))
        throw Error("Unexpected URL");
      if (url.endsWith("/NGA/EG.ELC.ACCS.ZS/2024.json"))
        return Response.json(index);
      const i = index.findIndex((x) =>
        url.endsWith("/records/" + x.id + ".json"),
      );
      if (i < 0) throw Error("Unexpected record");
      return Response.json(records[i]);
    },
  };
}
