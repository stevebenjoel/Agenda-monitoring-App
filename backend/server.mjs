import { registry, registryPath, indicatorCount } from "./registry.mjs";
import { createServer } from "node:http";
import { assetServer } from "./assets.mjs";
import { isIP } from "node:net";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { config, deploymentId } from "./config.mjs";
import { service, Failure } from "./service.mjs";
import { pressFeed } from "./press.mjs";
import { credential, announcements } from "./honours.mjs";
import { rss, bulletinRss } from "./dispatches.mjs";
import { libraryPath, downloadHeaders } from "./publications.mjs";

const cookieName = "__Host-agenda";
const headers = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; connect-src 'self'; frame-src 'none'; script-src-attr 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "X-Permitted-Cross-Domain-Policies": "none",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cache-Control": "no-store",
};
function cookie(secret) {
  return (
    cookieName +
    "=" +
    encodeURIComponent(secret) +
    "; Path=/; Max-Age=" +
    (secret ? 28800 : 0) +
    "; HttpOnly; Secure; SameSite=Strict"
  );
}
function limiter() {
  const buckets = new Map();
  let reset = 0;
  return (key, max) => {
    if (Date.now() >= reset) {
      buckets.clear();
      reset = Date.now() + 60000;
    }
    const digest = createHash("sha256").update(key).digest("hex");
    const count = (buckets.get(digest) || 0) + 1;
    if (count === 1 && buckets.size >= 6000)
      throw new Failure(429, "Please try again later.");
    buckets.set(digest, count);
    if (count > max)
      throw new Failure(429, "Please wait one minute and try again.");
  };
}
async function json(req) {
  if (req.headers["content-type"] !== "application/json")
    throw new Failure(415, "JSON required.");
  let bytes = 0;
  const chunks = [];
  for await (const part of req) {
    bytes += part.length;
    if (bytes > 24576) throw new Failure(413, "Request too large.");
    chunks.push(part);
  }
  try {
    const obj = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (
      obj &&
      typeof obj === "object" &&
      !Array.isArray(obj) &&
      typeof obj.op === "string"
    )
      return obj;
  } catch {}
  throw new Failure(400, "Invalid request.");
}
export function server(
  c,
  app = c ? service(c) : null,
  root = new URL(c?.surface === "admin" ? "../dist-admin/" : "../dist/", import.meta.url),
) {
  const limit = limiter(),
    serveAsset = assetServer(root);
  let checking, dispatches, hall;
  const http = createServer({ maxHeaderSize: 16384 }, async (req, res) => {
    const requestId = randomUUID();
    const respond = (status, data, extra = {}) => {
      if (res.writableEnded) return;
      res.writeHead(status, {
        ...headers,
        ...(c ? { "Strict-Transport-Security": "max-age=31536000" } : {}),
        "X-Request-Id": requestId,
        "Content-Type": "application/json; charset=utf-8",
        ...extra,
      });
      res.end(
        req.method === "HEAD"
          ? undefined
          : Buffer.isBuffer(data)
            ? data
            : JSON.stringify(data),
      );
    };
    try {
      if (req.url.length > 4096)
        return respond(414, { error: "URL too long." });
      if (
        !req.url.startsWith("/") ||
        req.url.startsWith("//") ||
        req.url.includes("\\")
      )
        return respond(400, { error: "Invalid path." });
      if (
        req.headersDistinct &&
        [
          "authorization",
          "host",
          "cookie",
          "origin",
          "x-real-ip",
          "stripe-signature",
          "x-agenda-signature",
          "x-agenda-timestamp",
        ].some((h) => req.headersDistinct[h]?.length > 1)
      )
        return respond(400, { error: "Ambiguous request headers." });
      const path = req.url.split("?")[0];
      const read = ["GET", "HEAD"].includes(req.method);
      if (read && path === "/health")
        return respond(200, {
          status: "up",
          indicatorCount,
          backend: app ? "appwrite" : "offline",
        });
      if (read && path === "/ready") {
        if (!app) return respond(503, { status: "offline" });
        limit("ready", 30);
        checking ??= Promise.resolve()
          .then(() => app.ready())
          .finally(() => {
            checking = undefined;
          });
        await checking;
        return respond(200, { status: "ready", deployment: deploymentId(c) });
      }
      if (c && req.headers.host !== new URL(c.origin).host)
        return respond(403, { error: "Unexpected host." });
      if (c?.surface === "admin" && path === "/")
        return respond(302, {}, { Location: "/admin" });
      if (c?.surface === "public") {
        if (/^\/assets\/Dashboard-/.test(path)) return respond(404, {error:"Not found."});
        if (/^\/(admin|review)(\/|$)/.test(path))
          return read && c.adminOrigin && c.adminOrigin !== c.origin && /^\/[\w/-]+$/.test(path)
            ? respond(302, {}, {Location: c.adminOrigin + path})
            : respond(404, {error:"Use the staff website."});
        if (/^\/api\/(admin|dashboard)(\/|$)/.test(path))
          return respond(404, {error:"Use the staff website."});
      }
      const peer = req.socket?.remoteAddress;
      if (peer) {
        const trusted = c?.proxy === peer;
        const ip = trusted ? req.headers["x-real-ip"] : peer;
        if (typeof ip !== "string" || !isIP(ip))
          return respond(400, { error: "Invalid proxy client address." });
        limit("peer:" + ip, 1200);
        if (path.startsWith("/api/")) limit("api-peer:" + ip, 300);
      }
      if (path === "/auth/google" || path === "/auth/google/callback") {
        if (req.method !== "GET" || !app || !c)
          return respond(503, { error: "Google sign-in is unavailable." });
        limit("google-auth", 60);
        const params = new URL(req.url, c.origin).searchParams;
        const safeReturn = (value) =>
          value &&
          /^\/(?:institutions|projects|admin|account|review|institution|participate|awards)(?:\/[\w-]+)?$/.test(
            value,
          )
            ? value
            : "/account";
        if (path === "/auth/google") {
          const state = randomBytes(32).toString("hex");
          const next = safeReturn(params.get("return"));
          const callback = new URL("/auth/google/callback", c.origin);
          callback.searchParams.set("state", state);
          callback.searchParams.set("return", next);
          const failure = new URL(callback);
          failure.searchParams.set("failed", "1");
          const location = await app.googleStart(
            callback.toString(),
            failure.toString(),
          );
          return respond(
            302,
            {},
            {
              Location: location,
              "Set-Cookie": `__Host-agenda-oauth=${state}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
            },
          );
        }
        const stored = req.headers.cookie
          ?.split(/;\s*/)
          .find((v) => v.startsWith("__Host-agenda-oauth="))
          ?.slice("__Host-agenda-oauth=".length);
        const state = params.get("state");
        const clear =
          "__Host-agenda-oauth=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax";
        if (
          !stored ||
          !/^[a-f0-9]{64}$/.test(stored) ||
          params.getAll("state").length !== 1 ||
          state !== stored ||
          params.has("failed")
        )
          return respond(
            302,
            {},
            { Location: "/login?google=failed", "Set-Cookie": clear },
          );
        try {
          if (
            params.getAll("userId").length !== 1 ||
            params.getAll("secret").length !== 1
          )
            throw Error("Invalid response");
          const result = await app.googleComplete(
            params.get("userId"),
            params.get("secret"),
          );
          const next = safeReturn(params.get("return"));
          const target = result.challenge
            ? "/login?challenge=" +
              encodeURIComponent(result.challenge) +
              "&return=" +
              encodeURIComponent(next)
            : next;
          return respond(
            302,
            {},
            { Location: target, "Set-Cookie": [clear, cookie(result.cookie)] },
          );
        } catch {
          return respond(
            302,
            {},
            { Location: "/login?google=failed", "Set-Cookie": clear },
          );
        }
      }
      if (!path.startsWith("/api/")) {
        if (!read) return respond(405, { error: "Method not allowed." });
        const asset = /^\/assets\/[a-zA-Z0-9_-]+\.(css|js|png)$/.exec(path);
        if (
          !asset &&
          (!/^\/[a-zA-Z0-9_./-]*$/.test(path) ||
            path.startsWith("/assets/") ||
            (path.includes(".") &&
              path !== "/index.html" &&
              !path.startsWith("/indicators/")))
        )
          return respond(404, { error: "Not found." });
        return await serveAsset(
          asset ? path.slice(1) : "index.html",
          req.headers,
          ["/auth/verify", "/auth/reset"].includes(path)
            ? (status, body, meta) =>
                respond(status, body, { ...meta, "Cache-Control": "no-store" })
            : respond,
        );
      }
      if (
        req.headers["content-encoding"] &&
        req.headers["content-encoding"] !== "identity"
      )
        return respond(415, { error: "Encoded requests are unsupported." });
      if (
        read &&
        (Number(req.headers["content-length"]) > 0 ||
          req.headers["transfer-encoding"])
      )
        return respond(400, { error: "Unexpected request body." });
      if (/(?:^|[?&])(?:api_key|access_token|authorization)=/i.test(req.url))
        return respond(400, { error: "Credentials are prohibited in URLs." });
      const matchRegistry = read && path.match(registryPath);
      if (matchRegistry) {
        limit("registry", 120);
        const record = app
          ? await app.registry(matchRegistry[1])
          : await registry(null, matchRegistry[1]);
        return record
          ? respond(200, record)
          : respond(404, { error: "Unknown indicator." });
      }
      const edition = read && path.match(libraryPath);
      if (!app && edition && edition[1] === "library") {
        return edition[2]
          ? respond(404, { error: "Edition unavailable." })
          : respond(200, { items: [], next: null });
      }
      if (
        read &&
        (path === "/api/dispatches" ||
          path === "/api/headlines.xml" ||
          path === "/api/intelligence.xml")
      ) {
        limit("dispatches", 180);
        const verified = path === "/api/intelligence.xml";
        if (!app)
          return respond(
            200,
            path.endsWith(".xml")
              ? Buffer.from(verified ? bulletinRss([], "") : rss([], ""))
              : { offline: true, news: [], items: [] },
            path.endsWith(".xml")
              ? { "Content-Type": "application/rss+xml; charset=utf-8" }
              : {},
          );
        dispatches ??= Promise.resolve()
          .then(() => app.dispatches())
          .finally(() => {
            dispatches = undefined;
          });
        const data = await dispatches;
        return path.endsWith(".xml")
          ? respond(
              200,
              Buffer.from(
                verified
                  ? bulletinRss(data.items, c.origin)
                  : rss(data.news, c.origin),
              ),
              {
                "Content-Type": "application/rss+xml; charset=utf-8",
              },
            )
          : respond(200, data);
      }
      const press = path.match(
        /^\/api\/press\/(en|fr|ar|sw|pt)(?:(\.xml)|\/([a-f0-9]{36}|[a-f0-9]{64}))?$/,
      );
      if (press) {
        if (!read) return respond(405, { error: "Read only." });
        limit("press", 180);
        const [, lang, feed, id] = press;
        const items = app?.pressRoom ? await app.pressRoom(lang, id) : [];
        if (feed)
          return respond(
            200,
            Buffer.from(pressFeed(items, c?.origin ?? "", lang)),
            { "Content-Type": "application/rss+xml; charset=utf-8" },
          );
        return respond(200, { items });
      }
      const recognition = path.match(
        /^\/api\/honours(?:\/([a-f0-9]{64})(?:\/(certificate|badge)\.svg)?)?$/,
      );
      if (recognition || path === "/api/award-announcements.xml") {
        if (!read) return respond(405, { error: "Read only." });
        limit("recognition", 120);
        const [, citation, asset] = recognition ?? [];
        let data = { enabled: false, winners: [] };
        if (app?.honours) {
          if (citation) data = await app.honours(citation);
          else {
            hall ??= Promise.resolve()
              .then(() => app.honours())
              .finally(() => {
                hall = undefined;
              });
            data = await hall;
          }
        }
        const winner = data.winners[0];
        if (citation && !winner)
          return respond(404, {
            error: "No current certified award matches this citation.",
          });
        if (asset)
          return respond(
            200,
            Buffer.from(credential(winner, c.origin, asset === "badge")),
            {
              "Content-Type": "image/svg+xml; charset=utf-8",
              "Content-Disposition":
                'attachment; filename="agenda-2063-' +
                asset +
                "-" +
                winner.year +
                "-" +
                citation.slice(0, 12) +
                '.svg"',
              "Content-Security-Policy":
                "default-src 'none'; img-src data:; sandbox",
            },
          );
        if (!recognition)
          return respond(
            200,
            Buffer.from(announcements(data.winners, c?.origin ?? "")),
            { "Content-Type": "application/rss+xml; charset=utf-8" },
          );
        return respond(200, data);
      }
      if (!app) return respond(503, { error: "Account services are offline." });
      if(read && path==="/api/register"){
        const query=new URL(req.url,c.origin).searchParams;
        return respond(200,await app.publishedDesk(query.get("kind"),query.get("after")));
      }
      const dataset = path.match(/^\/api\/v1\/developer\/data\/([a-z]+)$/);
      if (dataset) {
        if (req.method !== "GET") return respond(405, { error: "Read only." });
        limit("developer", 600);
        limit("key:" + (req.headers.authorization || ""), 60);
        const result = await app.licensed(
          req.headers.authorization,
          dataset[1],
          req.url.slice(path.length),
          requestId,
        );
        const meta = {
          "X-RateLimit-Remaining": String(result.remaining),
          "X-RateLimit-Limit": String(result.quota),
          ETag: result.etag,
        };
        if (req.headers["if-none-match"] === result.etag)
          return respond(304, null, meta);
        return respond(200, result.body, meta);
      }
      const partner = path.match(/^\/api\/v1\/partners\/([a-z]+)$/);
      if (partner) {
        if (req.method !== "POST")
          return respond(405, { error: "POST required." });
        limit("feeds", 240);
        limit("partner:" + partner[1], 30);
        if (req.headers["content-type"] !== "application/json")
          throw new Failure(415, "JSON required.");
        const chunks = [];
        let bytes = 0;
        for await (const part of req) {
          bytes += part.length;
          if (bytes > 4096) throw new Failure(413, "Aggregate too large.");
          chunks.push(part);
        }
        return respond(
          200,
          await app.partner(partner[1], req.headers, Buffer.concat(chunks)),
        );
      }
      if (req.method === "POST" && path === "/api/billing/webhook") {
        limit("stripe-webhook", 180);
        const signature = req.headers["stripe-signature"];
        if (typeof signature !== "string")
          throw new Failure(400, "Missing signature.");
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 524288) throw new Failure(413, "Webhook too large.");
          chunks.push(chunk);
        }
        return respond(
          200,
          await app.webhook(Buffer.concat(chunks), signature),
        );
      }
      if (
        req.headers["sec-fetch-site"] === "cross-site" ||
        (!read && req.headers.origin !== c.origin)
      )
        return respond(403, { error: "Origin rejected." });
      limit("service", 600);
      const raw = req.headers.cookie
        ?.split(/;\s*/)
        .find((v) => v.startsWith(cookieName + "="))
        ?.slice(cookieName.length + 1);
      let secret;
      try {
        secret = raw ? decodeURIComponent(raw) : undefined;
      } catch {
        throw new Failure(400, "Invalid session.");
      }
      if (secret && /[\x00-\x20\x7f]/.test(secret))
        throw new Failure(400, "Invalid session.");
      if (secret) limit("session" + secret, 120);
      if (path === "/api/admin/desk" && req.method === "POST" && c?.surface === "admin") {
        limit("desk:" + secret, 60);
        return respond(200, await app.desk(secret, await json(req)));
      }
      if (
        req.method === "GET" &&
        ["/api/developer", "/api/admin/developer"].includes(path)
      )
        return respond(
          200,
          await app.developer(
            secret,
            path.includes("/admin/"),
            null,
            new URLSearchParams(req.url.slice(path.length)).get("after"),
          ),
        );
      if (req.method === "POST" && path === "/api/developer") {
        limit("developer-write:" + secret, 12);
        return respond(
          200,
          await app.developer(secret, false, await json(req)),
        );
      }
      if (req.method === "POST" && path === "/api/billing") {
        limit("billing" + (secret || "anonymous"), 12);
        return respond(
          200,
          await app.billing(secret, "billing", await json(req)),
        );
      }
      if (
        req.method === "GET" &&
        [
          "/api/billing",
          "/api/admin/billing",
          "/api/premium",
          "/api/premium.csv",
        ].includes(path)
      ) {
        const result = await app.billing(
          secret,
          path.slice(5),
          undefined,
          req.url.slice(path.length),
        );
        return respond(
          200,
          result,
          path.endsWith(".csv")
            ? {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition":
                  'attachment; filename="agenda-benchmarks.csv"',
              }
            : {},
        );
      }
      if (edition) {
        const [, section, id, format] = edition;
        const after = new URLSearchParams(req.url.split("?")[1]).get("after");
        const result = await app.library(
          secret,
          section === "publications",
          id,
          format,
          after,
        );
        return respond(200, result, format ? downloadHeaders(id, format) : {});
      }
      if (
        req.method === "POST" &&
        /^\/api\/admin\/(users|locks|changes|audit)$/.test(path)
      ) {
        const body = await json(req);
        return respond(
          200,
          await app.administration(secret, path.split("/")[3], body),
        );
      }
      if (req.method === "GET") {
        if (path === "/api/site") return respond(200, await app.site(secret));
        if (path === "/api/retrieval")
          return respond(200, await app.retrieval(secret));
        if (path === "/api/news")
          return respond(
            200,
            await app.news(
              secret,
              new URLSearchParams(req.url.slice(path.length)),
            ),
          );
        if (/^\/api\/inbox(?:\/[\w.-]+)?$/.test(path))
          return respond(200, await app.inbox(secret, path.split("/")[3]));
        if (/^\/api\/ask\/[\w-]+$/.test(path))
          return respond(200, await app.question(secret, path.split("/")[3]));
        if (/^\/api\/awards(?:\/[\w.-]+)?$/.test(path))
          return respond(200, await app.awards(secret, path.split("/")[3]));
        if (/^\/api\/impact(?:\/[\w.-]+)?$/.test(path))
          return respond(200, await app.impact(secret, path.split("/")[3]));
        if (path === "/api/dashboard")
          return respond(200, await app.dashboard(secret));
        if (/^\/api\/attachment\/[\w.-]+$/.test(path)) {
          const data = await app.download(secret, path.split("/").at(-1));
          return respond(200, data, {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Disposition": 'attachment; filename="evidence.txt"',
          });
        }
      }
      if (
        req.method === "POST" &&
        ["/api/account", "/api/create"].includes(path)
      ) {
        const body = await json(req);
        if (path === "/api/create") body.op = "create";
        if (
          [
            "login",
            "register",
            "recover",
            "reset",
            "sendVerification",
            "challenge",
            "verify",
            "password",
          ].includes(body.op)
        ) {
          limit("auth", 60);
          limit(
            "identity" +
              (["register", "login", "recover"].includes(body.op) &&
              typeof body.email === "string"
                ? body.email.trim().toLowerCase()
                : ["reset", "verify"].includes(body.op) &&
                    typeof body.userId === "string"
                  ? body.userId
                  : secret || "anonymous"),
            8,
          );
        }
        if (body.op === "awards") limit("awards" + (secret || "anonymous"), 30);
        if (body.op === "ask") limit("ask" + (secret || "anonymous"), 6);
        const { cookie: value, ...result } = await app.account(secret, body);
        return respond(
          200,
          result,
          value === undefined ? {} : { "Set-Cookie": cookie(value) },
        );
      }
      return respond(404, { error: "Unavailable endpoint." });
    } catch (e) {
      if (e instanceof Failure)
        return respond(
          e.status,
          { error: e.message },
          e.status === 429 ? { "Retry-After": "60" } : {},
        );
      if (e.code === "ENOENT") return respond(404, { error: "Not found." });
      const status = [400, 401, 403, 409, 429].includes(e.code) ? e.code : 503;
      if (status === 503) console.error("Backend request failed", requestId);
      return respond(status, {
        error:
          {
            400: "Check the submitted details or code.",
            401: "Check your credentials or sign in again.",
            403: "Access denied.",
            409: "This record already exists or has changed.",
            429: "Please try again later.",
          }[status] || "Service temporarily unavailable.",
      });
    }
  });

  function scheduled(task, interval, label) {
    if (!task) return;
    let running = false;
    async function scan() {
      if (running) return;
      running = true;
      try {
        await task();
      } catch {
        console.error(
          label + " failed. Check configuration and Appwrite access.",
        );
      } finally {
        running = false;
      }
    }
    http.once("listening", () => {
      const timer = setInterval(scan, interval);
      timer.unref();
      http.once("close", () => clearInterval(timer));
      void scan();
    });
  }
  if(c?.surface !== "admin"){
    scheduled(app?.deploymentTick, 60000, "Worker deployment check");
    scheduled(app?.nominationTick, 60000, "Automatic award scan");
    scheduled(app?.distributionTick, 15000, "Press delivery");
  }
  http.maxRequestsPerSocket = 200;
  http.requestTimeout = 15000;
  http.headersTimeout = 10000;
  http.setTimeout(30000, (s) => s.destroy());
  return http;
}
if (import.meta.main) {
  const configValue = config(process.env);
  const http = server(configValue);
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => {
      http.close();
      setTimeout(() => http.closeAllConnections(), 30000).unref();
    });
  http.listen(
    Number(process.env.PORT || 8080),
    process.env.HOST || "127.0.0.1",
    () =>
      console.log(
        "Agenda web service ready",
        configValue ? "Appwrite mode" : "offline mode",
      ),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => http.close(() => process.exit(0)));
}
