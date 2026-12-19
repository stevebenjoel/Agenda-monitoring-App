import { gunzipSync } from "node:zlib";
import { wdiCodes } from "./observations.mjs";
export const years = Array.from({ length: 10 }, (_, i) => 2015 + i);
export function archiveSources(seed, provenance) {
  return ["EG.ELC.ACCS.ZS", "IT.NET.USER.ZS", "SH.H2O.BASW.ZS"].map((code) => {
    const { updated, values } = JSON.parse(
      gunzipSync(Buffer.from(seed[code], "base64")),
    );
    return {
      code,
      updated,
      sha256: provenance.inputs.WDI.sha256,
      values: Object.fromEntries(
        wdiCodes.map((iso) => [
          iso,
          years.map((y) => values[iso]?.[y] ?? null),
        ]),
      ),
    };
  });
}
