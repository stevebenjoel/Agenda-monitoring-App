import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { config } from "./config.mjs";
import { connect, repository } from "./sdk.mjs";
import { limits } from "./spending.mjs";
import { director } from "./director.mjs";
import { catalogueOrigin } from "./discovery.mjs";
import { emailChannel } from "./notifications.mjs";
import { newsSettings } from "./feeds.mjs";
import { analysisSettings } from "./news-analysis.mjs";
import { registrySettings } from "./registry.mjs";
import { backfill } from "./news-projects.mjs";
export function hosted(env, make = connect) {
  const c = config(env, false, true);
  if (!c) return null;
  const settings = limits(env);
  const news = newsSettings(env);
  const providers = [
    ...(env.ARD_ENABLE_WDI === "true" ? ["World Bank"] : []),
    ...(env.ARD_ENABLE_WHO === "true" ? ["WHO"] : []),
  ];
  const sdk = make(c);
  return director(repository(sdk.db, c.databaseId), {
    storage: sdk.storage,
    email: emailChannel(env, sdk),
    registry: registrySettings(env),
    news,
    analysis: analysisSettings(env, settings, news),
    settings,
    catalogue: catalogueOrigin(env),
    providers,
  });
}
if (import.meta.main) {
  if (process.argv.includes("--index-news")) {
    const c = config(process.env, false, true);
    if (!c) throw Error("Hosted worker disabled");
    try {
      const count = await backfill(repository(connect(c).db, c.databaseId));
      console.log("Indexed news drafts", count);
    } catch {
      console.error("News indexing failed. Check schema and worker access.");
      process.exitCode = 1;
    }
  } else {
    const worker = hosted(process.env);
    if (process.argv.includes("--once")) {
      if (worker) await worker.tick();
      else console.log("Hosted worker disabled. No connection attempted.");
    } else {
      let stopping = false,
        last = 0,
        failures = 0;
      const controller = new AbortController();
      const http = createServer((req, res) => {
        const ready = !!worker && !stopping && Date.now() - last < 90000;
        const known = ["/health", "/ready"].includes(req.url);
        res.writeHead(
          known ? (req.url === "/health" || ready ? 200 : 503) : 404,
          { "Content-Type": "application/json", "Cache-Control": "no-store" },
        );
        res.end(
          JSON.stringify(
            known ? { mode: worker ? "worker" : "offline", ready } : {},
          ),
        );
      });
      http.listen(
        Number(process.env.PORT || 8080),
        process.env.HOST || "127.0.0.1",
      );
      for (const signal of ["SIGTERM", "SIGINT"])
        process.on(signal, () => {
          stopping = true;
          controller.abort();
          http.close();
        });
      if (worker) {
        while (!stopping) {
          try {
            await worker.tick();
            last = Date.now();
            failures = 0;
          } catch {
            failures++;
            console.error(
              "Research worker tick failed. Retrying with backoff.",
            );
          }
          await sleep(
            Math.min(60000, 5000 * 2 ** Math.min(failures, 4)) +
              Math.floor(Math.random() * 500),
            null,
            { signal: controller.signal },
          ).catch(() => {});
        }
        await worker.heartbeat("Stopped", "-", true).catch(() => {});
      }
    }
  }
}
