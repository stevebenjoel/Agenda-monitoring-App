import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import entries from "../src/help.json" with { type: "json" };

const read = (path) => readFileSync(path, "utf8");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
export function validateHelp(items, portal) {
  assert(items.length, "Empty help centre");
  const ids = new Set(),
    questions = new Set();
  for (const e of items) {
    assert.match(e.id, /^[a-z][a-z0-9-]*$/);
    assert(!ids.has(e.id), "Duplicate help topic " + e.id);
    ids.add(e.id);
    assert.match(e.path, /^\/(?:[a-z-]+(?:\/[a-z-]+)*)?$/);
    for (const key of ["category", "title", "question", "answer"]) {
      assert(
        typeof e[key] === "string" && e[key].trim(),
        e.id + " needs " + key,
      );
    }
    assert(
      e.question.endsWith("?") && !questions.has(e.question),
      "Missing or repeated question for " + e.id,
    );
    questions.add(e.question);
    assert(
      Array.isArray(e.steps) &&
        e.steps.length >= 2 &&
        e.steps.every((step) => typeof step === "string" && step.trim()),
      e.id + " needs guide steps",
    );
  }
  const nav = portal.match(/const nav = \[([\s\S]*?)\];/)?.[1];
  assert(nav, "Cannot find the main navigation");
  const routes = [...nav.matchAll(/\["(\/[^"]*)",/g)].map((match) => match[1]);
  assert(routes.length, "No navigation routes checked");
  for (const path of routes) {
    if (!["/faq", "/documentation"].includes(path))
      assert(
        items.some((e) => e.path === path),
        "Missing FAQ and documentation for " + path,
      );
  }
}

export function checkChanges(previous, current, files, commits) {
  const code = files.filter(
    (path) =>
      /^(?:src|apps|packages|backend|research|data)\//.test(path) && path !== "src/help.json",
  );
  if (!code.length) return;
  const before = new Map(previous.map((e) => [e.id, e]));
  const paired = current.some((e) => {
    const old = before.get(e.id);
    return (
      !old ||
      ((old.question !== e.question || old.answer !== e.answer) &&
        JSON.stringify(old.steps) !== JSON.stringify(e.steps))
    );
  });
  if (paired) return;
  const maintenance =
    commits.length &&
    commits.every((message) => /^Docs-impact: none — \S.{9,}$/m.test(message));
  assert(
    maintenance,
    "Feature changes need both an FAQ answer and guide steps in src/help.json. See AGENTS.md for maintenance-only changes.",
  );
}
if (import.meta.main) {
  validateHelp(entries, read("packages/shared/src/Portal.tsx"));
  const base = process.argv[2];
  if (base) {
    assert.match(base, /^[0-9a-f]{40}$/);
    const files = git(
      "diff",
      "--name-only",
      "--no-renames",
      base,
      "HEAD",
    ).split("\n");
    const previous = git("ls-tree", "--name-only", base, "src/help.json")
      ? JSON.parse(git("show", base + ":src/help.json"))
      : [];
    const commits = git(
      "log",
      "--no-merges",
      "--format=%B%x00",
      base + "..HEAD",
      "--",
      "src",
      "research",
      "backend",
      "data",
    )
      .split("\0")
      .map((s) => s.trim())
      .filter(Boolean);
    checkChanges(previous, entries, files, commits);
  }
  console.log(entries.length + " paired FAQ answers and guides verified.");
}
