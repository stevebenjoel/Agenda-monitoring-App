import { createInflateRaw, crc32 } from "node:zlib";
import { createHash } from "node:crypto";
import { StringDecoder } from "node:string_decoder";
import { start, wdiCodes, validateObservation } from "../data/observations.mjs";
import metrics from "../data/indicators.json" with { type: "json" };
import provenance from "../data/indicator-provenance.json" with { type: "json" };

const source = provenance.inputs.WDI;
const countrySet = new Set(wdiCodes);
const codes = metrics.filter((m) => m.provider === "WDI").map((m) => m.code);
function check(condition) {
  if (!condition) throw Error("Invalid WDI bulk archive");
}

// Read only the first deflated CSV. No temporary files or full uncompressed archive in memory.
export async function parseArchive(stream, release, expected = codes) {
  const entries = new Map(
    expected.map((code) => [
      code,
      { values: {}, unit: "", release, method: "WDI bulk" },
    ]),
  );
  const seen = new Map(),
    decoder = new StringDecoder("utf8");
  const hash = createHash("sha256");
  let years,
    partial = "",
    crc = 0,
    size = 0,
    received = 0,
    header = Buffer.alloc(0),
    offset = 0,
    trailer = Buffer.alloc(0);
  function line(s) {
    if (!years) {
      years = s.split(",").slice(4).map(Number);
      check(years[40] === start);
      return;
    }
    const row =
      /^"(?:[^"]|"")*","([A-Z]{3})","(?:[^"]|"")*","([^"]+)",(.*)$/.exec(s);
    if (!row || !countrySet.has(row[1]) || !entries.has(row[2])) return;
    const [, iso, code, cells] = row;
    const set = seen.get(code) ?? new Set();
    check(!set.has(iso));
    set.add(iso);
    seen.set(code, set);
    const values = cells.split(","),
      history = {};
    for (let i = 40; i < values.length; i++) {
      const raw = values[i].replaceAll('"', "");
      if (!raw) continue;
      check(
        years[i] === 1960 + i &&
          raw.trim() !== "" &&
          years[i] <= Number(release.slice(0, 4)),
      );
      validateObservation(code, Number(raw));
      history[years[i]] = Number(raw);
    }
    if (Object.keys(history).length) entries.get(code).values[iso] = history;
  }
  const inflater = createInflateRaw();
  let failed;
  inflater.on("error", (e) => {
    failed = e;
  });
  inflater.on("data", (chunk) => {
    if (failed) return;
    try {
      size += chunk.length;
      check(size <= 1500000000);
      crc = crc32(chunk, crc);
      const lines = (partial + decoder.write(chunk)).split(/\r?\n/);
      partial = lines.pop();
      check(partial.length < 1000000);
      for (const s of lines) line(s);
    } catch (e) {
      failed = e;
      inflater.destroy(e);
    }
  });
  try {
    for await (const bytes of stream) {
      received += bytes.length;
      check(received <= 450000000);
      hash.update(bytes);
      if (trailer.length >= 16) continue;
      let part = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (!offset) {
        header = Buffer.concat([header, part]);
        if (header.length < 40) continue;
        check(
          header.readUInt32LE(0) === 0x04034b50 &&
            (header.readUInt16LE(6) & 9) === 8 &&
            header.readUInt16LE(8) === 8 &&
            header.readUInt16LE(26) === 10 &&
            header.toString("ascii", 30, 40) === "WDICSV.csv",
        );
        const pos = 40 + header.readUInt16LE(28);
        if (header.length < pos) continue;
        offset = pos;
        part = header.subarray(pos);
      }
      if (!part.length) continue;
      if (!trailer.length) {
        const before = inflater.bytesWritten;
        await new Promise((resolve, reject) => {
          const error = (e) => reject(e);
          inflater.once("error", error);
          inflater.write(part, (e) => {
            inflater.off("error", error);
            if (e) reject(e);
            else resolve();
          });
        });
        if (failed) throw failed;
        part = part.subarray(inflater.bytesWritten - before);
      }
      if (part.length)
        trailer = Buffer.concat([
          trailer,
          part.subarray(0, 16 - trailer.length),
        ]);
    }
    if (failed) throw failed;
    check(
      trailer.length === 16 &&
        trailer.readUInt32LE(0) === 0x08074b50 &&
        trailer.readUInt32LE(4) === crc &&
        trailer.readUInt32LE(8) === inflater.bytesWritten &&
        trailer.readUInt32LE(12) === size,
    );
    line(partial + decoder.end());
    for (const code of expected)
      check(seen.get(code)?.size === countrySet.size);
    return { entries, release, sha256: hash.digest("hex") };
  } finally {
    inflater.destroy();
  }
}

export async function downloadArchive(send, now) {
  const url =
    "https://databankfiles.worldbank.org/public/ddpext_download/WDI_CSV.zip";
  const options = { redirect: "error", signal: AbortSignal.timeout(900000) };
  const r = await send(url, options);
  if (!r.ok) throw Error("WDI archive unavailable");
  const stamp = Date.parse(r.headers.get("last-modified"));
  check(stamp >= Date.parse(source.modified) && stamp <= now + 300000);
  const modified = r.headers.get("last-modified"),
    etag = r.headers.get("etag"),
    length = Number(r.headers.get("content-length"));
  check(r.status === 200 && length <= 450000000);
  async function* bytes() {
    let res = r,
      offset = 0;
    for (let attempt = 0; ; attempt++) {
      try {
        for await (const part of res.body) {
          offset += part.length;
          yield part;
        }
        if (!length || offset === length) return;
      } catch (e) {
        if (options.signal.aborted || !length) throw e;
      }
      check(attempt < 4 && offset > 0 && offset < length && !!etag);
      res = await send(url, {
        ...options,
        headers: { Range: "bytes=" + offset + "-", "If-Range": modified },
      });
      check(
        res.status === 206 &&
          res.headers.get("content-range") ===
            "bytes " + offset + "-" + (length - 1) + "/" + length &&
          res.headers.get("etag") === etag &&
          res.headers.get("last-modified") === modified,
      );
    }
  }
  const archive = await parseArchive(
    bytes(),
    new Date(stamp).toISOString().slice(0, 10),
  );
  if (stamp === Date.parse(source.modified))
    check(archive.sha256 === source.sha256);
  return archive;
}

// A single transfer is shared by all WDI jobs. Never hold an Appwrite lease or block heartbeats while downloading.
export function bulkCache(download = downloadArchive) {
  let pending,
    archive,
    next = 0,
    failures = 0;
  return {
    get pending() {
      return pending;
    },
    get failed() {
      return failures > 0;
    },
    get archive() {
      return archive;
    },
    get next() {
      return next;
    },
    start(send, now) {
      if (pending || now < next) return;
      pending = download(send, now)
        .then((result) => {
          if (archive && archive.release > result.release)
            throw Error("WDI archive regression");
          archive = result;
          failures = 0;
          next = now + 86400000;
        })
        .catch(() => {
          failures++;
          next =
            now + Math.min(21600000, 1800000 * 2 ** Math.min(4, failures - 1));
          console.warn(
            "WDI bulk refresh failed validation or download. Keeping existing data.",
          );
        })
        .finally(() => {
          pending = null;
        });
    },
  };
}
