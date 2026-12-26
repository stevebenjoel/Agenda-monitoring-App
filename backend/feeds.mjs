import { SaxesParser } from "saxes";
import { parse } from "parse5";
import ip from "ipaddr.js";
import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { licenceHint } from "./article-rights.mjs";
import { storyDigest } from "./news-projects.mjs";

export function publicIp(address) {
  const a = ip.process(address);
  return (
    a.range() === "unicast" &&
    (a.kind() === "ipv4" || a.match(ip.parse("2000::"), 3))
  );
}
export function cleanUrl(value, base) {
  if (typeof value !== "string" || !value.trim() || value.length > 1500)
    return null;
  try {
    const url = new URL(value.trim(), base);
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      !url.hostname.includes(".") ||
      !/\.[a-z]{2,63}$/.test(url.hostname) ||
      /\.(local|localhost|internal|home|lan)$/.test(url.hostname)
    )
      return null;
    url.hash = "";
    for (const k of [...url.searchParams.keys()]) {
      if (/^(utm_.*|fbclid|gclid|mc_cid|mc_eid)$/i.test(k))
        url.searchParams.delete(k);
      if (
        /^(key|api[_-]?key|access_token|token|password|signature|secret|auth)$/i.test(
          k,
        )
      )
        return null;
    }
    return url.href.length <= 1024 ? url.href : null;
  } catch {
    return null;
  }
}
export function newsSettings(env) {
  if (!env.ARD_NEWS_ENABLED || env.ARD_NEWS_ENABLED === "false") return null;
  const hosts = (env.ARD_NEWS_HOSTS || "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim());
  if (
    env.ARD_NEWS_ENABLED !== "true" ||
    hosts.some((h) => !h || cleanUrl("https://" + h) !== "https://" + h + "/")
  )
    throw Error("Invalid ARD_NEWS_ENABLED or ARD_NEWS_HOSTS");
  return { hosts: new Set(hosts), read: readFeed };
}
const max = 1024 * 1024;
export async function readFeed(value, headers, inspectRedirect = false) {
  const url = new URL(value);
  const signal = AbortSignal.timeout(12000);
  const records = await Promise.race([
    lookup(url.hostname, { all: true }),
    new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(Error()), { once: true }),
    ),
  ]);
  if (!records.length || records.some((r) => !publicIp(r.address)))
    throw Error();
  const { address, family } = records[0];
  return new Promise((resolve, reject) => {
    const req = get(
      url,
      {
        signal,
        agent: false,
        family,
        autoSelectFamily: false,
        lookup: (_h, _o, done) => done(null, address, family),
        headers: {
          "User-Agent": "AgendaMonitor/1.0",
          Accept:
            "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html",
          "Accept-Encoding": "identity",
          ...headers,
        },
      },
      (res) => {
        res.on("error", reject);
        if (
          inspectRedirect === true &&
          [301, 302, 303, 307, 308].includes(res.statusCode)
        ) {
          res.destroy();
          resolve({ location: cleanUrl(res.headers.location, value) });
          return;
        }
        if (res.statusCode === 304) {
          res.destroy();
          resolve({ unchanged: true });
          return;
        }
        if (
          res.statusCode !== 200 ||
          (headers?.Accept === "text/html" &&
            !/^text\/html(;|$)/i.test(res.headers["content-type"] || "")) ||
          Number(res.headers["content-length"]) > max ||
          !/^(application\/(rss\+xml|atom\+xml|rdf\+xml|xml)|text\/(xml|html))(;|$)/i.test(
            res.headers["content-type"] || "",
          )
        ) {
          res.destroy();
          reject(Error());
          return;
        }
        const chunks = [];
        let n = 0;
        res.on("data", (buf) => {
          if ((n += buf.length) > max) res.destroy(Error());
          else chunks.push(buf);
        });
        res.on("end", () => {
          if (!res.complete || n > max) return reject(Error());
          resolve({
            body: Buffer.concat(chunks).toString("utf8"),
            etag: res.headers.etag,
            modified: res.headers["last-modified"],
          });
        });
      },
    );
    req.on("error", reject);
  });
}
const text = (v, n) =>
  String(v || "")
    .replace(/<[^<>]{0,500}>/g, " ")
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
export function parseFeed(body, base, kind) {
  if (
    typeof body !== "string" ||
    Buffer.byteLength(body) > max ||
    body.includes("\ufffd")
  )
    throw Error("Invalid input");
  const hints = new Map();
  const items = [],
    candidates = new Map();
  function suggest(link, type, name) {
    const url = cleanUrl(link, base);
    if (url && url !== base && candidates.size < 5)
      candidates.set(url, {
        url,
        kind: type,
        name: text(name, 100) || new URL(url).hostname,
      });
  }
  if (kind === "Website") {
    const doc = parse(body.slice(0, 200000), { scriptingEnabled: false });
    const head = doc.childNodes
      .find((n) => n.tagName === "html")
      ?.childNodes.find((n) => n.tagName === "head");
    for (const n of head?.childNodes || []) {
      if (n.tagName !== "link") continue;
      const a = Object.fromEntries(n.attrs.map((x) => [x.name, x.value]));
      if (
        /\balternate\b/i.test(a.rel) &&
        /^application\/(rss|atom)\+xml\b/i.test(a.type)
      )
        suggest(a.href, "Feed", a.title);
    }
    return { format: "Website", items, candidates: [...candidates.values()] };
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(body)) throw Error("Unsupported XML");
  const parser = new SaxesParser(),
    stack = [];
  let format,
    entry,
    field = "",
    nodes = 0,
    entryDepth = 0,
    channel = false;
  const channelLicences = new Set();
  parser.on("opentag", ({ name, attributes: a }) => {
    const tag = name.toLowerCase().split(":").pop();
    if (++nodes > 24000 || stack.length > 32) throw Error("XML budget");
    const parent = stack.at(-1);
    stack.push(tag);
    if (stack.length === 1) {
      format =
        tag === "feed" ? "Atom" : ["rss", "rdf"].includes(tag) ? "RSS" : null;
      if (!format) throw Error("Unsupported feed");
    }
    if (tag === "channel" && stack.length === 2) channel = true;
    if (
      !entry &&
      ((parent === "feed" && stack.length === 2) ||
        (parent === "channel" && stack.length === 3))
    ) {
      if (tag === "link" && a.rel === "license" && a.href)
        channelLicences.add(a.href);
      if (tag === "license" && a["rdf:resource"])
        channelLicences.add(a["rdf:resource"]);
    }
    if (
      (format === "Atom" && tag === "entry" && parent === "feed") ||
      (format === "RSS" &&
        tag === "item" &&
        ["channel", "rdf"].includes(parent))
    ) {
      if (entry) throw Error("Nested item");
      entry = { licences: new Set(), originals: new Set() };
      entryDepth = stack.length;
      return;
    }
    if (entry && stack.length === entryDepth + 1) {
      field = "";
      if (tag === "link" && a.href && (!a.rel || a.rel === "alternate"))
        entry.link = a.href;
      else if (tag === "link" && a.rel === "license" && a.href)
        entry.licences.add(a.href);
      else if (
        tag === "link" &&
        ["canonical", "original"].includes(a.rel) &&
        a.href
      )
        entry.originals.add(a.href);
      else if (tag === "origlink") field = "origlink";
      else if (tag === "license" || tag === "rights") {
        if (a["rdf:resource"]) entry.licences.add(a["rdf:resource"]);
        else field = "rights";
      } else if (tag === "source" && a.url) entry.source = a.url;
      else if (
        [
          "title",
          "link",
          "description",
          "summary",
          "pubdate",
          "date",
          "published",
          "updated",
          "guid",
        ].includes(tag) &&
        !entry[tag]
      )
        field = tag;
    }
    if (
      entry &&
      parent === "source" &&
      tag === "link" &&
      a.href &&
      (!a.rel || a.rel === "alternate")
    )
      entry.publisher = a.href;
  });
  const append = (s) => {
    if (field) entry[field] = ((entry[field] || "") + s).slice(0, 4096);
  };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", () => {
    const depth = stack.length;
    stack.pop();
    if (!entry) return;
    if (depth === entryDepth + 1) field = "";
    if (depth !== entryDepth) return;
    const e = entry;
    entry = null;
    const url = e.link ? cleanUrl(e.link, base) : cleanUrl(e.guid),
      title = text(e.title, 300);
    if (
      !url ||
      !title ||
      items.length >= 40 ||
      items.some((i) => i.url === url)
    )
      return;
    const stamp = Date.parse(e.published || e.pubdate || e.date || e.updated);
    const published =
      Number.isFinite(stamp) && stamp >= 0 && stamp < 253402300800000
        ? new Date(stamp).toISOString()
        : "-";
    const summary = text(e.summary || e.description, 600) || "-";
    const publisherUrl =
      cleanUrl(e.source || e.publisher, base) || new URL(url).origin + "/";
    const digest = storyDigest({
      title,
      summary,
      url,
      published,
      publisherUrl,
    });
    if (e.rights?.trim()) e.licences.add(e.rights.trim());
    if (e.origlink?.trim()) e.originals.add(e.origlink.trim());
    const host = new URL(
      new URL(url).hostname === "news.google.com" ? publisherUrl : url,
    ).hostname;
    const original =
      e.originals.size === 1 ? cleanUrl([...e.originals][0]) : null;
    const direct =
      original &&
      new URL(original).hostname === host &&
      host !== "news.google.com" &&
      new URL(original).pathname !== "/"
        ? original
        : "-";
    if (e.licences.size || direct !== "-")
      hints.set(url, {
        host,
        direct,
        license:
          e.licences.size > 1
            ? "Conflicting"
            : e.licences.size
              ? licenceHint([...e.licences][0])
              : "-",
      });
    items.push({ url, title, summary, published, digest, publisherUrl });
    if (e.source)
      suggest(
        e.source,
        publisherUrl === new URL(publisherUrl).origin + "/"
          ? "Website"
          : "Feed",
      );
    else if (e.publisher) suggest(e.publisher, "Website");
    else if (new URL(url).hostname !== new URL(base).hostname)
      suggest(new URL(url).origin, "Website");
  });
  parser.write(body).close();
  // Inspect the entire feed before inheriting a channel signal. A late
  // conflicting declaration must count, and item-level terms always win.
  if (channelLicences.size === 1) {
    const license = licenceHint([...channelLicences][0]);
    if (!["Restricted", "Unverified"].includes(license))
      for (const item of items) {
        const hint = hints.get(item.url);
        if (hint && hint.license !== "-") continue;
        const source = new URL(item.url);
        const host =
          source.hostname === "news.google.com"
            ? new URL(item.publisherUrl).hostname
            : source.hostname;
        hints.set(item.url, { host, direct: hint?.direct || "-", license });
      }
  }
  if (!format || (format === "RSS" && !channel)) throw Error("Invalid feed");
  return {
    format,
    items,
    candidates: [...candidates.values()],
    ...(hints.size ? { hints } : {}),
  };
}
