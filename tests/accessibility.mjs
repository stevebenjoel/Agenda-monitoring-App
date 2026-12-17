import axe from "axe-core";
import { writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

export function accessibility(suite) {
  const scans = [];
  return {
    async check(page, name) {
      const original = page.viewportSize();
      await page.evaluate(axe.source);
      const scan = () =>
        page.evaluate(async () => {
          const { violations, incomplete, passes } = await window.axe.run(
            document,
            {
              runOnly: {
                type: "tag",
                values: [
                  "wcag2a",
                  "wcag2aa",
                  "wcag21a",
                  "wcag21aa",
                  "wcag22aa",
                ],
              },
              resultTypes: ["violations", "incomplete"],
            },
          );
          return {
            violations: violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              help: v.help,
              nodes: v.nodes.map((n) => ({
                target: n.target,
                reason: n.failureSummary,
              })),
            })),
            manual: incomplete.map((v) => ({
              rule: v.id,
              targets: v.nodes.map((n) => n.target),
            })),
            passes: passes.length,
          };
        });
      const widths = {},
        results = [];
      for (const width of [320, 360, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        widths[width] = await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          );
          if (document.documentElement.scrollWidth <= innerWidth + 1) return [];
          return [
            "width:" + document.documentElement.scrollWidth,
            ...[...document.querySelectorAll("body *")]
              .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
              .slice(0, 6)
              .map((el) => el.tagName + "." + el.getAttribute("class")),
          ];
        });
        if (width === 360 || width === 1280) {
          const result = await scan();
          assert.ok(result.passes > 0, "No applicable checks on " + name);
          results.push({ width, ...result });
        }
      }
      await page.setViewportSize(original);
      scans.push({ name, widths, results });
      await mkdir(".local", { recursive: true });
      await writeFile(
        ".local/" + suite + "-a11y.json",
        JSON.stringify(scans, null, 2),
      );
    },
    finish(expected) {
      assert.equal(new Set(scans.map((s) => s.name)).size, expected);
      const failures = scans.flatMap((s) => [
        ...s.results.flatMap((r) =>
          r.violations.map(
            (v) => s.name + " " + r.width + " " + v.id + " " + v.nodes.length,
          ),
        ),
        ...Object.entries(s.widths)
          .filter(([, v]) => v.length)
          .map(([w]) => s.name + " overflow " + w),
      ]);
      console.log(
        suite,
        scans.length * 2,
        "accessibility scans,",
        scans.length * 4,
        "viewport checks",
        failures.join(", "),
      );
      assert.ok(
        scans.length && failures.length === 0,
        "See .local/" + suite + "-a11y.json",
      );
    },
  };
}
