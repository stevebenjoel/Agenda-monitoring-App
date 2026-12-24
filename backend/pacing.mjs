import { key, iso } from "./spending.mjs";
import { cleanUrl } from "./feeds.mjs";

// Both transports compete for the same persistent host slot, even after a restart.
export function pacePublishers(
  db,
  news,
  full,
  settings = "",
  clock = Date.now,
) {
  const delays = new Map();
  for (const pair of settings ? settings.split(",") : []) {
    const [host, n, ...extra] = pair.trim().split("=");
    if (
      !host ||
      extra.length ||
      !/^\d+$/.test(n) ||
      +n < 1 ||
      +n > 86400 ||
      delays.has(host) ||
      cleanUrl("https://" + host) !== "https://" + host + "/" ||
      !/^[a-z0-9.-]+$/.test(host)
    )
      throw Error("Invalid ARD_PUBLISHER_DELAYS");
    delays.set(host, +n);
  }
  if (full) full.pacing = JSON.stringify([...delays].sort());
  const seconds = (host) =>
    Math.max(
      delays.get(host) || 0,
      host === "globalvoices.org" ? 10 : 1,
      full?.articleHosts.has(host) ? 10 : 1,
    );
  for (const cfg of [news, full]) {
    if (!cfg) continue;
    const read = cfg.read;
    cfg.read = async (url, ...args) => {
      const host = new URL(url).hostname,
        id = key("pace", host),
        delay = seconds(host);
      // Leave a conservative lease during the 12-second network timeout. A crash
      // cannot advance the next read. On completion measure from the response.
      const lease = iso(clock() + 60000 + delay * 1000);
      const wait = await db.transaction(async (t) => {
        const prior = await t.get("publisherPace", id),
          now = clock();
        if (prior?.nextRead > iso(now)) return prior.nextRead;
        const data = {
          host,
          seconds: delay,
          nextRead: lease,
        };
        await t[prior ? "patch" : "add"]("publisherPace", id, data);
      });
      if (wait)
        throw Object.assign(Error("Publisher delay"), { publisherWake: wait });
      try {
        return await read(url, ...args);
      } finally {
        await db.transaction(async (t) => {
          const slot = await t.get("publisherPace", id);
          if (slot?.nextRead === lease)
            await t.patch("publisherPace", id, {
              nextRead: iso(clock() + delay * 1000),
            });
        });
      }
    };
  }
}
