import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

const br = promisify(brotliCompress),
  gz = promisify(gzip);
function encoding(header) {
  const options = new Map();
  for (const value of (header || "").toLowerCase().split(",")) {
    const match =
      /^\s*(br|gzip)\s*(?:;\s*q=(0(?:\.\d{1,3})?|1(?:\.0{1,3})?))?\s*$/.exec(
        value,
      );
    if (match) options.set(match[1], Number(match[2] ?? 1));
  }
  const a = options.get("br") || 0,
    b = options.get("gzip") || 0;
  return a && a >= b ? "br" : b ? "gzip" : "identity";
}
export function assetServer(root) {
  const cache = new Map();
  let size = 0;
  async function build(name, codec) {
    const raw = await readFile(new URL(name, root));
    const body =
      codec === "br"
        ? await br(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
        : codec === "gzip"
          ? await gz(raw)
          : raw;
    const tag =
      '"' + createHash("sha256").update(body).digest("base64url") + '"';
    return { body, tag };
  }
  return async (name, headers, respond) => {
    const codec = encoding(headers["accept-encoding"]),
      key = codec + ":" + name;
    if (!cache.has(key)) {
      const task = build(name, codec);
      cache.set(key, task);
      task.then(
        ({ body }) => {
          if (size + body.length > 8 * 1024 * 1024) cache.delete(key);
          else size += body.length;
        },
        () => cache.delete(key),
      );
    }
    const { body, tag } = await cache.get(key);
    const meta = {
      "Content-Type": name.endsWith(".png")
        ? "image/png"
        : (name === "index.html"
            ? "text/html"
            : name.endsWith(".css")
              ? "text/css"
              : "text/javascript") + "; charset=utf-8",
      "Cache-Control":
        name === "index.html"
          ? "no-cache"
          : "public, max-age=31536000, immutable",
      Vary: "Accept-Encoding",
      ETag: tag,
      ...(codec !== "identity" ? { "Content-Encoding": codec } : {}),
    };
    if (headers["if-none-match"] === tag) return respond(304, null, meta);
    return respond(200, body, {
      ...meta,
      "Content-Length": String(body.length),
    });
  };
}
