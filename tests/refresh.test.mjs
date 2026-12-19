import test from "node:test";
import assert from "node:assert/strict";
import { crc32, deflateRawSync } from "node:zlib";
import metrics from "../data/indicators.json" with { type: "json" };
import {
  downloadArchive,
  parseArchive,
  bulkCache,
} from "../backend/wdi-bulk.mjs";
import { registryTick, registry } from "../backend/registry.mjs";
import { fixture } from "./hosted-fixture.mjs";
import { wdiCodes } from "../data/observations.mjs";
const code = "SP.POP.TOTL",
  release = "2026-12-20";
function zip(countries, series = [code]) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(0x04034b50);
  header.writeUInt16LE(8, 6);
  header.writeUInt16LE(8, 8);
  header.writeUInt16LE(10, 26);
  header.write("WDICSV.csv", 30);
  const csv = Buffer.from(
    [
      "a,b,c,d," + Array.from({ length: 41 }, (_, i) => 1960 + i).join(","),
      ...series.flatMap((code) =>
        countries.map(
          (c) =>
            '"name","' +
            c +
            '","pop","' +
            code +
            '",' +
            ",".repeat(40) +
            '"0",',
        ),
      ),
    ].join("\r\n"),
  );
  const data = deflateRawSync(csv),
    tail = Buffer.alloc(16);
  tail.writeUInt32LE(0x08074b50);
  tail.writeUInt32LE(crc32(csv), 4);
  tail.writeUInt32LE(data.length, 8);
  tail.writeUInt32LE(csv.length, 12);
  return Buffer.concat([header, data, tail]);
}
test("archive recovery resumes a matching byte range and refuses changed versions", async () => {
  const data = zip(
    wdiCodes,
    metrics.filter((m) => m.provider === "WDI").map((m) => m.code),
  );
  const now = Date.parse(release),
    headers = {
      "last-modified": new Date(now).toUTCString(),
      etag: "original",
    };
  const send = (etag) => async (url, options) => {
    if (!options.headers)
      return new Response(data.subarray(0, 100), {
        headers: { ...headers, "content-length": String(data.length) },
      });
    assert.equal(options.headers.Range, "bytes=100-");
    assert.equal(options.headers["If-Range"], headers["last-modified"]);
    return new Response(data.subarray(100), {
      status: 206,
      headers: {
        ...headers,
        etag,
        "content-range": "bytes 100-" + (data.length - 1) + "/" + data.length,
      },
    });
  };
  const archive = await downloadArchive(send("original"), now);
  assert.equal(archive.entries.size, 819);
  await assert.rejects(downloadArchive(send("changed"), now), /Invalid WDI/);
});
test("streaming archive checks split descriptors, zero observations, CRC, completeness and duplicate geographies", async () => {
  const b = zip(wdiCodes);
  const read = (bytes) =>
    parseArchive(
      Array.from(bytes, (n) => Buffer.from([n])),
      release,
      [code],
    );
  const archive = await read(b);
  assert.equal(archive.entries.get(code).values.NGA[2000], 0);
  await assert.rejects(read(b.subarray(0, -1)));
  b[b.length - 12] ^= 1;
  await assert.rejects(read(b));
  await assert.rejects(read(zip(wdiCodes.slice(1))));
  await assert.rejects(read(zip([...wdiCodes, "NGA"])));
});
test("one archive recovers failed jobs early, keeps normal scheduling and never rolls back to an older release", async () => {
  const f = fixture();
  let downloads = 0;
  const archive = await parseArchive([zip(wdiCodes)], release, [code]);
  const bulk = bulkCache(async () => {
    downloads++;
    return archive;
  });
  const cfg = { bulk, next: 0, hours: 168, queue: [{ code, provider: "WDI" }] };
  const tick = () =>
    registryTick(
      f.db,
      cfg,
      async () => new Response("", { status: 502 }),
      f.clock,
    );
  await tick();
  await bulk.pending;
  const previous = await registry(f.db, code);
  assert.equal(previous.state, "Retry");
  assert.equal(previous.attempts, 1);
  assert(previous.nextRetry);
  f.advance(16000);
  await tick();
  const data = await registry(f.db, code);
  assert.equal(data.method, "WDI bulk");
  assert.equal(data.release, release);
  assert.equal(data.state, "Current");
  assert.equal(downloads, 1);
  f.advance(168 * 3600000);
  const old = await parseArchive([zip(wdiCodes)], "2026-12-19", [code]);
  cfg.bulk = bulkCache(async () => old);
  cfg.bulk.start(null, f.clock());
  await cfg.bulk.pending;
  await tick();
  const saved = await registry(f.db, code);
  assert.equal(saved.release, release);
  assert.equal(saved.state, "Retry");
});
test("transfer is single flight, has bounded cooldown, and leaves UN work runnable", async () => {
  let finish,
    n = 0;
  const bulk = bulkCache(
    () =>
      new Promise((_, reject) => {
        finish = reject;
        n++;
      }),
  );
  bulk.start(null, 0);
  bulk.start(null, 1);
  assert.equal(n, 1);
  const f = fixture();
  const config = {
    queue: [
      { code, provider: "WDI" },
      { code: "SG_NHR_CMPLNC", provider: "UN" },
    ],
    bulk,
    next: 0,
    hours: 168,
  };
  await registryTick(
    f.db,
    config,
    async () =>
      Response.json({
        pageNumber: 1,
        totalPages: 1,
        totalElements: 0,
        data: [],
      }),
    f.clock,
  );
  assert.equal(
    (await f.db.get("indicatorJobs", "SG_NHR_CMPLNC")).state,
    "No observations",
  );
  assert.equal(await f.db.get("indicatorJobs", code), undefined);
  finish(Error("outage"));
  await bulk.pending;
  bulk.start(null, 10);
  assert.equal(n, 1);
});
