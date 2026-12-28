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
const sourceRoot = "docs/specifications/Agenda_2063_Monitor_";
export function strategicCoverage(
  entries,
  text = readFileSync("docs/STRATEGIC_TRACEABILITY.md", "utf8"),
) {
  const original = readFileSync(
    sourceRoot + "Recommended_Strategic_Direction_Codex_Prompt.md",
    "utf8",
  ).replaceAll("\r", "");
  assert.equal(
    hash(original),
    "4b16c8cb364ca881e935ba9dd9c91831b87e0b674b535dec78fddf31439206d3",
    "Strategic addendum changed",
  );
  const lines = original.trimEnd().split("\n");
  const scopes = new Set(),
    coverage = [];
  let next = 1;
  for (const line of text.split(/\r?\n/)) {
    if (
      !line.startsWith("|") ||
      line.startsWith("|Scope|") ||
      line.startsWith("|---")
    )
      continue;
    const [, topic, range, anchors, phase, test, gap] = line.split("|");
    const [start, end] = range.split("–").map(Number);
    assert.equal(start, next, "Addendum gap at " + topic);
    next = (end ?? start) + 1;
    assert(next > start && gap.trim() && !scopes.has(topic));
    scopes.add(topic);
    assert.match(phase, /^(4[7-9]|5[0-7])(–5[0-7])?$/);
    for (const id of anchors.split(", "))
      assert(
        entries.some(([k]) => k === id),
        "Missing master ID " + id,
      );
    if (topic.startsWith("SD-"))
      assert(lines[start - 1].startsWith("| " + topic + " |"));
    assert.match(test, /^[\w.-]+\.mjs$/);
    assert(existsSync("tests/" + test));
    coverage.push({ topic, range, anchors, phase, test, gap });
  }
  assert.equal(next, lines.length + 1);
  for (let i = 1; i <= 10; i++)
    assert(scopes.has("SD-" + String(i).padStart(2, "0")));
  return coverage;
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
    191,
    "Local feature count changed. Review feature IDs.",
  );
  for (const id of [
    "EXPAND-4913",
    "EXCLUDE-4913",
    "HOLD-4913",
    "LANG-4913",
    "FAMILIES-4913",
    "BRIEF-4913",
    "YIELD-4913",
    "GUARDS-4913",
    "ARCHIVE-4912",
    "CONTINUOUS-4912",
    "DIRECTORY-4912",
    "WORKS-4912",
    "OFFICIAL-4912",
    "CLAIMS-4912",
    "COMPARE-4912",
    "PRODUCTIVITY-4912",
    "TERMS-4911",
    "EXCEPT-4911",
    "SOURCES-4911",
    "META-4911",
    "NOTES-4911",
    "FIVE-4911",
    "DECL-4910",
    "LINK-4910",
    "DEDUP-4910",
    "HOLDS-4910",
    "LEADS-4910",
    "GUIDE-4910",
    "VALID-499",
    "SIMILAR-499",
    "NAMES-499",
    "COMPACT-499",
    "TOKENS-499",
    "DELTA-499",
    "SIMULATE-499",
    "BENCH-499",
    "LOCAL-498",
    "REUSE-498",
    "COPIES-498",
    "SELECT-498",
    "ORIGINAL-498",
    "DEPLOY-498",
    "COST-497",
    "TAGS-497",
    "HISTORY-497",
    "SWITCH-497",
    "QUEUE-497",
    "TRIP-497",
    "YIELD-497",
    "SEARCH-497",
    "ECON-497",
    "BILL-497",
  ])
    assert(local.includes(id));
  for (const feature of ["PACE", "LIMIT", "OPEN", "RIGHTS", "QUALITY", "GATE"])
    assert(
      local.includes(feature + "-496"),
      "Missing Phase 49.6 coverage for " + feature,
    );
  compareSource(
    source ??
      readFileSync(
        sourceRoot + "Master_Codex_Implementation_Specification.md",
        "utf8",
      ),
    entries,
  );
  const supplement = strategicCoverage(entries);
  return {
    features: local.length,
    requirements: entries.length,
    states,
    source: "original handoff",
    strategicModules: 10,
    supplement,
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
  const { checks, supplement, ...summary } = result;
  console.log(summary);
}
