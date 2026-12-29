import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import entries from "../src/help.json" with { type: "json" };
import { validateHelp, checkChanges } from "./help-check.mjs";

const portal = readFileSync("packages/shared/src/Portal.tsx", "utf8");
test("every help topic has a question, an answer, guide steps and a stable local link", () => {
  validateHelp(entries, portal);
  const first = entries[0];
  for (const patch of [
    { answer: "" },
    { question: "" },
    { steps: [] },
    { path: "//external.example" },
  ]) {
    assert.throws(() =>
      validateHelp([{ ...first, ...patch }, ...entries.slice(1)], portal),
    );
  }
  assert.throws(() => validateHelp([...entries, first], portal));
  assert.throws(
    () =>
      validateHelp(
        entries,
        portal.replace("const nav = [", 'const nav = [["/new-feature","New"],'),
      ),
    /Missing FAQ/,
  );
});
test("feature changes require paired updates to the same topic", () => {
  const files = ["packages/shared/src/Portal.tsx"],
    feature = ["Add feature"];
  const revised = structuredClone(entries);
  assert.throws(() => checkChanges(entries, revised, files, feature));
  revised[0].answer += " New detail.";
  revised[1].steps.push("Unrelated instruction.");
  assert.throws(() => checkChanges(entries, revised, files, feature));
  revised[0].steps.push("New instruction.");
  checkChanges(entries, revised, files, feature);
  checkChanges(entries.slice(1), entries, files, feature);
  checkChanges(entries, entries, ["tests/help.test.mjs"], feature);
  const maintenance = "Docs-impact: none — internal formatting only";
  checkChanges(entries, entries, files, [maintenance]);
  assert.throws(() =>
    checkChanges(entries, entries, files, [maintenance, ...feature]),
  );
});
