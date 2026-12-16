import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { preview } from "vite";
import assert from "node:assert/strict";
import { openStore } from "../research/engine.mjs";
import { middleware } from "../research/local.mjs";
mkdirSync(".local", { recursive: true });
const store = openStore(":memory:");
store.discover();
const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 5198, strictPort: true },
  plugins: [
    {
      name: "test",
      configurePreviewServer(s) {
        s.middlewares.use(middleware(store, 5198));
      },
    },
  ],
});

let browser, pageText;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1420, height: 940 },
  });
  pageText = async () => (await page.locator("body").innerText()).slice(-900);
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5198");
  await page
    .getByText("Rural broadband rollout", { exact: true })
    .first()
    .waitFor();
  await page.screenshot({ path: ".local/dashboard.png" });
  await page.getByText("New mission").click();
  await page
    .getByLabel("Research objective")
    .fill("Review rural broadband rollout");
  await page.getByText("Preview plan").click();
  await page.getByText(/Goal 10 · Continental infrastructure/).waitFor();
  await page.getByText("Launch mission").click();
  await page.getByText("pause", { exact: true }).click();
  await page.getByText("resume", { exact: true }).click();
  await page.getByText("pause", { exact: true }).waitFor();
  for (let i = 0; i < 8; i++) await store.tick();
  await page.getByText("Corroborated · Internal only").waitFor();
  await page.getByLabel("Mapping decision").selectOption("10");
  await page
    .getByLabel("Internal review note")
    .fill("Checked independent sources");
  await page.getByText("Mark reviewed").click();
  await page.getByText("Review note · Checked independent sources").waitFor();
  await page
    .getByText("Operator selected goal 10", { exact: true })
    .first()
    .waitFor();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: ".local/mobile.png" });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await page.getByLabel("Open menu").click();
  await page.getByText("Source registry").click();
  await page.getByText("Restricted archive").waitFor();
  await page.getByLabel("Open menu").click();
  await page.getByText("Agenda framework").click();
  assert.equal(await page.locator(".framework .row").count(), 20);
  await page.getByLabel("Search framework").fill("biodiversity-no-match");
  await page.getByText("No matching entries.").waitFor();
  await page.getByLabel("Search framework").fill("education");
  assert.equal(await page.locator(".framework .row").count(), 1);
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await page.getByLabel("Open menu").click();
  await page.getByRole("button", { name: "Source discovery" }).click();
  await page
    .getByText("programmes.example/ledger", { exact: true })
    .first()
    .click();
  await page.getByLabel("Decision reason").fill("Checked local permissions");
  await page.getByRole("button", { name: "Allow local source" }).click();
  await page.getByText("updates.example/bulletin", { exact: true }).waitFor();
  await page.getByLabel("Open menu").click();
  await page.getByRole("button", { name: "Institutions", exact: true }).click();
  await page.getByLabel("Decision reason").fill("Reviewed registry record");
  await page.getByText("Confirm identity").click();
  await page.getByText("Identity reviewed · NGA").waitFor();
  await page.getByText("Explore connections").click();
  await page.locator(".hub").waitFor();
  await page.screenshot({ path: ".local/graph-mobile.png" });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await page.setViewportSize({ width: 1400, height: 940 });
  await page.getByRole("button", { name: "Knowledge graph" }).click();
  await page.getByLabel("Trace a path").selectOption("goal:10");
  await page.getByText("Shortest path", { exact: false }).waitFor();
  assert.equal(await page.locator(".relation").count(), 3);
  await page.locator(".citation").first().locator("summary").click();
  await page
    .locator(".citation")
    .first()
    .getByText(/SHA-256/)
    .waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".local/graph-desktop.png" });
  assert.deepEqual(errors, []);
  console.log("Browser workflow passed");
} catch (err) {
  console.log(store.all()[0].status, errors, await pageText?.());
  throw err;
} finally {
  await browser?.close();
  await server.close();
  store.close();
}
