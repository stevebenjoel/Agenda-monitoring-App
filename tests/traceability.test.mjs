import { test } from "node:test";
import assert from "node:assert/strict";
import { matrix, verify } from "./traceability.mjs";
test("traceability checks all baseline excerpts, unique IDs and existing evidence", () => {
  const r = verify(matrix);
  assert.equal(r.requirements, 215);
  assert.equal(r.checks.length, 15);
  assert.equal(r.features, 78);
});
test("traceability rejects missing or duplicate rows, invented links and altered handoff", () => {
  for (const damaged of [
    matrix.replace("|IMP-07|", "|IMP-04|"),
    matrix.replace(/\|S21-L348\|[^\n]+/, ""),
    matrix.replace("tests/research.test.mjs", "tests/absent.test.mjs"),
    matrix.replace("research/catalog.mjs", "research/absent.mjs"),
    matrix.replace("(QA-21)", "(BAD-99)"),
    matrix.replace("S1-L22|Build", "S1-L22|Changed"),
    matrix.replace("Planned|", "Passed|"),
  ])
    assert.throws(() => verify(damaged));
  assert.throws(() => verify(matrix, "## 1. Incomplete handoff"));
});
