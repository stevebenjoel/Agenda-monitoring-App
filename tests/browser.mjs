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
const errors = [];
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
  await page.getByRole("button", { name: "Africa atlas" }).click();
  const atlas = page.locator(".atlas");
  await atlas.locator(".continent").waitFor();
  assert.equal(await atlas.locator("[data-country]").count(), 55);
  await page.screenshot({ path: ".local/atlas-desktop.png" });
  await atlas.locator('[data-country="KEN"]').click();
  assert.equal(await atlas.getByLabel("Choose country").inputValue(), "KEN");
  await atlas.getByLabel("Zoom in").click();
  await atlas.getByLabel("Reset map").click();
  await atlas.getByText("Show synthetic projects").click();
  await atlas.getByLabel("Project sector").selectOption("Solar energy access");
  await atlas.getByText("Full profile").click();
  await atlas.getByText(/Sunridge mini-grid/).waitFor();
  await atlas.getByText("Countries", { exact: true }).click();
  await atlas.getByLabel("Search members").fill("Sahrawi");
  assert.equal(await atlas.locator("tbody tr").count(), 1);
  await atlas.getByText("Sahrawi Arab Democratic Republic").click();
  await atlas.getByText("No data", { exact: true }).first().waitFor();
  await atlas.getByText("Compare", { exact: true }).click();
  await atlas.getByLabel("Add comparison").selectOption("East Africa");
  await atlas.getByLabel("Add comparison").selectOption("EGY");
  assert.equal(await atlas.getByLabel("Add comparison").isDisabled(), true);
  const csv = page.waitForEvent("download");
  await atlas.getByText("CSV").click();
  assert.match((await csv).suggestedFilename(), /EG.ELC.ACCS.ZS-2024.csv/);
  await atlas.getByText("Development gaps").click();
  await atlas.getByLabel("AU region").selectOption("West Africa");
  await atlas.getByLabel("Indicator", { exact: true }).selectOption("1");
  await atlas.getByLabel("Scenario").selectOption("80");
  await atlas.getByText(/Nigeria · .*shortfall/).click();
  await page.setViewportSize({ width: 360, height: 800 });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await atlas.getByText("Map", { exact: true }).click();
  await atlas.getByLabel("AU region").selectOption("");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".local/atlas-mobile.png" });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await page.route("**/api/state", (route) => route.fulfill({ status: 503 }));
  await page.reload();
  await page.locator(".atlas .continent").waitFor();
  assert.equal(await page.locator("[data-country]").count(), 55);
  assert.equal(await page.locator(".overlay").count(), 0);
  await page.unroute("**/api/state");
  await page.goto("http://127.0.0.1:5198/?voice#reports");
  await page.getByText("Read aloud", { exact: true }).click();
  console.log(
    "Native local voices",
    await page.evaluate(() =>
      window.speechSynthesis
        ?.getVoices()
        .filter((v) => v.localService)
        .map((v) => v.lang),
    ),
  );
  await page.getByLabel("Stop speech").click();
  await page.addInitScript(() => {
    window.spoken = [];
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      value: class {
        constructor(text) {
          this.text = text;
        }
      },
    });
    const synth = new EventTarget();
    Object.assign(synth, {
      getVoices: () => [
        { lang: "en-GB", voiceURI: "test", name: "Test", localService: true },
        { lang: "ar", voiceURI: "remote", name: "Remote", localService: false },
      ],
      speak: (u) => window.spoken.push(u.text),
      cancel() {},
      resume() {},
      pause() {},
    });
    Object.defineProperty(window, "speechSynthesis", { value: synth });
  });
  await page.goto("http://127.0.0.1:5198/?studio#reports");
  await page.getByText("Generate report").waitFor();
  await page
    .getByLabel("Coverage", { exact: false })
    .first()
    .selectOption("NGA");
  await page.getByText("Generate report").click();
  await page.locator(".paper h2").filter({ hasText: "Nigeria" }).waitFor();
  await page.getByText("Read aloud", { exact: true }).click();
  await page.getByLabel("Pause speech").click();
  await page.getByLabel("Resume speech").click();
  await page.getByLabel("Next sentence").click();
  await page.getByLabel("Speech speed").selectOption("1.5");
  await page.getByLabel("Stop speech").click();
  assert.equal(await page.evaluate(() => window.spoken.length), 3);
  await page.getByLabel("Response language").selectOption("ar");
  await page.locator(".paper .copy[dir=rtl]").waitFor();
  await page.getByText("Read aloud", { exact: true }).click();
  await page.getByText(/No local voice/).waitFor();
  assert.equal(await page.evaluate(() => window.spoken.length), 3);
  await page.getByLabel("Stop speech").click();
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await page.screenshot({ path: ".local/reports-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByLabel("Response language").selectOption("en");
  await page.locator(".paper .copy[lang=en]").waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".local/reports.png" });
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator(".composer").isVisible(), false);
  assert.ok((await page.pdf({ format: "A4" })).length > 5000);
  await page.emulateMedia({ media: "screen" });
  await page.getByRole("button", { name: "Ask Agenda 2063 AI" }).click();
  await page
    .getByLabel("Research question")
    .fill("Electricity in Nigeria in 2024");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.getByText(/reached 62.5%/).waitFor();
  await page.getByLabel("Research question").fill("And Ghana?");
  await page.getByLabel("Research question").press("Enter");
  await page
    .locator(".turn")
    .nth(1)
    .getByText(/Ghana · Electricity/)
    .first()
    .waitFor();
  await page.getByLabel("helpful").last().click();
  await page.locator("[aria-label=helpful][aria-pressed=true]").waitFor();
  await page.getByText("New conversation").click();
  await page.getByLabel("Search chats").fill("Ghana");
  await page.locator(".archive button").first().click();
  assert.equal(await page.locator(".turn").count(), 2);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".local/ask.png" });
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
