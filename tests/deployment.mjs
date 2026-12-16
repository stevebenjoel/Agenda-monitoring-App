import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { once } from "node:events";
import { server } from "../backend/server.mjs";
const http = server(null);
http.listen(0, "127.0.0.1");
await once(http, "listening");
const base = "http://127.0.0.1:" + http.address().port;
let browser;
try {
  const health = await fetch(base + "/health");
  assert.equal(health.status, 200);
  assert.equal((await health.json()).backend, "offline");
  for (const path of ["/api/site", "/api/state", "/ready"])
    assert.equal((await fetch(base + path)).status, 503);
  for (const path of [
    "/.env",
    "/.local/administrator-code.txt",
    "/backend/service.mjs",
    "/assets/missing.js",
  ])
    assert.equal((await fetch(base + path)).status, 404);
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (/Content Security Policy/i.test(e.text())) errors.push(e.text());
  });
  await page.goto(base + "/");
  await page.getByText("Continental indicators").waitFor();
  await page.getByText("Explore the atlas").click();
  await page.locator(".atlas .continent").waitFor();
  await page.goto(base + "/admin");
  await page.getByText("Account services offline").waitFor();
  await page.goto(base + "/institutions/riverlight-networks");
  await page.getByText("Evidence timeline").waitFor();
  // Browser-only contract fixture. The HTTP process remains offline.
  const site = {
    backend: "appwrite",
    setup: false,
    updates: [],
    languages: ["English"],
    me: null,
  };
  const member = {
    id: "member",
    name: "Sample member",
    email: "member@example.test",
    role: "Member",
    verified: false,
    mfa: false,
    permissions: [],
    requests: [],
    saved: [],
    country: "",
    locale: "English",
  };
  let attachment;
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    let json = {};
    if (req.url().endsWith("/site")) json = site;
    else {
      const x = req.postDataJSON();
      if (x.op === "register") site.me = { ...member };
      if (x.op === "verify") site.me.verified = true;
      if (x.op === "enableMfa") {
        site.me = null;
        json = { signedOut: true };
      }
      if (x.op === "login") json = { challenge: "fake" };
      if (x.op === "challenge") {
        assert.equal(x.challenge, "fake");
        site.me = { ...member, verified: true, mfa: true };
      }
      if (x.op === "claim") attachment = x.attachment;
    }
    await route.fulfill({ json });
  });
  await page.goto(base + "/register");
  await page.getByLabel("Display name").fill(member.name);
  await page.getByLabel("Email", { exact: true }).fill(member.email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("example test passphrase");
  await page.locator("input[name=consent]").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByText("Send verification code").click();
  await page.getByLabel("Email code").fill("123456");
  await page.getByText("Confirm code").click();
  await page.getByText("Enable two-step sign-in").click();
  await page.getByText("Enable email codes and sign out").click();
  await page.waitForURL(base + "/login");
  await page.getByLabel("Email", { exact: true }).fill(member.email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("example test passphrase");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email code").fill("123456");
  await page.getByText("Confirm code").click();
  await page.getByText("Two-step sign-in enabled").waitFor();
  await page.goto(base + "/institutions/riverlight-networks");
  await page
    .getByLabel("Describe your fictional affiliation")
    .fill("An example participant");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "test.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Example attachment"),
    });
  await page.getByText("Request representation").click();
  await page.getByText("Changes saved.").waitFor();
  assert.equal(attachment, "Example attachment");
  assert.deepEqual(errors, []);
  console.log(
    "Production HTTP offline checks and simulated Appwrite browser workflow passed.",
  );
} finally {
  await browser?.close();
  http.close();
  http.closeAllConnections();
}
