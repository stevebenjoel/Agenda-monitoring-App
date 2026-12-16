import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../research/engine.mjs";
import { normalize, samples } from "../research/discovery.mjs";
const [directory, ledger, field] = samples;
const bulletin = {
  ...ledger,
  url: "https://sample.example/update",
  title: "Sample ledger",
  references: [],
};
const reason = "Local test decision";
function workspace(options = {}) {
  const store = openStore(":memory:", options);
  store.discover();
  return store;
}
test("one-hop source discovery, permission gates, debouncing and graph integrity", () => {
  const s = workspace();
  const { view, command } = s.intelligence;
  assert.deepEqual(
    view().sources.map((x) => x.url),
    [directory.url, ledger.url],
  );
  assert.equal(view().institutions.length, 6);
  assert.equal(view().versions.length, 1);
  assert.equal(view().sources[1].via, directory.url);
  assert.throws(() => command({ op: "allow", id: ledger.url }));
  command({ op: "allow", id: ledger.url, reason });
  assert.equal(view().sources.at(-1).url, field.url);
  assert.equal(view().projects.length, 6);
  assert.equal(s.all().length, 7);
  command({ op: "scan" });
  command({ op: "scan" });
  assert.equal(s.all().length, 7);
  const v = view();
  assert.equal(v.institutions.length, 7);
  for (const e of v.edges) {
    assert.ok(
      v.nodes.some((n) => n.id === e.from) &&
        v.nodes.some((n) => n.id === e.to),
    );
    assert.ok(v.versions.find((d) => d.hash === e.hash)?.entries[e.row - 1]);
  }
  assert.ok(v.edges.some((e) => e.relation === "Finances"));
  assert.ok(
    !v.edges.some((e) => e.relation === "Maps to" && e.from.startsWith("org:")),
  );
  command({ op: "block", id: ledger.url, reason });
  assert.equal(view().institutions.length, 6);
  assert.equal(view().versions.length, 1);
  assert.ok(!view().edges.some((e) => e.relation === "Finances"));
  command({ op: "allow", id: ledger.url, reason });
  assert.equal(s.all().length, 7);
});
test("same-name leads stay separate, reasoned merge and undo preserve role provenance", () => {
  const { view, command } = workspace().intelligence;
  command({ op: "allow", id: ledger.url, reason });
  const id = "org:NGA:ORG-1",
    other = "org:NGA:ORG-7";
  assert.deepEqual(view().institutions[0].matches, [other]);
  assert.throws(() =>
    command({ op: "merge", id, other: "org:GHA:ORG-3", reason }),
  );
  command({ op: "merge", id, other, reason });
  assert.equal(view().institutions.length, 6);
  assert.ok(
    view().edges.some((e) => e.from === id && e.relation === "Finances"),
  );
  command({ op: "undo", id, other, reason });
  assert.equal(view().institutions.length, 7);
  assert.ok(
    view().edges.some((e) => e.from === other && e.relation === "Finances"),
  );
  command({ op: "allow", id: field.url, reason });
  command({ op: "review", id, reason });
  assert.equal(view().institutions[0].status, "Identity reviewed");
  assert.ok(view().institutions[0].aliases.includes("Riverlight Networks"));
  assert.equal(view().projects[0].conflict, true);
  assert.equal(view().projects.length, 6);
});
test("scheduled scans recover after restart, persist pause, preserve revisions and quarantine invalid input", async () => {
  let now = 10000,
    feed = [bulletin];
  const options = { clock: () => now, feed: () => feed };
  const file = join(mkdtempSync(join(tmpdir(), "discovery-")), "test.sqlite");
  let s = openStore(file, options);
  s.discover();
  s.intelligence.command({ op: "allow", id: bulletin.url, reason });
  s.intelligence.command({ op: "pause" });
  s.close();
  s = openStore(file, options);
  now += 4000000;
  feed = [
    {
      ...bulletin,
      published: "2026-12-01",
      entries: [{ ...bulletin.entries[0], stage: "Cancelled" }],
    },
  ];
  await s.tick();
  assert.equal(s.intelligence.view().versions.length, 2);
  s.intelligence.command({ op: "resume" });
  assert.equal(s.intelligence.view().versions.length, 3);
  assert.equal(
    s.intelligence.view().versions[1].entries[0].stage,
    "Implementation",
  );
  now += 4000000;
  feed = [{ ...bulletin, references: ["http://127.0.0.1"] }];
  await s.tick();
  assert.equal(s.intelligence.view().failures, 1);
  assert.equal(s.intelligence.view().versions.length, 3);
  feed = [bulletin];
  now += 61000;
  await s.tick();
  assert.equal(s.intelligence.view().failures, 0);
  assert.equal(
    s.intelligence.view().sources.find((x) => x.url === bulletin.url).error,
    "Older or undated revision held",
  );
  s.close();
});
test("manual staging is synthetic, bounded, canonical and blocked until allowed", () => {
  const { view, command } = workspace().intelligence;
  for (const url of [
    "http://outside.example/feed",
    "https://real.com/feed",
    "file:///data",
    "https://a:b@host.example/foo",
  ])
    assert.throws(() => normalize({ ...bulletin, url }));
  assert.throws(() =>
    normalize({ ...bulletin, entries: Array(21).fill(bulletin.entries[0]) }),
  );
  assert.throws(() => command({ op: "import", document: directory }));
  command({
    op: "import",
    document: { ...bulletin, url: bulletin.url + "/#part" },
  });
  assert.equal(view().sources.at(-1).url, bulletin.url);
  assert.equal(view().versions.length, 1);
  assert.throws(() => command({ op: "import", document: bulletin }));
  command({ op: "allow", id: bulletin.url, reason });
  assert.equal(view().versions.length, 2);
});
