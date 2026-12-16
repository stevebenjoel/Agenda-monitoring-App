import { openStore } from "./engine.mjs";
import { sources } from "./catalog.mjs";
import { plan, validate } from "./plan.mjs";
import { mkdirSync, existsSync, lstatSync, readFileSync } from "node:fs";
import { framework } from "./framework.mjs";
import { countries, series } from "./connectors.mjs";
export function middleware(store, port) {
  let count = 0,
    windowStart = Date.now();
  return async (req, res, next) => {
    const host = "127.0.0.1:" + port;
    function reply(code, data) {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(JSON.stringify(data));
    }
    if (
      req.headers.host !== host ||
      req.socket.remoteAddress !== "127.0.0.1" ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      return reply(403, {});
    if (!req.url.startsWith("/api/")) return next();
    if (Date.now() - windowStart > 60000) {
      windowStart = Date.now();
      count = 0;
    }
    if (++count > 180) return reply(429, {});
    if (req.method === "GET" && req.url === "/api/state")
      return reply(200, {
        missions: store.all(),
        intelligence: store.intelligence.view(),
        sources,
        framework,
        countries,
        series,
        ...store.capabilities(),
      });
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "application/json"
    )
      return reply(403, {});
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > (req.url === "/api/impact" ? 24576 : 4096))
          return reply(413, {});
      }
      const data = JSON.parse(body);
      if (req.url === "/api/impact" || req.url === "/api/awards") {
        try {
          const service =
            req.url === "/api/impact" ? store.participation : store.awards;
          return reply(200, await service.command(data));
        } catch (error) {
          return reply(400, {
            error:
              error.name === "ImpactError"
                ? error.message
                : "Invalid action or record state.",
          });
        }
      }
      if (req.url === "/api/reports")
        return reply(200, await store.editorial.request(data));
      if (req.url === "/api/ask")
        return reply(200, await store.editorial.chat(data));
      if (req.url === "/api/intelligence") {
        store.intelligence.command(data);
        return reply(200, {});
      }
      if (req.url === "/api/research") {
        await store.research(data.id);
        return reply(200, {});
      }
      if (req.url === "/api/plan") {
        const draft = plan(data);
        validate(draft);
        return reply(200, draft);
      }
      if (req.url === "/api/create") return reply(201, store.create(data));
      if (req.url === "/api/action") {
        store.action(data.id, data.op, data.reason, data.goal);
        return reply(200, {});
      }
      reply(404, {});
    } catch {
      reply(400, { error: "Check the mission fields or refresh its status." });
    }
  };
}
export function start() {
  mkdirSync(".local", { recursive: true });
  const store = openStore(".local/research.sqlite", {
    feed() {
      const path = ".local/discovery.json";
      if (!existsSync(path)) return [];
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.size > 65536) throw Error("Invalid feed");
      const documents = JSON.parse(
        readFileSync(path, "utf8").replace(/^\uFEFF/, ""),
      );
      if (!Array.isArray(documents) || documents.length > 20)
        throw Error("Invalid feed");
      return documents;
    },
    model: process.env.ARD_LOCAL_MODEL,
    providers: [
      ...(process.env.ARD_ENABLE_WDI === "true" ? ["World Bank"] : []),
      ...(process.env.ARD_ENABLE_WHO === "true" ? ["WHO"] : []),
    ],
  });
  store.discover();
  const timer = setInterval(
    () => store.tick().catch(() => console.error("Checkpoint failed")),
    1800,
  );
  return {
    store,
    close() {
      clearInterval(timer);
      store.close();
    },
  };
}
