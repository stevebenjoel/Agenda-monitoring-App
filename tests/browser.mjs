import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { build, preview } from "vite";
import assert from "node:assert/strict";
import { openStore } from "../research/engine.mjs";
import { middleware } from "../research/local.mjs";
mkdirSync(".local", { recursive: true });
let awardTime;
const store = openStore(":memory:", { clock: () => awardTime ?? Date.now() });
store.discover();
const setupCode = crypto.randomUUID();
store.portal.initialize(setupCode);
const outDir=".local/sandbox-dist";
await build({configFile:false,mode:"sandbox",build:{outDir,emptyOutDir:true},logLevel:"warn"});
const server = await preview({
  build:{outDir},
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

const suiteStart = Date.now();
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
  const base = "http://127.0.0.1:5198";
  await page.goto(base);
  await page.getByText("Continental indicators").waitFor();
  await page.screenshot({ path: ".local/public.png" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: ".local/public-mobile.png", fullPage: true });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await page.getByLabel("Toggle menu").click();
  await page.getByText("Institutions", { exact: true }).click();
  await page.getByLabel("Search directory").fill("Riverlight");
  await page.getByText("Riverlight Networks", { exact: true }).click();
  await page.getByText("Evidence timeline").waitFor();
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await page.setViewportSize({ width: 1420, height: 940 });
  async function register(admin = false) {
    await page.goto(base + "/register");
    await page
      .getByLabel("Display name")
      .fill(admin ? "Test Admin" : "Local tester");
    await page
      .getByLabel("Test email")
      .fill(admin ? "operator@example.test" : "member@example.test");
    await page
      .getByLabel("Password", { exact: true })
      .fill("fictional-testing-password");
    if (admin) {
      await page.getByText("First administrator setup").click();
      await page.getByLabel("One-time code").fill(setupCode);
    }
    await page.locator("input[name=consent]").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByText("Saved institutions").waitFor();
  }
  await register();
  await page.goto(base + "/admin");
  await page.getByText(/Access restricted/).waitFor();
  await page.goto(base + "/institutions/riverlight-networks");
  await page.getByText("Save institution", { exact: true }).click();
  await page.getByText("Remove from saved").waitFor();
  await page
    .getByLabel("Describe your fictional affiliation")
    .fill("Fictional programme coordinator");
  await page.getByText("Request representation").click();
  await page.getByText("Claim awaiting review.").waitFor();
  await page.goto(base + "/account");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.waitForURL(base + "/");
  await register(true);
  await page.getByText("Open dashboard", { exact: false }).click();
  await page.getByText("Research missions", { exact: true }).waitFor();
  await page.screenshot({ path: ".local/administration.png" });
  await page.getByText("Profile reviews").click();
  await page.getByLabel("Decision").selectOption("Approved");
  await page.getByLabel("Reason").fill("Reviewed local authority");
  await page.locator("input[name=consent]").check();
  await page.getByText("Record decision").click();
  await page.getByText("Claim · Approved").waitFor();
  const visitor = await browser.newPage({
    viewport: { width: 360, height: 800 },
  });
  visitor.setDefaultTimeout(8000);
  visitor.on("pageerror", (e) => errors.push(e.message));
  await visitor.goto(base + "/login?return=/institution/dashboard");
  await visitor.getByLabel("Test email").fill("member@example.test");
  await visitor
    .getByLabel("Password", { exact: true })
    .fill("fictional-testing-password");
  await visitor.getByRole("button", { name: "Sign in" }).click();
  await visitor.getByText("Review or update profile", { exact: false }).click();
  const change = "Published description for a fictional fibre project";
  await visitor.getByLabel("Proposed public description").fill(change);
  await visitor.getByText("Submit for review").click();
  await visitor.getByText("Changes saved locally.").waitFor();
  await page.getByText("Refresh", { exact: true }).click();
  const edit = page.locator("section").filter({ hasText: "Profile · Pending" });
  await edit.getByLabel("Decision").selectOption("Approved");
  await edit.getByLabel("Reason").fill("Checked against fictional directory");
  await edit.locator("input[name=consent]").check();
  await edit.getByText("Record decision").click();
  await page.getByText("Profile · Approved").waitFor();
  await visitor.context().clearCookies();
  await visitor.reload();
  await visitor.getByText(change, { exact: true }).waitFor();
  assert.equal(
    await visitor.getByText("Fictional programme coordinator").count(),
    0,
  );
  await visitor.goto(base + "/countries/NGA");
  await visitor.locator(".atlas .continent").waitFor();
  assert.equal(await visitor.evaluate(() => document.body.scrollWidth), 360);
  await visitor.close();
  await page.getByText("Research Director", { exact: false }).click();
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
  const indicator = atlas.getByLabel("Indicator", { exact: true });
  await indicator.selectOption("SP.POP.TOTL");
  assert.equal(await indicator.locator("option").count(), 827);
  await atlas.getByRole("heading", { name: "Population, total", exact: true }).waitFor();
  await indicator.selectOption("EG.ELC.ACCS.ZS");
  await atlas.getByText("Development gaps").click();
  await atlas.getByLabel("AU region").selectOption("West Africa");
  await atlas.getByLabel("Indicator", { exact: true }).selectOption("IT.NET.USER.ZS");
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
  const reportIndicator = page.getByLabel("Report indicator");
  await reportIndicator.selectOption("SP.POP.TOTL");
  assert.equal(await reportIndicator.locator("option").count(), 828);
  await page.locator(".paper .studyResult").getByText(/Population, total/).first().waitFor();
  await reportIndicator.selectOption("all");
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
  await page.getByRole("button", { name: "Impact & participation" }).click();
  const impact = page.locator(".impact");
  await impact.getByText("Not scored").waitFor();
  await page.screenshot({ path: ".local/impact.png" });
  await impact.getByText("Methodology", { exact: true }).click();
  await impact
    .getByLabel("Methodology rationale")
    .fill("Fictional pilot weights only");
  await impact.getByText("Save methodology draft").click();
  await impact
    .getByLabel("Panel review note")
    .fill("Checked the pilot formula");
  await impact.getByText("Freeze for simulation").click();
  await impact.getByText(/Methodology frozen/).waitFor();
  await impact.getByText("Participate", { exact: true }).click();
  await impact
    .getByLabel("Observation date")
    .fill(new Date().getFullYear() + "-01-01");
  await impact
    .getByLabel("Description")
    .fill("Fictional neighbourhood reported a service interruption.");
  await impact.getByLabel("Optional text evidence").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Synthetic test note"),
  });
  await impact.getByLabel(/I consent/).check();
  await impact.getByText("Submit observation").click();
  await impact.getByText(/Observation · Pending/).waitFor();
  await impact.getByText("Evidence review", { exact: true }).click();
  await impact.getByText(/Observation · Pending/).click();
  await impact.getByText("Synthetic test note").waitFor();
  await impact
    .getByLabel("Decision reason")
    .fill("For research follow-up only");
  await impact.getByText("Accept as lead").click();
  await impact.getByText(/Observation · Accepted lead/).waitFor();
  await impact.getByText("Questionnaires", { exact: true }).click();
  await impact.getByText("Generate questionnaire").click();
  await impact
    .getByLabel(/Review note for saved/)
    .fill("Reviewed local questions");
  await impact.getByText("Open local response").click();
  await impact.getByText(/One local response/).waitFor();
  await impact.locator('select[name="6"]').selectOption("yes");
  await impact.locator('textarea[name="7"]').waitFor();
  for (const field of await impact
    .locator("textarea[name]:not([name=note])")
    .all())
    await field.fill("Example research response");
  await impact.locator('input[name="2"]').fill("50");
  await impact.getByLabel(/I consent/).check();
  await impact.getByText("Submit response").click();
  await impact.getByText(/View this response/).waitFor();
  await page.setViewportSize({ width: 360, height: 800 });
  await impact.getByText("Assessment", { exact: true }).click();
  await impact.getByText("Not scored").waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".local/impact-mobile.png", fullPage: true });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await page.setViewportSize({ width: 1440, height: 900 });
  await impact.getByText("Evidence review", { exact: true }).click();
  for (let k = 0; k < 6; k++) {
    await impact
      .getByRole("combobox", { name: "Criterion", exact: true })
      .selectOption(String(k));
    await impact.locator("input[name=locator]").fill("Table " + (k + 1));
    if (!k) await impact.locator("input[name=baseline]").fill("0");
    for (const [field, val] of Object.entries({
      actual: "80",
      target: "100",
      date: new Date().getFullYear() + "-01-01",
    }))
      await impact.locator("input[name=" + field + "]").fill(val);
    await impact
      .locator("textarea[name=description]")
      .fill("Fictional counts checked for criterion " + k);
    await impact.locator("input[name=consent]").check();
    await impact.getByText("Submit document").click();
    const item = impact
      .locator("details")
      .filter({ hasText: "Document · Pending" });
    await item.locator("summary").click();
    await item
      .locator("textarea[name=note]")
      .fill("Independently checked the fictional source");
    await item.locator("input[name=check]").check();
    await item.getByText("Verify document").click();
    await item.waitFor({ state: "detached" });
  }
  await impact.getByText("Assessment", { exact: true }).click();
  await impact.getByText("80.00 / 100").waitFor();
  await impact
    .locator("textarea[name=note]")
    .fill("Synthetic example with limited attribution");
  await impact.locator("input[name=declare]").check();
  await impact.getByText("Save scorecard").click();
  await impact.getByText("80.00 · Current").waitFor();
  // This end-to-end journey now makes over 180 requests. Start the last
  // workflow after the local gateway's first one-minute quota window.
  const remaining = suiteStart + 60100 - Date.now();
  if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
  await page.getByText("Annual awards", { exact: true }).click();
  const awards = page.locator(".awards");
  const hit = async (title) =>
    awards.getByRole("button", { name: title, exact: true }).click();
  const desk = async (name) => {
    await awards.getByLabel("Simulated desk").selectOption(name);
    await page.waitForFunction(
      (n) =>
        document.querySelector(".awardscope label:nth-child(2) select")
          ?.value === n && !document.querySelector(".awards fieldset").disabled,
      name,
    );
  };
  async function decision(name) {
    const form = awards
      .locator("form")
      .filter({ has: page.getByRole("button", { name, exact: true }) });
    if (await form.locator("textarea").count())
      await form
        .locator("textarea")
        .fill("Checked synthetic evidence and consent");
    await form.locator("input[type=checkbox]").check();
    await hit(name);
  }
  await awards.getByText("Annual calendar").waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".local/awards.png" });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: ".local/awards-mobile.png", fullPage: true });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 360);
  await page.setViewportSize({ width: 1440, height: 900 });
  awardTime = Date.UTC(2027, 3);
  await decision("Freeze and schedule");
  await awards.getByText(/Frozen rules/).waitFor();
  await hit("Nominations");
  await decision("Submit nomination");
  await awards.getByText(/pilot · Pending/).waitFor();
  await desk("Reviewer");
  await decision("Approve shortlist entry");
  await awards.getByText(/pilot · Shortlisted/).waitFor();
  awardTime = Date.UTC(2027, 9, 10);
  await hit("Public vote");
  await desk("Voter 1");
  await decision("Request voter pass");
  await awards.getByText(/Pass expires/).waitFor();
  await decision("Confirm vote for Riverlink fibre pilot");
  await awards.getByText(/Receipt ·/).waitFor();
  for (const voter of ["Voter 2", "Voter 3"]) {
    await desk(voter);
    await decision("Request voter pass");
    await awards.getByText(/Pass expires/).waitFor();
    await decision("Confirm vote for Riverlink fibre pilot");
    await awards.getByText(/Receipt ·/).waitFor();
  }
  awardTime = Date.UTC(2027, 10, 5);
  await hit("Jury");
  for (const juror of ["Juror 1", "Juror 2"]) {
    await desk(juror);
    for (const field of ["first", "second", "third"])
      await awards.locator("input[name=" + field + "]").fill("80");
    await decision("Submit assessment");
    await awards.getByText("Assessment submitted").waitFor();
  }
  awardTime = Date.UTC(2027, 10, 28);
  await hit("Integrity");
  await desk("Auditor");
  await decision("Certify audit");
  await awards.locator("small").filter({ hasText: /^Audit · [a-f0-9]{64}$/ }).waitFor();
  await hit("Results");
  for (const person of ["Chair", "Trustee"]) {
    await desk(person);
    await decision("Approve Riverlink fibre pilot");
    await awards
      .getByText(person === "Chair" ? /83.00 · Proposed/ : /83.00 · Winner/)
      .waitFor();
  }
  awardTime = Date.UTC(2027, 11, 16);
  await desk("Coordinator");
  await decision("Publish local citation");
  await awards.getByText("Published · Riverlight Networks").waitFor();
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
