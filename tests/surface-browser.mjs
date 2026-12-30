import { chromium } from "playwright-core";
import { once } from "node:events";
import assert from "node:assert/strict";
import { server } from "../backend/server.mjs";
import { fixture } from "./gateway-fixture.mjs";

const config = {
  databaseId: "test",
  bucketId: "docs",
  origin: "https://site.example",
  surface: "public",
};
const { app, register } = fixture(config);
const user = await register("staff@example.test", "Administrator");
user.emailVerification = true;
user.mfa = true;
const publicSite = await app.site(user.email);
const http = server(null);
http.listen(0, "127.0.0.1");
await once(http, "listening");
const base = "http://127.0.0.1:" + http.address().port;
let browser;
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  const page = await browser.newPage();
  await page.route("**/api/site", (route) => route.fulfill({ json: publicSite }));
  await page.goto(base + "/account");
  await page.getByText(/staff@example.test.*Member/).waitFor();
  assert.equal(await page.getByRole("link", { name: "Administration", exact: true }).count(), 0);
  assert.equal(await page.getByText("Administrator", { exact: true }).count(), 0);
  for (const section of ["faq", "documentation"]) {
    await page.goto(base + "/" + section + "?topic=separate-staff-access");
    await page.locator(".helpCenter details[open]").waitFor();
    assert.equal(await page.locator(".helpCenter details").count(), 1);
  }
  console.log("Public account shows member experience; paired help links open.");
} finally {
  await browser?.close();
  http.closeAllConnections();
  http.close();
}
