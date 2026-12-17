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
  await audit.check(page, "mobile-menu");
  await page.goto(base);
  await page.getByText("Continental indicators").waitFor();
  await audit.check(page, "home");
  await page.screenshot({ path: ".local/qa-home.png", fullPage: true });
  for (const [route, selector] of [
    ["countries", ".continent"],
    ["countries/NGA", ".trend"],
    ["compare", ".atlas"],
    ["opportunities", ".atlas"],
    ["framework", "main h1"],
    ["institutions", "input[type=search]"],
    ["institutions/riverlight-networks", "text=Evidence timeline"],
    ["projects", "input[type=search]"],
    ["library", "text=Read report"],
    ["intelligence", ".researchPage"],
    ["ask", "textarea"],
    ["account", "text=Account services offline"],
    ["accessibility", "main h1"],
  ]) {
    await page.goto(base + "/" + route);
    await page.locator(selector).first().waitFor();
    await page.locator("main h1").first().waitFor();
    assert.equal(await page.locator("main").count(), 1);
    await audit.check(page, route);
    if (route === "countries") {
      const nigeria = page.locator('[data-country="NGA"]').first();
      await nigeria.focus();
      await page.keyboard.press("Enter");
      await page.locator('[data-country="NGA"][aria-pressed=true]').waitFor();
    }
  }
  assert.deepEqual(errors, []);
  audit.finish(15);
} finally {
  await browser?.close();
  http.close();
  http.closeAllConnections();
}
