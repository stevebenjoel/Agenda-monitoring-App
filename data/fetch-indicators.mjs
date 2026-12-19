import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import metrics from "./indicators.json" with { type: "json" };
const root = ".local/phase44-";
const urls = {
  WDI: "https://databank.worldbank.org/data/download/WDI_CSV.zip",
  ...Object.fromEntries(
    metrics
      .filter((m) => m.provider === "UN")
      .map((m) => [
        m.code,
        "https://unstats.un.org/SDGAPI/v1/sdg/Series/Data?seriesCode=" +
          m.code +
          "&pageSize=5000&page=1",
      ]),
  ),
};
const queue = Object.entries(urls);
async function run() {
  while (queue.length) {
    const [id, url] = queue.shift();
    const file = root + id + (id === "WDI" ? ".zip" : ".json");
    mkdirSync(".local", { recursive: true });
    for (let n = 0; n < 3; n++) {
      try {
        const res = await fetch(url, {
          signal: AbortSignal.timeout(id === "WDI" ? 900000 : 75000),
        });
        if (!res.ok) throw Error("HTTP " + res.status);
        await pipeline(res.body, createWriteStream(file));
        const meta = {
          url,
          modified: res.headers.get("last-modified"),
          retrieved: new Date().toISOString(),
        };
        writeFileSync(file + ".meta", JSON.stringify(meta));
        console.log(id, meta.modified, meta.retrieved);
        break;
      } catch (e) {
        if (n === 2) throw e;
        console.log(id, e.name, e.message, e.cause?.code);
      }
    }
  }
}
await Promise.all([run(), run(), run()]);
