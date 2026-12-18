import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  readFileSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  statSync,
} from "node:fs";
import { dirname } from "node:path";
const hash = (x) => createHash("sha256").update(x).digest("hex");
export const matrix = readFileSync("docs/REQUIREMENTS_TRACEABILITY.md", "utf8");
const baseline =
  "7d46196f98821f08225a65dbc84e35a321f8729efecbdec748ed57b66d55f946";
export function compareSource(text, entries) {
  const normalized = text.replaceAll("\r", "");
  const source = [];
  let section = 0,
    fenced = false;
  normalized.split("\n").forEach((line, i) => {
    const h = /^## (\d+)\./.exec(line);
    if (h) {
      section = Number(h[1]);
      return;
    }
    if (!section) return;
    if (line.startsWith("```")) {
      fenced = !fenced;
      return;
    }
    if (
      fenced ||
      !line.trim() ||
      line.startsWith("### ") ||
      line.startsWith("**END OF MASTER")
    )
      return;
    const value = line.trim().replace(/^- /, "").replaceAll("**", "");
    source.push([
      "S" + section + "-L" + (i + 1),
      value.length > 145 ? value.slice(0, 145) + "…" : value,
    ]);
  });
  assert.equal(source.length, entries.length, "Source coverage count");
  source.forEach(([id, title], i) =>
    assert.deepEqual(entries[i], [id, title], "Source drift at " + id),
  );
  assert.equal(
    hash(normalized),
    "c9f0dc4c232dabb3e87937295288887449d104fc99f42bfcde0766c711cb9447",
    "Full handoff changed, including non-excerpted content",
  );
}
function files(field, id, dir = "") {
  const paths = [];
  for (const [raw] of field.matchAll(
    /(?:[\w.\/-]+\.(?:mjs|tsx?|css|md|yml|json)\b|Dockerfile)/g,
  )) {
    assert(!raw.includes("..") && !raw.startsWith("/"), "Non-project path");
    const name = raw.includes("/") || !dir ? raw : dir + "/" + raw;
    assert(
      existsSync(name) && statSync(name).isFile(),
      id + " missing " + name,
    );
    if (raw.includes("/")) dir = dirname(raw);
    paths.push(name);
  }
  return paths;
}
export function verify(text, source) {
  const ids = new Set(),
    local = [],
    entries = [],
    states = {},
    checks = [];
  let section = 0;
  for (const line of text.split(/\r?\n/)) {
    const h = /^## (\d+)\./.exec(line);
    if (h) section = Number(h[1]);
    if (
      !line.startsWith("|") ||
      line.startsWith("|ID|") ||
      line.startsWith("|---")
    )
      continue;
    const parts = line.split("|");
    assert.equal(parts.length, 6, "Malformed matrix row");
    const [, id, scope, state, evidence] = parts;
    assert(!ids.has(id), "Duplicate ID " + id);
    ids.add(id);
    assert(
      scope.trim() && state.trim() && evidence.trim(),
      "Incomplete row " + id,
    );
    if (!section) {
      assert(/^[A-Z]+-\d+$/.test(id), "Invalid local ID " + id);
      if (id !== "ARD-09") {
        assert(files(state, id).length, id + " missing implementation");
        const tests = files(evidence.split(" — ")[0], id, "tests");
        if (id !== "APP-04")
          assert(
            tests.some((t) => t.startsWith("tests/")),
            id + " missing test",
          );
      } else assert.equal(state, "Blocked");
      local.push(id);
    } else {
      assert(
        id.startsWith("S" + section + "-L"),
        "Unexpected section for " + id,
      );
      const match =
        /^(Planned|In progress|Verified|Blocked)(?: \(([A-Z0-9, -]+)\))?$/.exec(
          state,
        );
      assert(match, "Invalid status " + id);
      for (const link of match[2]?.split(", ") ?? [])
        assert(local.includes(link), "Unknown feature " + link);
      const paths = files(evidence, id, "tests");
      if (section === 21 || match[1] === "Verified") {
        assert(
          paths.length && paths.every((p) => p.startsWith("tests/")),
          id + " missing linked test",
        );
        checks.push({ id, tests: paths });
      }
      entries.push([id, scope]);
      states[match[1]] = (states[match[1]] || 0) + 1;
    }
  }
  assert.equal(
    hash(JSON.stringify(entries)),
    baseline,
    "Specification IDs or excerpts changed",
  );
  assert.equal(
    local.length,
    91,
    "Local feature count changed. Review feature IDs.",
  );
  if (source !== undefined) compareSource(source, entries);
  return {
    features: local.length,
    requirements: entries.length,
    states,
    source: source === undefined ? "pinned baseline" : "original handoff",
    checks,
  };
}
if (import.meta.main) {
  const result = verify(
    matrix,
    process.argv[2] ? readFileSync(process.argv[2], "utf8") : undefined,
  );
  mkdirSync(".local", { recursive: true });
  writeFileSync(".local/traceability.json", JSON.stringify(result, null, 2));
  const { checks, ...summary } = result;
  console.log(summary);
}
