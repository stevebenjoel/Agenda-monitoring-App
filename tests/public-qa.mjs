import { chromium } from "playwright-core";
import { once } from "node:events";
import { server } from "../backend/server.mjs";
import { accessibility } from "./accessibility.mjs";
import assert from "node:assert/strict";
const http = server(null);
http.listen(0, "127.0.0.1");
await once(http, "listening");
const base = "http://127.0.0.1:" + http.address().port;
const audit = accessibility("public");
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  const health = await fetch(base + "/health");
  assert.equal((await health.json()).indicatorCount, 827);
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    reducedMotion: "reduce",
    hasTouch: true,
  });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.getByText("Continental indicators").waitFor();
  await page.keyboard.press("Tab");
  assert.equal(
    await page.locator(":focus").innerText(),
    "Skip to main content",
  );
  await page.keyboard.press("Enter");
  await page.locator("main:focus").waitFor();
  const menu = page.getByRole("button", { name: "Toggle menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  assert.equal(await menu.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").innerText(), "Overview");
  await page.keyboard.press("Escape");
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  assert.equal(
    await menu.evaluate((el) => el === document.activeElement),
    true,
  );
  await menu.tap();
  await menu.tap();
  await page
    .getByRole("navigation", { name: "Main" })
    .waitFor({ state: "hidden" });
  await menu.tap();
  await page.getByRole("navigation", { name: "Main" }).waitFor();
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Indicators", exact: true })
    .waitFor();
  await audit.check(page, "mobile-menu");
  await page.goto(base);
  await page.getByText("Continental indicators").waitFor();
  const logos = page.locator("a.wordmark img");
  assert.equal(await logos.count(), 2);
  for (const logo of await logos.all()) {
    await logo.evaluate((image) => image.decode());
    assert.equal(await logo.getAttribute("alt"), "Agenda 2063 Monitor");
    assert.equal(
      await logo.evaluate((image) => image.closest("a").pathname),
      "/",
    );
  }
  const icon = await page.locator('link[rel="icon"]').getAttribute("href");
  assert.equal(
    (await fetch(new URL(icon, base))).headers.get("content-type"),
    "image/png",
  );
  await audit.check(page, "home");
  await page.screenshot({ path: ".local/qa-home.png", fullPage: true });
  const directory = page.locator(".directory");
  await directory.getByText("1–9 of 827 indicators").waitFor();
  await directory.getByText("Next", { exact: true }).click();
  await directory.getByText("10–18 of 827 indicators").waitFor();
  await directory.getByLabel("Find an indicator").fill("SP.POP.TOTL");
  await directory.getByRole("link", { name: /Population, total/ }).click();
  await page.locator(".registry tbody").waitFor();
  assert.equal(
    await page.locator(".registry .wide select option").count(),
    827,
  );
  assert.equal(
    await page.locator(".registry .wide select").inputValue(),
    "SP.POP.TOTL",
  );
  for (const [route, selector] of [
    ["faq", ".helpEntry"],
    ["documentation", ".helpEntry"],
    ["interpret", ".answerPanel"],
    ["countries", ".continent"],
    ["countries/NGA", ".trend"],
    ["compare", ".atlas"],
    ["opportunities", ".statTable"],
    ["rankings?series=SH.DYN.MORT&year=2020", ".statTable"],
    ["framework", "main h1"],
    ["institutions", "text=The public directory is temporarily unavailable."],
    [
      "institutions/riverlight-networks",
      "text=The public directory is temporarily unavailable.",
    ],
    ["projects", "text=The public directory is temporarily unavailable."],
    ["library", "text=No editions have been released yet."],
    ["intelligence", ".researchPage"],
    ["ask", "textarea"],
    ["account", "text=Account services offline"],
    ["accessibility", "main h1"],
  ]) {
    await page.goto(base + "/" + route);
    await page.locator(selector).first().waitFor();
    await page.locator("main h1").first().waitFor();
    assert.equal(await page.locator("main").count(), 1);
    if (route === "compare" || route === "intelligence") {
      const panel = page.locator(
        route === "compare" ? ".atlas" : ".researchPage",
      );
      const picker = panel.getByRole("combobox", {
        name: "Indicator",
        exact: true,
      });
      await picker.selectOption("SP.POP.TOTL");
      assert.equal(await picker.locator("option").count(), 827);
      await panel
        .getByRole("heading", { name: "Population, total", exact: true })
        .waitFor();
      await panel
        .getByRole("region", { name: "Indicator comparison table" })
        .waitFor();
      if (route === "compare") {
        const download = page.waitForEvent("download");
        await panel.getByText("CSV", { exact: true }).click();
        assert.match((await download).suggestedFilename(), /SP.POP.TOTL/);
      }
    }
    if (route === "faq" || route === "documentation") {
      const help = page.locator(".helpCenter");
      const total = await help.locator("details").count();
      assert.ok(total >= 27);
      await help.getByRole("button", { name: /Data & maps/ }).click();
      assert.ok((await help.locator("details").count()) < total);
      const search = help.getByLabel("Search help");
      await search.fill("xyz-no-guide");
      await help.getByText(/Try a shorter term/).waitFor();
      await search.fill("SP.POP.TOTL");
      await help.locator("details[open]").waitFor();
      await help.getByText("Show all topics").click();
      assert.equal(await help.locator("details").count(), total);
      await help.locator("summary").first().press("Enter");
      await help.locator("details[open]").first().waitFor();
    }
    await audit.check(page, route);
    if (route === "faq") {
      await page.locator(".helpLinks a").first().click();
      await page.waitForURL(base + "/documentation?topic=overview");
      await page.locator(".helpEntry[open] ol").waitFor();
      await page.getByText("Related FAQ").click();
      await page.waitForURL(base + "/faq?topic=overview");
      await page.locator(".helpEntry[open] p").waitFor();
    }
    if (route.startsWith("rankings")) {
      const atlas = page.locator(".statAtlas");
      assert.equal(
        await atlas.getByLabel("Ranking order").inputValue(),
        "lower",
      );
      assert.equal(await atlas.locator("tbody tr").count(), 55);
      await atlas.getByText("Development gaps", { exact: true }).click();
      await atlas.getByLabel("Gap benchmark").selectOption("custom");
      await atlas.getByLabel("Scenario target").fill("0");
      await atlas.locator("tbody button").first().click();
      await atlas.locator(".continent").waitFor();
      await atlas
        .getByLabel("Indicator", { exact: true })
        .selectOption("NY.GDP.MKTP.CN");
      await atlas.getByText(/National currencies differ/).waitFor();
      await atlas
        .getByLabel("Indicator", { exact: true })
        .selectOption("VC_DTH_TOTR");
      await atlas.getByLabel("Choose country").selectOption("ESH");
      await atlas.getByText("Unranked", { exact: true }).waitFor();
      await atlas
        .getByLabel("Indicator", { exact: true })
        .selectOption("SP.POP.TOTL");
      await atlas.getByLabel("Choose country").selectOption("NGA");
      await atlas.locator(".trend").waitFor();
      await atlas.getByText("Continental rankings", { exact: true }).click();
      await atlas.getByText(/Descriptive only\. This indicator/).waitFor();
      const download = page.waitForEvent("download");
      await atlas.getByText("Download CSV").click();
      assert.match((await download).suggestedFilename(), /SP.POP.TOTL/);
    }
    if (route === "countries") {
      const atlas = page.locator(".statAtlas");
      await atlas.locator('[data-country="KEN"]').first().click();
      const picker = atlas.getByLabel("Kenya indicator catalogue");
      await picker.waitFor();
      assert.equal(await picker.locator("option").count(), 827);
      await picker.selectOption("SP.POP.TOTL");
      await atlas.locator(".trend").waitFor();
      assert.equal(
        await atlas.getByLabel("Choose country").inputValue(),
        "KEN",
      );
      assert.equal(
        await atlas.getByLabel("Indicator", { exact: true }).inputValue(),
        "SP.POP.TOTL",
      );
      await atlas.getByText("Kenya · All 827 development indicators").waitFor();
      assert.equal(
        await atlas.locator(".countryPicker a").getAttribute("href"),
        "/indicators?country=KEN&series=SP.POP.TOTL",
      );
      const members = atlas.getByLabel("Choose country");
      const codes = await members
        .locator("option")
        .evaluateAll((options) => options.map((o) => o.value));
      assert.equal(new Set(codes).size, 55);
      for (const code of codes) {
        await members.selectOption(code);
        assert.equal(
          await atlas.locator(".countryPicker a").getAttribute("href"),
          "/indicators?country=" + code + "&series=SP.POP.TOTL",
        );
        assert.equal(
          await atlas
            .locator(".countryPicker option")
            .evaluateAll(
              (options) => new Set(options.map((o) => o.value)).size,
            ),
          827,
        );
      }
      const nigeria = page.locator('[data-country="NGA"]').first();
      await nigeria.focus();
      await page.keyboard.press("Enter");
      await page.locator('[data-country="NGA"][aria-pressed=true]').waitFor();
      await atlas.locator(".countryPicker a").click();
      await page.locator(".registry tbody").waitFor();
      assert.equal(await page.getByLabel("Member state").inputValue(), "NGA");
      assert.equal(
        await page.locator(".registry .wide select").inputValue(),
        "SP.POP.TOTL",
      );
    }
  }
  await page.goto(base + "/countries/NGA?series=EG.ELC.ACCS.ZS&year=2024");
  await page.locator(".statAtlas .interpretLink").first().click();
  await page.locator(".answerPanel").waitFor();
  const link = new URL(page.url());
  assert.match(link.searchParams.get("revision"), /^[a-f0-9]{64}$/);
  assert.equal(link.searchParams.get("year"), "2024");
  const insight = page.locator(".insight");
  await insight.locator(".lensGrid select").last().selectOption("2");
  await insight
    .getByText(/National Development Plan/)
    .first()
    .waitFor();
  await insight.locator(".lensGrid select").last().selectOption("3");
  await insight.locator(".answerPanel select").last().selectOption("GHA");
  await insight.getByText(/Nigeria − Ghana/).waitFor();
  const leaked = [];
  page.on("request", (r) => {
    if ((r.url() + (r.postData() ?? "")).includes("privateMarker"))
      leaked.push(r.url());
  });
  await insight.locator(".paste summary").click();
  await insight
    .locator("textarea")
    .fill("Nigeria 62.5% (2024) privateMarker\nGhana 91.9% (2024)");
  await insight.locator(".paste button").click();
  await insight.locator(".paste input").check();
  await insight.getByText(/− 2.*-29.4/).waitFor();
  await audit.check(page, "pasted-comparison");
  assert.deepEqual(leaked, []);
  await page.getByLabel("Viewing mode").selectOption("professional");
  await page.locator(".answerPanel").waitFor();
  assert.equal(
    await page.locator(".lensGrid select").first().inputValue(),
    "NGA",
  );
  for (const language of ["fr", "pt", "sw", "ar", "en"]) {
    await page.getByLabel("Language", { exact: true }).selectOption(language);
    await page
      .locator(".insight[lang=" + language + "] .answerPanel")
      .waitFor();
    if (language === "ar") {
      assert.equal(await insight.getAttribute("dir"), "rtl");
      await audit.check(page, "arabic-interpreter");
    }
  }
  link.searchParams.set("revision", "outdated");
  await page.goto(link.href);
  await page.getByText(/This edition has changed/).waitFor();
  await page.goto(
    base + "/interpret?series=EG.ELC.ACCS.ZS&country=ESH&year=2024",
  );
  await page
    .getByText("No observation for this year", { exact: true })
    .waitFor();
  await page.goto(base + "/framework");
  await page.locator(".register details").first().waitFor();
  assert.equal(await page.locator(".register details").count(), 827);
  await page.getByLabel("Search evidence register").fill("EG.ELC.ACCS.ZS");
  assert.equal(await page.locator(".register details").count(), 1);
  await page.getByLabel("Plan jurisdiction").selectOption("ESH");
  await page.getByText(/No reviewed plan link/).waitFor();
  for (const topic of [
    "interpret",
    "private-results",
    "citizen-view",
    "alignment-matrix",
    "visibility-audit",
    "interpret-ai",
    "original-research",
    "original-url",
    "reporting-period",
    "research-lead",
    "pilot-review",
    "publisher-rights",
    "rights-requests",
    "article-licences",
    "research-uses",
    "official-observations",
    "compare-evidence",
    "resolve-links",
    "credit-by-three",
    "licence-hints",
    "direct-discovery",
    "institution-discovery",
    "permission-history",
    "pilot-costs",
    "ai-costs",
    "charge-groups",
    "historical-costs",
    "spending-controls",
    "excerpt-quarantine",
    "quality-stops",
    "research-costs",
    "search-spend",
    "economy-mode",
    "billing-check",
    "publisher-pace",
    "supervised-preview",
    "open-leads",
    "rights-audit",
    "preview-quality",
    "pilot-authorization",
    "direct-openai",
    "openai-budget",
    "report-routing",
    "provider-switch",
    "news-receipts",
    "provider-credit",
    "ai-suspension",
    "ai-incidents",
    "ai-timeout",
    "ai-retries",
    "batch-receipts",
    "news-recovery",
    "article-declarations",
    "publisher-aliases",
    "preview-duplicates",
    "preview-holds",
    "publisher-signals",
    "historical-screening",
    "continuous-screening",
    "institutional-directory",
    "exact-publications",
    "official-connectors",
    "local-claims",
    "metadata-comparison",
    "source-opportunities",
    "archive-exclusions",
    "archive-holds",
    "local-languages",
    "source-families",
    "evidence-brief",
    "research-conversion",
    "screening-controls",
    "research-productivity",
    "publisher-coverage",
    "article-exceptions",
    "priority-sources",
    "metadata-signals",
    "evidence-notes",
    "candidate-shortlist",
    "preview-guidance",
    "validated-reuse",
    "similar-headlines",
    "local-names",
    "compact-passages",
    "output-limits",
    "article-updates",
    "cost-simulation",
    "five-benchmark",
    "local-screening",
    "draft-reuse",
    "repeat-excerpts",
    "local-priority",
    "original-screening",
    "excerpt-quarantine",
    "worker-reminder",
    "deployment-alerts",
    "news-json",
    "pilot-selection",
    "worker-build",
    "pilot-readiness",
    "worker",
    "request-data",
    "request-status",
    "account",
    "news-queue",
    "research-quality",
    "multilingual-news",
    "overview",
    "verification",
    "collection",
    "tavily-search",
    "multilingual-news",
    "research-quality",
    "news-queue",
    "refresh-audit",
    "corroboration",
    "bulletins",
    "discovery",
    "intelligence",
    "worker",
    "rankings",
    "gaps",
    "profiles",
    "exports",
    "indicators",
    "missing",
    "account",
    "billing",
  ]) {
    for (const section of ["faq", "documentation"]) {
      await page.goto(base + "/" + section + "?topic=" + topic);
      await page.locator(".helpCenter details[open]").waitFor();
      assert.equal(await page.locator(".helpCenter details").count(), 1);
    }
  }
  assert.deepEqual(errors, []);
  audit.finish(21);
} finally {
  await browser?.close();
  http.close();
  http.closeAllConnections();
}
