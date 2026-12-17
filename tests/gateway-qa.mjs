import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { server } from "../backend/server.mjs";
import { fixture } from "./gateway-fixture.mjs";
// Only the persistence and identity SDK are simulated. No intercepted fetches.
const c = { databaseId: "test", bucketId: "docs", origin: "http://127.0.0.1" };
const { app, mail, revoked } = fixture(c);
async function openEmail(page, flow) {
  const { url, userId, secret } = mail[0];
  assert.equal(url, c.origin + "/auth/" + flow);
  const response = await page.goto(
    url + "?" + new URLSearchParams({ userId, secret, expire: "test" }),
  );
  assert.equal(response.headers()["cache-control"], "no-store");
  await page.waitForURL(url);
  assert.equal(mail.length, 1);
}
const http = server(c, app);
http.listen(0, "127.0.0.1");
await once(http, "listening");
c.origin += ":" + http.address().port;
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  const p = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const guest = await browser.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto(c.origin + "/register?return=https://example.invalid/");
  await p.getByLabel("Display name").fill("QA Subscriber");
  await p.getByLabel("Email", { exact: true }).fill("subscriber@example.test");
  await p
    .getByLabel("Password", { exact: true })
    .fill("local-only-fictional-passphrase");
  await p.locator("input[name=consent]").check();
  await click("Create account");
  await p.waitForURL(c.origin + "/account");
  const [cookie] = await p.context().cookies();
  assert.ok(
    cookie?.name === "__Host-agenda" &&
      cookie.secure &&
      cookie.httpOnly &&
      cookie.sameSite === "Strict",
  );
  assert.equal(await p.evaluate(() => document.cookie), "");
  await click("Send verification link");
  await p.getByText("Check your email for a verification link.").waitFor();
  await openEmail(p, "verify");
  await click("Confirm email");
  await p.getByLabel("Preferred language").selectOption("French");
  await click("Save preferences");
  await p.getByText("Changes saved.").waitFor();
  await p.reload();
  assert.equal(await p.getByLabel("Preferred language").inputValue(), "French");
  const read = async (page, endpoint) =>
    page.evaluate(async (url) => {
      const r = await fetch(url);
      return {
        status: r.status,
        json: await r.json(),
        cache: r.headers.get("cache-control"),
      };
    }, endpoint);
  const mine = await read(p, "/api/site");
  assert.equal(mine.json.me.verified, true);
  assert.equal(mine.cache, "no-store");
  assert.equal((await read(p, "/api/dashboard")).status, 403);
  assert.equal((await read(p, "/api/admin/billing")).status, 403);
  assert.equal((await read(p, "/api/premium")).status, 403);
  await guest.goto(c.origin);
  assert.equal((await read(guest, "/api/site")).json.me, null);
  assert.equal((await read(guest, "/api/developer")).status, 401);
  await p.getByRole("link", { name: "Developer portal" }).click();
  await p.getByText("Subscription required").waitFor();
  await p.goto(c.origin + "/account");
  await click("Sign out");
  await p.waitForURL(c.origin + "/");
  assert.equal((await p.context().cookies()).length, 0);
  assert.equal((await read(p, "/api/site")).json.me, null);
  await p.goto(c.origin + "/login");
  await p.getByText("Forgot your password?").click();
  await p.getByLabel("Recovery email").fill("subscriber@example.test");
  await click("Request reset link");
  await p.getByText(/check your email for a password reset link/).waitFor();
  await openEmail(p, "reset");
  await p.getByLabel("New password").fill("new-synthetic-passphrase");
  await click("Reset password");
  await p.waitForURL(c.origin + "/login");
  assert.deepEqual(revoked, [mine.json.me.id]);
  assert.deepEqual(errors, []);
  console.log(
    "Gateway session, preference persistence, guest isolation, role restrictions and sign-out passed.",
  );
} finally {
  await browser?.close();
  http.close();
  http.closeAllConnections();
}
