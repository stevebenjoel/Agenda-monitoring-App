import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { config } from "../../backend/config.mjs";
import { connect, repository } from "../../backend/sdk.mjs";
import { limits } from "../../backend/spending.mjs";
import { director } from "../../backend/director.mjs";
import { catalogueOrigin } from "../../backend/discovery.mjs";
import { emailChannel } from "../../backend/notifications.mjs";
import { newsSettings } from "../../backend/feeds.mjs";
import { analysisSettings } from "../../backend/news-analysis.mjs";
import { registrySettings } from "../../backend/registry.mjs";
import { backfill } from "../../backend/news-projects.mjs";
import { collectionSettings, collectionStatus } from "../../backend/collection.mjs";
import { tavilySettings } from "../../backend/tavily.mjs";
import { pacePublishers } from "../../backend/pacing.mjs";
import { fullSettings } from "../../backend/original.mjs";
export function hosted(
  env,
  make = connect,
  au55 = env.ARD_AU55_ENABLED === "true",
) {
  const c = config(env, false, true);
  if (!c && au55) throw Error("AU55 requires BACKEND_MODE=appwrite");
  if (!c) return null;
  const settings = limits(env);
  const { news, registry } = au55
    ? collectionSettings(env)
    : { news: newsSettings(env), registry: registrySettings(env) };
  const tavily = tavilySettings(env);
  if (tavily && !news) throw Error("Tavily requires news collection");
  if (news && tavily) news.tavily = true;
  const providers = [
    ...(env.ARD_ENABLE_WDI === "true" ? ["World Bank"] : []),
    ...(env.ARD_ENABLE_WHO === "true" ? ["WHO"] : []),
  ];
  const sdk = make(c);
  const analysis = analysisSettings(env, settings, news);
  const db = repository(sdk.db, c.databaseId),
    full = fullSettings(env, analysis);
  pacePublishers(db, news, full, env.ARD_PUBLISHER_DELAYS);
  return director(db, {
    deskEnabled: au55,
    storage: sdk.storage,
    email: emailChannel(env, sdk),
    registry,
    news,
    tavily,
    analysis,
    full,
    settings,
    catalogue: catalogueOrigin(env),
    providers,
  });
}
export async function main() {
  if (process.argv.includes("--audit-indicators")) {
    const c = config(process.env, false, true);
    if (!c) throw Error("Hosted worker disabled");
    try {
      const { auditIndicators } = await import("./audit-indicators.mjs");
      const report = await auditIndicators(
        repository(connect(c).db, c.databaseId),
      );
      console.log(JSON.stringify(report, null, 2));
      if (!report.complete) process.exitCode = 1;
    } catch {
      console.error(
        "Indicator audit failed. Check bundle integrity, schema and worker read access.",
      );
      process.exitCode = 1;
    }
  } else if (process.argv.includes("--status")) {
    const c = config(process.env, false, true);
    if (!c) throw Error("Hosted worker disabled");
    try {
      const summary = await collectionStatus(
        repository(connect(c).db, c.databaseId),
      );
      console.log(JSON.stringify(summary, null, 2));
      if (!summary.live) process.exitCode = 1;
    } catch {
      console.error(
        "Unable to read collection status. Check worker access and schema.",
      );
      process.exitCode = 1;
    }
  } else if (process.argv.includes("--index-news")) {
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
    const worker = hosted(
      process.env,
      connect,
      process.argv.includes("--au55") ||
        process.env.ARD_AU55_ENABLED === "true",
    );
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

if (import.meta.main) await main();
