import { chromium } from "playwright-core";
import { once } from "node:events";
import { server } from "../backend/server.mjs";
import { roles } from "../backend/administration.mjs";
import { desk } from "../backend/desk.mjs";
import { fixture } from "./hosted-fixture.mjs";
import entries from "../src/help.json" with { type: "json" };
import assert from "node:assert/strict";
const { db } = fixture(),
  profile = {
    role: "Administrator",
    name: "Sam",
    disabled: false,
    removal: false,
  };
await db.add("profiles", "sam", profile);
const actor = { account: "sam", profile, permissions: roles.Administrator };
const config = { surface: "admin" };
const http = server(config, {
  site: async () => ({
    staffSite: true,
    backend: true,
    records: [],
    me: {
      ...profile,
      id: "sam",
      email: "sam@example.org",
      verified: true,
      mfa: true,
      permissions: actor.permissions,
      requests: [],
      saved: [],
      country: "",
      locale: "English",
    },
    languages: ["English"],
    updates: [],
    setup: false,
  }),
  dashboard: async () => ({
    deskEnabled: true,
    hosted: true,
    summary: {},
    roles: [],
    users: [],
    queue: [],
    events: [],
    missions: [],
  }),
  desk: async (_, x) => desk(db, actor, x),
});
http.listen(0, "127.0.0.1");
await once(http, "listening");
const base = (config.origin = "http://127.0.0.1:" + http.address().port);
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => console.error(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) console.error(r.url(), r.status());
  });
  try {
    await page.route("**/api/site", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.fulfill({
        json: { staffSite: true, backend: "appwrite", records: [], me: null, setup: false, languages: [], updates: [] },
      });
    });
    await page.goto(base + "/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: "Research operations" }).waitFor();
    assert.equal(await page.getByRole("link", { name: "Atlas", exact: true }).count(), 0);
    await page.waitForResponse((response) => response.url().endsWith("/api/site"));
    await page.getByRole("heading", { name: "Administration sign in" }).waitFor();
    assert.equal(await page.getByRole("link", { name: "Create an account" }).count(), 0);
    assert.equal(await page.getByRole("link", { name: "Press room" }).count(), 0);
    await page.unroute("**/api/site");
    await page.goto(base + "/admin/operations");
    await page.getByText("New case", { exact: true }).first().click();
    await page.locator("form select").first().selectOption("Institution");
    await page.locator('[name="country"]').selectOption("NGA");
    for (const [name, value] of Object.entries({
      title: "Demo institution",
      reference: "NG-001",
      occurred: "2025-01-01",
      stage: "Education",
      source: "https://example.org/reports",
      summary: "Demo institution for browser QA",
    }))
      await page.locator('[name="' + name + '"]').fill(value);
    await page.getByText("Save case", { exact: true }).click();
    await page.getByText(/Saved ·/).waitFor();
    assert.equal((await db.list("deskCases", {})).length, 1);
    for (const entry of entries.filter((e) => e.id.startsWith("desk-") || e.id === "admin-sign-in"))
      for (const route of ["faq", "documentation"]) {
        await page.goto(base + "/" + route + "?topic=" + entry.id);
        await page.locator(".helpCenter details[open]").waitFor();
        assert.equal(await page.locator(".helpCenter details").count(), 1);
      }
    console.log("Staff case saved and all desk help links opened.");
  } catch (e) {
    console.error((await page.locator("body").innerText()).slice(0, 950));
    throw e;
  }
} finally {
  await browser?.close();
  http.close();
}
