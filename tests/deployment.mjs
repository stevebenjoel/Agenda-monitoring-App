import {
  listRequests,
  requestData,
  requestTick,
} from "../backend/retrieval.mjs";
import { accessibility } from "./accessibility.mjs";
import { newsView, newsTick } from "../backend/news.mjs";
import { key } from "../backend/spending.mjs";
import { analysisTick } from "../backend/news-analysis.mjs";
import {
  news as sampleFeed,
  analysis as sampleAI,
  answer as sampleResponse,
} from "./news-analysis-fixture.mjs";
const audit = accessibility("hosted");
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { payments, setupPlan, buy } from "./billing-fixture.mjs";
import { developer } from "../backend/developer.mjs";
const finance = await payments();
const dev = developer(
  finance.db,
  finance.c,
  {
    get: async () => ({
      $id: "member",
      status: true,
      emailVerification: true,
      registration: "test",
    }),
  },
  finance.clock,
);
await finance.db.patch("profiles", "member", { registered: "test" });
await finance.api.action(finance.admin, setupPlan);
import { once } from "node:events";
import { server } from "../backend/server.mjs";
import { fixture, ticks } from "./hosted-fixture.mjs";
import { feed } from "./catalogue-fixture.mjs";
import { impactAction, impactView } from "../backend/impact.mjs";
import { mkdir } from "node:fs/promises";
import { pressRoom } from "../backend/press.mjs";
import { ceremony } from "./honours-fixture.mjs";
import { credential } from "../backend/honours.mjs";
import { automaticAwards } from "./automatic-awards-fixture.mjs";
import { awardsLab, secret, judge } from "./awards-fixture.mjs";
import { awardView } from "../backend/award-view.mjs";
import { publicRecords } from "../backend/public.mjs";
import {
  inbox,
  preference,
  notificationTick,
} from "../backend/notifications.mjs";
const notices = fixture();
import { publishing } from "./publication-fixture.mjs";
const editions = publishing();
import {
  roles,
  operations,
  changeAccess,
  adminPage,
} from "../backend/administration.mjs";
import { dispatchFixture } from "./dispatch-fixture.mjs";
import { evidenceLab } from "./project-fixture.mjs";
import { heartbeat as previewHeartbeat } from "./supervision-fixture.mjs";
const lab = fixture();
let newsLab = lab;
const dispatches = await dispatchFixture({
  series: "EG.FEC.RNEW.ZS",
  linkConfirmed: true,
  contribution: "Renewable energy connections to households.",
});
await dispatches.publish();
let award = await awardsLab();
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
  const shell = await fetch(base + "/", {
    headers: { "accept-encoding": "br" },
  });
  assert.equal(shell.headers.get("content-encoding"), "br");
  assert.equal(shell.headers.get("vary"), "Accept-Encoding");
  const index = await shell.text();
  const script = index.match(/src="(\/assets\/[^"]+\.js)"/)[1];
  const asset = await fetch(base + script, {
    headers: { "accept-encoding": "gzip" },
  });
  assert.equal(asset.headers.get("content-encoding"), "gzip");
  assert.match(asset.headers.get("cache-control"), /immutable/);
  assert.ok(
    (await asset.arrayBuffer()).byteLength >
      Number(asset.headers.get("content-length")),
  );
  const repeat = await fetch(base + script, {
    headers: {
      "accept-encoding": "gzip",
      "if-none-match": asset.headers.get("etag"),
    },
  });
  assert.equal(repeat.status, 304);
  const plain = await fetch(base + script, {
    headers: { "accept-encoding": "gzip;q=0, br;q=0" },
  });
  assert.equal(plain.headers.get("content-encoding"), null);
  assert.notEqual(plain.headers.get("etag"), asset.headers.get("etag"));
  await plain.arrayBuffer();
  const durations = [];
  for (let batch = 0; batch < 5; batch++) {
    await Promise.all(
      Array.from({ length: 10 }, async () => {
        const start = performance.now();
        const r = await fetch(base + script, {
          headers: { "accept-encoding": "gzip" },
        });
        assert.equal(r.status, 200);
        await r.arrayBuffer();
        durations.push(performance.now() - start);
      }),
    );
  }
  const p95 = durations.sort((a, b) => a - b)[47];
  console.log(
    "Loopback cached bundle p95 (50 reads, 10 concurrent)",
    Math.ceil(p95),
    "ms",
  );
  assert.ok(p95 < 1000);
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
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.getByText("No editions have been released yet.").waitFor();
  await audit.check(page, "library");
  await page.screenshot({ path: ".local/library.png", fullPage: true });
  for (const format of ["pdf", "pptx", "csv", "json"]) {
    const response = await fetch(base + "/api/library/preview/" + format);
    assert.equal(response.status, 404);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(base + "/");
  await page.getByText("Explore all development indicators").click();
  await page.locator(".registry tbody").waitFor();
  assert.equal(await page.locator(".registry tbody tr").count(), 55);
  await audit.check(page, "indicator-registry");
  await page.getByLabel("Search by name or code").fill("VC_DTH_TOTR");
  await page.getByLabel("Member state").selectOption("ESH");
  await page.getByText(/No observations for this selection/).waitFor();
  await page.getByLabel("Search by name or code").fill("SP.POP.TOTL");
  await page.getByLabel("Member state").selectOption("NGA");
  await page.locator(".registry tbody").waitFor();
  assert.ok((await page.locator(".registry tbody tr").count()) >= 25);
  await page.goto(base + "/");
  await page.getByText("Explore the atlas").click();
  await page.locator(".atlas .continent").waitFor();
  await page.goto(base + "/admin");
  await page.getByText("Account services offline").waitFor();
  await page.goto(base + "/institutions/riverlight-networks");
  await page
    .getByText("The public directory is temporarily unavailable.")
    .waitFor();
  await page.route("**/health", (route) =>
    route.fulfill({ json: { backend: "appwrite" } }),
  );
  await page.reload();
  await page
    .getByText("The public directory is temporarily unavailable.")
    .waitFor();
  assert.equal(await page.getByText("Evidence timeline").count(), 0);
  await page.unroute("**/health");
  // Browser-only contract fixture. The HTTP process remains offline.
  const site = {
    records: (await import("../src/portfolio.json", { with: { type: "json" } }))
      .default.entries,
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
  const archive = await ceremony();
  archive.go("ceremony");
  await archive.tick();
  let attachment, contribution;
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    if (new URL(req.url()).pathname.startsWith("/api/registry"))
      return route.continue();
    let json = {};
    const actor = {
      account: site.me?.id,
      permissions: site.me?.permissions,
      verified: site.me?.verified,
      profile: { role: site.me?.role },
    };
    if (req.url().endsWith("/api/retrieval"))
      json = await listRequests(newsLab.db, actor);
    else if (req.url().includes("/api/press/")) {
      const [, , , lang, id] = new URL(req.url()).pathname.split("/");
      const c = { origin: base, awardKey: secret };
      json = {
        items: [
          ...(await pressRoom(editions.db, c, lang, id)),
          ...(await pressRoom(archive.db, c, lang, id)),
        ],
      };
    } else if (req.url().includes("/api/honours")) {
      const [, , , id, asset] = new URL(req.url()).pathname.split("/");
      json = await archive.hall(id);
      if (asset)
        return route.fulfill({
          body: credential(json.winners[0], base, asset === "badge.svg"),
          contentType: "image/svg+xml",
          headers: {
            "Content-Disposition": "attachment",
            "Content-Security-Policy":
              "default-src 'none'; img-src data:; sandbox",
          },
        });
    } else if (req.url().endsWith("/api/dispatches"))
      json = await dispatches.desk();
    else if (req.url().includes("/api/news?"))
      json = await newsView(
        newsLab.db,
        actor,
        new URL(req.url()).searchParams,
        new URL(req.url()).searchParams.get("view") === "full"
          ? newsLab.clock()
          : undefined,
      );
    else if (req.url().endsWith("/api/admin/developer"))
      json = await dev.view(actor, true);
    else if (req.url().endsWith("/api/developer"))
      json =
        req.method() === "GET"
          ? await dev.view(actor)
          : await dev.action(actor, req.postDataJSON());
    else if (req.url().endsWith("/api/admin/billing"))
      json = await finance.api.view(actor, true);
    else if (req.url().endsWith("/api/billing"))
      json =
        req.method() === "GET"
          ? await finance.api.view(actor)
          : await finance.api.action(
              { ...actor, user: site.me },
              req.postDataJSON(),
            );
    else if (new URL(req.url()).pathname === "/api/premium")
      json = await finance.api.premium(actor, false, new URL(req.url()).search);
    else if (req.url().includes("/api/awards"))
      json = await awardView(
        award.f.db,
        actor,
        new URL(req.url()).pathname.split("/")[3],
        secret,
        award.f.clock(),
      );
    else if (req.url().includes("/api/impact"))
      json = await impactView(
        lab.db,
        actor,
        new URL(req.url()).pathname.split("/")[3],
        lab.clock(),
      );
    else if (req.url().endsWith("/inbox"))
      json = await inbox(notices.db, actor);
    else if (
      req.url().includes("/api/publications") ||
      req.url().includes("/api/library")
    ) {
      const [, , route, id] = new URL(req.url()).pathname.split("/");
      json = await editions.read(route === "publications" ? actor : null, id);
    } else if (req.url().endsWith("/site")) json = site;
    else if (req.url().includes("/api/admin/"))
      json = await adminPage(
        lab.db,
        actor,
        req.url().split("/").at(-1),
        req.postDataJSON(),
      );
    else if (req.url().endsWith("/dashboard"))
      json = {
        hosted: true,
        roles: Object.keys(roles),
        access: roles,
        operations: { ...(await operations(lab.db)), storage: true },
        director: await lab.view(),
        summary: {
          missions: 1,
          backlog: 0,
          reviewed: 0,
          projects: 0,
          allowed: 0,
          sourceCount: 0,
          profiles: 0,
        },
        queue: [
          {
            id: "case-1",
            kind: "Correction",
            state: "Approved",
            org: "test",
            institution: "Sample institution",
            name: "Sample contributor",
            capacity: "Citizen",
            body: "Please check the number of households.",
            at: Date.now(),
            targetName: "Energy access",
            category: "Delivery",
            analysis: {
              state: "Analyzed",
              alignment: "Contradiction",
              theme: "Access",
              sentiment: "Neutral",
              check: "Quantity",
              model: "fixture",
            },
            indicator: {
              period: "2025",
              field: "beneficiaries",
              unit: "families",
              actual: 30,
              baseline: 10,
              target: 50,
            },
          },
        ],
        users: [],
        events: [],
        missions: [],
      };
    else {
      const x = req.postDataJSON();
      if (x.op === "retrieve") {
        await requestData(newsLab.db, actor, x, newsLab.clock());
        await requestTick(newsLab.db, null, null, newsLab.clock());
      }
      if (x.op === "publication") {
        await editions.act(actor, x);
        if (x.action === "draft") await editions.tick();
      }
      if (["subscribe", "unsubscribe", "readNotice"].includes(x.op)) {
        await notices.db.transaction((t) =>
          preference(t, actor, x, notices.clock()),
        );
        site.me.unread = (await inbox(notices.db, actor)).unread;
      }
      if (x.op === "role")
        await changeAccess(
          lab.db,
          { deleteSessions: async () => {} },
          actor,
          x,
        );
      if (x.op === "awards") await award.act(actor, x);
      if (x.op === "create") {
        await lab.request("browser" + (await lab.db.count("jobs")), {
          ...x,
          period: x.year,
        });
        await ticks(lab.run(feed()), x.discovery ? 6 : 5);
      }
      if (x.op === "director")
        await (x.action?.startsWith("news") ? newsLab : lab).act(x);
      if (x.op === "impact")
        await lab.db.transaction((t) => impactAction(t, actor, x, lab.clock()));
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
      if (x.op === "evidence") contribution = x;
      if (x.op === "claim") attachment = x.attachment;
    }
    await route.fulfill({ json });
  });
  await page.goto(base + "/register");
  await page.getByLabel("Display name").waitFor();
  await audit.check(page, "registration");
  await page.getByRole("button", { name: "Create account" }).click();
  assert.equal((await page.locator("input:invalid").count()) > 0, true);
  await page.getByLabel("Display name").fill(member.name);
  await page.getByLabel("Email", { exact: true }).fill(member.email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("example test passphrase");
  await page.locator("input[name=consent]").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByText("Send verification link").click();
  await page.getByText("Check your email for a verification link.").waitFor();
  await page.goto(
    base + "/auth/verify?userId=member&secret=synthetic-link-token",
  );
  await page.getByRole("button", { name: "Confirm email" }).click();
  await page.getByText("Enable two-step sign-in").click();
  await page.getByText("Enable email codes and sign out").click();
  await page.waitForURL(base + "/login");
  await page.getByLabel("Email", { exact: true }).waitFor();
  await audit.check(page, "login");
  if (
    !(await page.locator(".googleEntry").evaluate((el) => {
      const box = el.getBoundingClientRect(),
        icon = el.querySelector("span").getBoundingClientRect(),
        parent = el.parentElement,
        style = getComputedStyle(parent);
      return (
        box.width >=
          parent.clientWidth -
            parseFloat(style.paddingLeft) -
            parseFloat(style.paddingRight) -
            2 &&
        icon.left >= box.left &&
        icon.right < box.left + box.width / 2
      );
    }))
  )
    throw Error("Google sign-in layout");
  await page.getByLabel("Email", { exact: true }).fill(member.email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("example test passphrase");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Email code").fill("123456");
  await page.getByText("Confirm code").click();
  await page.getByText("Two-step sign-in enabled").waitFor();
  await audit.check(page, "account");
  await page.goto(
    base + "/indicators?country=NGA&series=EG.ELC.ACCS.ZS&year=2024",
  );
  await page.getByText("Missing data? Request a check").click();
  await page
    .getByRole("button", { name: "Request check", exact: true })
    .click();
  await page
    .locator(".retrieval")
    .getByText(/Indicator .* NGA .* Available/)
    .waitFor({ timeout: 15000 });
  await page.goto(base + "/account");
  await page.getByRole("link", { name: "Plans & billing" }).click();
  await page.getByText("Start test checkout").waitFor();
  await audit.check(page, "plans");
  await page.screenshot({ path: ".local/plans.png", fullPage: true });
  await finance.api.action(finance.member, buy);
  finance.session.status = "complete";
  await page.getByText("Refresh billing").click();
  await page.getByText("Verify payment status").click();
  await page.getByText("Regional benchmarks", { exact: true }).waitFor();
  await page
    .locator(".premiumPanel")
    .getByLabel(/^RegionAll regions/)
    .selectOption("West Africa");
  await page.getByText("Nigeria", { exact: true }).waitFor();
  await page.getByLabel("Benchmark indicator").selectOption("SP.POP.TOTL");
  await page
    .locator(".premiumPanel")
    .getByRole("heading", { name: "Population, total" })
    .waitFor();
  await audit.check(page, "benchmarks");
  await page.screenshot({ path: ".local/benchmarks.png", fullPage: true });
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(base + "/account");
  await page.getByRole("link", { name: "Developer portal" }).click();
  await page.getByLabel("Data scope").selectOption("indicators");
  await page.getByLabel(/I accept the internal/).check();
  await page.getByText("Request licence", { exact: true }).click();
  await page.getByText(/awaiting review/).waitFor();
  const applicant = site.me;
  site.me = {
    ...applicant,
    id: "admin",
    role: "Administrator",
    permissions: finance.admin.permissions,
  };
  await page.goto(base + "/admin/developer");
  await page.getByLabel(/I confirm data rights/).check();
  await page.getByText("Approve licence", { exact: true }).click();
  await page.getByText(/member · indicators · Approved/).waitFor();
  site.me = applicant;
  await page.goto(base + "/account/developer");
  await page.getByLabel(/I will keep/).check();
  await page.getByText("Create API key").click();
  const developerKey = await page
    .locator(".developer [role=status] code")
    .innerText();
  await page.getByText("Hide key").click();
  await dev.data(
    "Bearer " + developerKey,
    "indicators",
    "country=NGA",
    "sample-request",
  );
  await page.getByText("Refresh usage").click();
  await page.getByText("sample-request").waitFor();
  await page.getByText("Indicator filters and pagination").click();
  await page.getByLabel(/Licensed indicator/).selectOption("SG_NHR_CMPLNC");
  await page.getByText(/indicators\?indicator=SG_NHR_CMPLNC/).waitFor();
  await audit.check(page, "developer");
  await page.screenshot({ path: ".local/developer.png", fullPage: true });
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(base + "/account");
  await notices.db.add("profiles", "member", {
    locale: "English",
    disabled: false,
    updates: false,
    removal: false,
  });
  await page.getByText(/Notifications & subscriptions/).click();
  await page.getByLabel("Geography").selectOption("NGA");
  await page
    .getByRole("combobox", { name: "Topic", exact: true })
    .selectOption("EG.ELC.ACCS.ZS");
  await page.getByLabel("Alert rule 1").selectOption("Above");
  await page.getByLabel("Threshold 1").fill("70");
  await page.getByText("Add indicator", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Indicator 2", exact: true })
    .selectOption("SP.POP.TOTL");
  await page.getByLabel("Delivery language").selectOption("fr");
  await page.getByLabel("Report schedule").selectOption("Daily");
  await page.getByLabel("Email scheduled reports").check();
  await page.getByLabel(/I agree to receive/).check();
  await page.getByText("Save subscriptions").click();
  await page.getByText(/Next report/).waitFor();
  notices.advance(8 * 3600000);
  await notificationTick(notices.db, null, notices.clock);
  await page.getByText("Refresh inbox").click();
  await page.getByText(/Rapport d’analyse/).click();
  await page
    .locator(".noticeBody")
    .getByText(/SP.POP.TOTL/)
    .first()
    .waitFor();
  await page
    .locator(".noticeBody")
    .getByText(/62[.,]5%/)
    .first()
    .waitFor();
  await page.setViewportSize({ width: 1280, height: 900 });
  await audit.check(page, "inbox");
  await page.screenshot({ path: ".local/inbox.png", fullPage: true });
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByText("Mark as read").click();
  await page.getByText("Inbox · 0 unread").waitFor();
  await page.getByText("Unsubscribe from all updates").click();
  await page.getByText("No scheduled reports").waitFor();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(base + "/institutions/riverlight-networks");
  await page
    .getByLabel("Describe your affiliation")
    .fill("An example participant");
  await page.locator("input[type=file]").setInputFiles({
    name: "test.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Example attachment"),
  });
  await page.getByText("Request representation").click();
  await page.getByText("Changes saved.").waitFor();
  assert.equal(attachment, "Example attachment");
  site.me = {
    ...site.me,
    id: "admin",
    role: "Administrator",
    permissions: lab.admin.permissions,
  };
  await page.goto(base + "/admin");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await lab.db.add("profiles", "admin", {
    role: "Administrator",
    disabled: false,
  });
  await lab.db.add("profiles", "member", {
    role: "Member",
    name: "Sample member",
    email: member.email,
    registered: "2026-12-16T00:00:00Z",
    disabled: false,
    removal: false,
  });
  await page.setViewportSize({ width: 1280, height: 920 });
  await click("Publications");
  await page.locator('select[name="place"]').selectOption("NGA");
  await page.locator('select[name="metric"]').selectOption("SP.POP.TOTL");
  await page.getByLabel("Indicator 2 (optional)").selectOption("SG_NHR_CMPLNC");
  await click("Generate draft");
  await click("Inspect edition");
  await page.getByText("Another editor must review your work.").waitFor();
  site.me.id = "editor";
  await page.goto(base + "/admin/publications");
  await click("Inspect edition");
  await page.locator("select[name=action]").selectOption("publish");
  await page
    .getByLabel("Internal reason")
    .fill("Reviewed statistical coverage");
  await page.getByLabel(/I checked the figures/).check();
  await click("Record publication decision");
  await page.getByText("View public edition").click();
  await page.getByText("Nigeria · SP.POP.TOTL · SG_NHR_CMPLNC").waitFor();
  await page
    .getByText(/Research library/)
    .first()
    .waitFor();
  site.me.id = "admin";
  await page.goto(base + "/admin");
  await click("Profile reviews");
  await page.getByText("Propose a numerical correction").click();
  await page.getByLabel("Revised beneficiaries in families").fill("42");
  await audit.check(page, "correction-adjudication");
  await click("Data API");
  await page.getByText("Community Peace Monitor", { exact: true }).waitFor();
  await audit.check(page, "integrations");
  await page.screenshot({ path: ".local/integrations.png", fullPage: true });
  await click("Revenue");
  await page.getByRole("heading", { name: "Subscription revenue" }).waitFor();
  await page
    .getByRole("region", { name: "Indicator usage" })
    .getByText("SP.POP.TOTL", { exact: true })
    .waitFor();
  const planForm = page.locator(".billing form").last();
  await planForm.getByLabel("Recurring price").fill("120");
  await planForm.getByLabel("Currency").selectOption("USD");
  await planForm.getByLabel("Billing interval").selectOption("year");
  await planForm.getByLabel(/Include benchmark/).check();
  await planForm.getByLabel(/Offer this plan/).check();
  await planForm.getByLabel(/I approve/).check();
  await click("Save Institution plan");
  await page.getByText("Institution · Offered").waitFor();
  await audit.check(page, "revenue");
  await page.screenshot({ path: ".local/revenue.png", fullPage: true });
  await click("Monitoring");
  await page.getByText("System monitoring").waitFor();
  await audit.check(page, "monitoring");
  await page.screenshot({ path: ".local/monitoring.png", fullPage: true });
  await click("Roles");
  await page.getByText("Score assigned nominations").waitFor();
  await click("Accounts");
  await page.getByLabel("Filter by").selectOption("email");
  await page.locator("input[name=value]").fill(member.email);
  await click("Apply filter");
  await page
    .locator(".adminRow")
    .filter({ hasText: member.email })
    .getByText("Manage access")
    .click();
  await page.getByLabel("New role").selectOption("Editor");
  await page
    .getByLabel("Reason for audit")
    .fill("Approved editorial appointment");
  await page.getByLabel(/I authorize this change/).check();
  await click("Confirm change");
  await page.getByText("Editor · Enabled").waitFor();
  await click("Security audit");
  await click("Access decisions");
  await page.getByText("Approved editorial appointment").waitFor();
  await page.getByText(/Digest verified/).click();
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.goto(base + "/admin/monitoring");
  await page.getByText("System monitoring").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1280, height: 920 });
  await click("Research Director");
  await click("AI costs");
  await page.getByRole("heading", { name: "Spending controls" }).waitFor();
  await audit.check(page, "ai-costs");
  await previewHeartbeat(lab, {
    ...sampleAI,
    hosts: new Set(["publisher.example"]),
    articleHosts: new Set(["publisher.example"]),
    mode: "preview",
  });
  await click("Original research");
  await page.getByText(/selected .* validated drafts/).waitFor();
  await page.getByRole("heading", { name: "Pilot readiness" }).waitFor();
  await page.getByText("Screening review", {exact:true}).click();
  await click("Review Held");
  await page.getByText(/Held . current checks/).waitFor();
  await click("Review Excluded");
  await page.getByText(/Excluded . current checks/).waitFor();
  await click("Return to leads");
  await page.getByText("Screening review", {exact:true}).click();
  await page.getByText(/Publisher discovery ·/).click();
  await page.getByLabel("Discovery filter").selectOption("Institutional");
  await page
    .getByText("Eligible geography and screening results", { exact: true })
    .click();
  await page.getByText("Permission history", { exact: true }).click();
  await page.getByText(/Publisher permissions ·/).click();
  await page.getByLabel("Filter decisions").selectOption("Requested");
  await page.getByLabel("Required licence").selectOption("CC BY 3.0");
  await page.getByRole("heading", { name: "Research productivity" }).waitFor();
  await page.getByText(/Archive leads ·/).click();
  await page.getByText("Institutional directory", { exact: true }).click();
  await page.getByText(/Metadata signals ·/).click();
  await page.getByText(/Priority sources ·/).click();
  await page.getByText(/Candidate shortlist · 0/).waitFor();
  await page.getByLabel("Evidence coverage").selectOption("Publication");
  await page
    .getByLabel(/Publication URLs/)
    .fill("https://publisher.example/first");
  await page
    .getByLabel("Attribution requirements")
    .fill("Include the credited author");
  await page
    .getByLabel("Exceptions and exclusions")
    .fill("Exclude syndicated stories");
  await page.getByLabel("Publisher hostname").fill("publisher.example");
  await page
    .getByLabel("Rights evidence URL")
    .fill("https://publisher.example/license");
  await page
    .getByLabel("Permission expiry", { exact: true })
    .fill("2035-01-01");
  await page.getByLabel("Permission status").selectOption("Approved");
  await page.getByLabel("Required licence").selectOption("CC BY 4.0");
  for (const purpose of [
    "discovery",
    "metadata",
    "retrieval",
    "cache",
    "AI",
    "translation",
    "commercial",
    "republication",
  ])
    await page
      .getByRole("group", { name: "Permitted uses for original research" })
      .getByLabel(purpose, { exact: true })
      .check();
  await page.getByLabel(/I checked the evidence and exceptions/).check();
  await click("Save permission");
  await page.getByText(/Publisher permissions · 1/).waitFor();
  const historyPanel = page
    .locator("details")
    .filter({ has: page.getByText("Permission history", { exact: true }) })
    .last();
  if (!(await historyPanel.evaluate((el) => el.open)))
    await page.getByText("Permission history", { exact: true }).click();
  await page
    .getByText(/Include the credited author.*Exclude syndicated stories/)
    .waitFor();
  await page.getByText(/Publisher permissions · 1/).click();
  await page.getByText(/All uses recorded/).waitFor();
  await page.getByLabel("Preview limit").selectOption("5");
  await page.getByLabel(/I reviewed publisher permissions/).check();
  await click("Start preview");
  await page.getByText(/Active · 0 \/ 5 checks/).waitFor();
  await page.getByText(/Preview quality ·/).click();
  await page.getByText("No preview samples recorded.").waitFor();
  await page.getByText("Skipped before allocation").waitFor();
  await page.getByText(/Open licence leads ·/).click();
  await page.getByText("Publisher policies to review").waitFor();
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1280, height: 920 });
  await click("Stop preview");
  await page.getByText(/Stopped · 0 \/ 5 checks/).waitFor();
  assert.equal(await lab.db.count("charges"), 0);
  await lab.db.remove("workers", "test");
  await page.getByText(/Official observations ·/).click();
  await page.getByLabel("Official provider").selectOption("AU");
  await page.getByLabel("Dataset and table reference").fill("Table 2");
  await page.getByLabel("Official dataset URL").fill("https://au.int/example");
  await page.getByLabel("Dataset rights URL").fill("https://au.int/terms");
  await page.getByLabel("Dataset permission expiry").fill("2035-01-01");
  await page.getByLabel("AU country code", { exact: true }).fill("GHA");
  await page.getByLabel("Reporting year", { exact: true }).fill("2025");
  await page.getByLabel("Registry indicator code").fill("EG.ELC.ACCS.ZS");
  await page.getByLabel("Exact source unit").fill("%");
  await page.getByLabel("Official value").fill("30");
  await page.getByLabel(/I checked primary ownership/).check();
  await click("Register observation");
  await page.getByText(/Official observations · 1 current/).waitFor();
  await page.getByText("News reservations", { exact: true }).click();
  await page.getByText("No reservations on this page.").waitFor();
  await page.getByText("Batch receipt lookup", { exact: true }).click();
  await page.getByRole("button", { name: "Queue receipt checks" }).waitFor();
  await click("News & sources");
  await page.getByText("Register a source").click();
  await page.getByLabel("Publisher or provider").fill("Example press");
  await page.getByLabel("Collection scope").selectOption("SEN");
  await page
    .getByLabel("Public HTTPS address")
    .fill("https://press.example/rss");
  await click("Add for review");
  await page.getByRole("heading", { name: "Example press" }).waitFor();
  await page.getByLabel("Source language(s)").fill("English");
  await page
    .getByLabel("Collection rights and terms reference")
    .fill("Fixture agreement");
  await page.getByLabel(/I checked the publisher/).check();
  await click("Approve collection");
  await page.getByText("Suspend collection").waitFor();
  await audit.check(page, "news");
  await click("News inbox");
  await page.getByText("No matching news items.").waitFor();
  await newsTick(lab.db, sampleFeed, lab.clock(), sampleAI);
  await click("Refresh list");
  await page
    .getByRole("heading", { name: "Projet solaire au Sénégal" })
    .waitFor();
  await page.getByText("AI analysis · Queued").waitFor();
  await audit.check(page, "news-inbox");
  await page.getByText("Public portal · Private", { exact: true }).click();
  await page.getByLabel(/rights to release this headline/).check();
  await click("Publish headline");
  await page.getByText("Public portal · Public", { exact: true }).waitFor();
  const management = page
    .locator("details")
    .filter({ has: page.getByText("Manage public releases", { exact: true }) })
    .first();
  await page.getByText("Manage public releases", { exact: true }).click();
  await management.getByText("Public portal · Public", { exact: true }).click();
  await management.getByLabel(/I confirm withdrawal/).check();
  await management
    .getByRole("button", { name: "Withdraw from portal" })
    .click();
  await page.getByText("No active releases.").waitFor();
  await page.getByText("Manage public releases", { exact: true }).click();
  await page.getByText("Public portal · Withdrawn", { exact: true }).waitFor();
  await lab.act({ action: "ai", value: true });
  await analysisTick(lab.db, sampleAI, async () => sampleResponse(), lab.clock);
  await lab.act({ action: "ai", value: false });
  await click("Refresh list");
  await page.getByText("Arabic translation").waitFor();
  await page.getByText("30 familles", { exact: true }).waitFor();
  await page.getByText(/Goal 7 · Climate resilience/).waitFor();
  await audit.check(page, "news-analysis");
  await click("Research quality");
  await page.getByText(/1 job on this page · 1 indexed/).waitFor();
  await page.getByLabel("Analysis state").selectOption("Rejected");
  await page.getByText(/0 jobs on this page/).waitFor();
  await audit.check(page, "research-quality");
  await click("Refresh audit");
  await page.getByText("Refresh audit · 827 indicators").waitFor();
  await audit.check(page, "refresh-audit");
  await click("Refresh audit");
  await lab.act({
    action: "newsRegister",
    country: "SEN",
    kind: "Feed",
    name: "Second publisher",
    url: "https://second.example/rss",
  });
  const [second] = await lab.db.list("newsSources", { state: "Pending" });
  await lab.act({
    action: "newsApprove",
    state: second.state,
    id: second.$id,
    consent: true,
    language: "French",
    rights: "Fixture agreement",
  });
  const hosts = new Set(["second.example"]);
  const cfg = { ...sampleAI, hosts };
  await newsTick(lab.db, { ...sampleFeed, hosts }, lab.clock(), cfg);
  await lab.act({ action: "ai", value: true });
  await analysisTick(lab.db, cfg, async () => sampleResponse(), lab.clock);
  await lab.act({ action: "ai", value: false });
  await click("Project histories");
  await page
    .getByText(/2 reports · 2 publisher domains · 1 possible copy/)
    .waitFor();
  await page.getByText("Report timeline · newest first").click();
  await page.getByText(/Repeated wording/).waitFor();
  await audit.check(page, "project-histories");
  await click("Investigate evidence");
  await page.getByRole("heading", { name: "Source credibility" }).waitFor();
  const reviewForm = page.locator(".sourceReview").first();
  await reviewForm.locator("summary").click();
  await reviewForm.getByLabel("Editorial owner").fill("Fixture press");
  await reviewForm
    .getByLabel("Underlying source URL")
    .fill("https://press.example/original");
  await reviewForm.getByLabel("Reporting period", { exact: true }).fill("2026");
  await reviewForm.getByLabel("Origin type").selectOption("Original");
  await reviewForm.getByLabel("Publisher and owner confirmed").check();
  await reviewForm.getByLabel("Review note").fill("Checked the test register");
  await audit.check(page, "evidence-review");
  await click("Save source assessment");
  await page.getByText(/Credibility 25\/100/).waitFor();
  await click("Back to histories");
  const scenario = await evidenceLab();
  for (const report of (await scenario.read()).reports)
    await scenario.rate(report, {
      documented: ["beneficiaries", "stage", "implementer"],
    });
  await scenario.db.add("institutions", key("institution", "GHA", "EN-01"), {
    country: "GHA",
    registry: "EN-01",
    name: "Énergie Ltd",
    category: "Energy",
    state: "Indexed",
  });
  newsLab = scenario;
  await click("Development progress");
  await page.getByText(/No current verified indicators/).waitFor();
  await click("Project histories");
  await page
    .getByText(/Coastal Solar Phase 1/)
    .first()
    .waitFor();
  await click("Investigate evidence");
  await page.getByText("Verify delivery and target").click();
  await page.getByLabel(/Registry ID for/).fill("EN-01");
  await page.getByLabel("Baseline (families)").fill("10");
  await page.getByLabel("Period target (families)").fill("50");
  await page
    .getByRole("combobox", { name: /Agenda 2063 goal/ })
    .selectOption("7");
  await page.getByLabel("Registry alignment").selectOption("EG.FEC.RNEW.ZS");
  await page
    .getByLabel("Project contribution to this indicator")
    .fill("Renewable energy connections to households.");
  await page.getByLabel(/I checked the evidence for this link/).check();
  await page
    .getByLabel("Baseline and target source")
    .fill("https://data.example/plan");
  await page
    .getByLabel("Verification note")
    .fill("Compared against project return");
  await page.getByLabel(/I checked actual delivery/).check();
  await click("Verify indicator");
  await page.locator(".targetScore").getByText("50/100").waitFor();
  await click("Development progress");
  await page.getByLabel("Reporting year", { exact: true }).fill("2026");
  await page
    .getByRole("heading", { name: "Project impact", exact: true })
    .waitFor();
  await page.getByText(/beneficiaries · 30 families/).click();
  await audit.check(page, "development-progress");
  await click("Live intelligence");
  await page.getByLabel("Intelligence year").fill("2026");
  const desk = page.locator(".liveDesk");
  await desk.getByRole("button", { name: "Ghana 50/100" }).waitFor();
  assert.equal(await desk.locator("path[data-country]").count(), 55);
  await desk.locator('path[data-country="GHA"]').press("Enter");
  await desk.getByText("Rank 1 · 50/100").waitFor();
  await desk.getByRole("checkbox", { name: /Énergie Ltd/ }).check();
  await click("Zoom in");
  await click("Reset map");
  await audit.check(page, "live-intelligence");
  await desk.screenshot({ path: ".local/live-intelligence.png" });
  const updated = page.waitForResponse((r) =>
    r.url().includes("view=continental"),
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  assert.equal((await updated).status(), 200);
  await click("Aspirations");
  await desk
    .locator(".goalRows")
    .getByText(/Inclusive prosperity/)
    .waitFor();
  await desk
    .getByRole("combobox", { name: "Reporting interval" })
    .selectOption("-Q1");
  await desk.getByText(/No verified project scores/).waitFor();
  await desk
    .getByRole("combobox", { name: "Reporting interval" })
    .selectOption("");
  await desk.getByText("Rank 1 · 50/100").waitFor();
  await click("Intelligence briefings");
  await page.getByLabel("Briefing year").fill("2026");
  await page
    .getByRole("combobox", { name: "Briefing country" })
    .selectOption("GHA");
  await page.getByRole("heading", { name: "Country briefing" }).waitFor();
  await page
    .getByRole("combobox", { name: "Implementing institution" })
    .selectOption(key("institution", "GHA", "EN-01"));
  await page.getByRole("heading", { name: "Institution briefing" }).waitFor();
  await page.getByText(/Projection withheld/).waitFor();
  await page.getByText(/Evidence and sources/).click();
  const briefDownload = page.waitForEvent("download");
  await click("Download briefing");
  assert.match(
    (await briefDownload).suggestedFilename(),
    /^agenda-brief-2026-.*\.txt$/,
  );
  await click("Monitor this briefing");
  await page.getByRole("button", { name: "Stop watch" }).waitFor();
  await audit.check(page, "intelligence-briefings");
  await click("Stop watch");
  await page.getByText("No active watches.").waitFor();
  const [metric] = (await scenario.read()).indicators;
  await scenario.act({
    ...metric.benchmark,
    action: "newsImpact",
    confirmed: true,
    registry: "EN-01",
    id: metric.id,
    note: "Rechecked primary record",
  });
  await click("Download briefing");
  await page
    .getByText(/Evidence changed. Review the refreshed briefing/)
    .waitFor();
  await click("Live intelligence");
  await page.getByLabel("Intelligence year").fill("2026");
  await desk.getByRole("button", { name: "Ghana 50/100" }).waitFor();
  await scenario.rate((await scenario.read()).reports[0], {
    kind: "Syndicated",
  });
  await click("Refresh intelligence");
  await desk.getByText(/No verified project scores/).waitFor();
  newsLab = lab;
  await click("Missions");
  await page
    .getByLabel("Research objective")
    .fill("Electricity access in Nigeria");
  await page.locator("select[name=country]").selectOption("NGA");
  await page.locator("select[name=days]").selectOption("7");
  await page.locator("input[name=discovery]").check();
  await click("Queue investigation");
  await page.locator("details.mission > summary").click();
  await page
    .getByText(/Reported level 62.5/)
    .first()
    .waitFor();
  await mkdir(".local", { recursive: true });
  await audit.check(page, "director");
  await page.screenshot({ path: ".local/director.png", fullPage: true });
  await click("Evidence");
  await page
    .getByText(/Example registry/)
    .first()
    .click();
  await page.getByLabel("Evidence decision").selectOption("Verified");
  await page.getByLabel("Verification note").fill("Checked sample register");
  await page.getByRole("button", { name: /Record decision/ }).click();
  await page.getByText("No documents awaiting verification.").waitFor();
  await click("Institutions");
  await page
    .getByRole("heading", { name: "Sample Energy Cooperative" })
    .waitFor();
  await click("Reports");
  await page.getByText(/Recheck required/).click();
  await click("Run again with current evidence");
  await page.getByText(/Rules-based draft/).click();
  await page
    .getByText(/Village grid pilot/)
    .first()
    .waitFor();
  await audit.check(page, "reports");
  await page.screenshot({ path: ".local/reports.png", fullPage: true });
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click("Schedules");
  await click("Stop schedule");
  await page.getByText("Resume schedule").waitFor();
  await click("Operations");
  await page.getByText("AI reliability", { exact: true }).click();
  await page.getByRole("heading", { name: "Recovery history" }).waitFor();
  await click("Pause all processing");
  await page.getByText("Resume processing").waitFor();
  await page.setViewportSize({ width: 1280, height: 900 });
  await click("Impact assessments");
  await page.getByText("Open an assessment", { exact: true }).click();
  await page.locator("select[name=anchor]").selectOption({ index: 1 });
  await page.getByLabel("Outcome alignment").selectOption("EG.ELC.ACCS.ZS");
  await page.getByLabel("Project unit").fill("households");
  await page.getByLabel("Project baseline").fill("10");
  await page.getByLabel("Project target", { exact: true }).fill("50");
  await page.getByLabel(/I checked the documented link/).check();
  await page.getByLabel("Method rationale").fill("Pilot method for review");
  await page.getByLabel(/I verified institutional identity/).check();
  await click("Freeze methodology and open");
  const chooseCycle = async () => {
    await page
      .getByLabel("Project and reporting year")
      .locator("option")
      .nth(1)
      .waitFor({ state: "attached" });
    await page
      .getByLabel("Project and reporting year")
      .selectOption({ index: 1 });
  };
  await chooseCycle();
  await page.getByText("Score withheld").waitFor();
  await page
    .getByText(/National reference for NGA/)
    .first()
    .waitFor();
  await click("Create draft");
  await page.getByText(/Institution · en · v1 · Draft/).waitFor();
  await audit.check(page, "assessment");
  await page.screenshot({ path: ".local/assessment.png", fullPage: true });
  site.me = {
    ...member,
    id: "editor",
    verified: true,
    mfa: true,
    role: "Editor",
    permissions: ["review"],
  };
  await page.goto(base + "/admin");
  await click("Impact assessments");
  await chooseCycle();
  await page.getByText(/Institution · en · v1 · Draft/).click();
  await page.getByLabel(/I checked language/).check();
  await click("Approve questionnaire");
  await page.getByText(/Institution · en · v1 · Open/).waitFor();
  site.me = { ...member, verified: true };
  await page.goto(base + "/participate");
  await chooseCycle();
  await page
    .getByLabel("Your contribution")
    .fill("Observed equipment at the project site.");
  await page.getByLabel(/I consent to private review and use/).check();
  await click("Submit for review");
  await page.getByText(/Observation · Pending/).waitFor();
  await audit.check(page, "participation");
  await page.screenshot({ path: ".local/participation.png", fullPage: true });
  await page.getByText(/Institution · en · v1 · Open/).click();
  const form = page.locator("form").filter({ hasText: "Send answers" });
  for (const field of await form.locator("textarea").all())
    await field.fill("Sample aggregate observation");
  await form.locator("input[type=number]").fill("34");
  await form.locator("select").selectOption("no");
  await form.locator("input[type=checkbox]").check();
  await click("Send answers");
  await page.getByText(/Response · Pending/).waitFor();
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  const selectRound = async () => {
    await page.goto(base + "/awards");
    await page.getByLabel("Award round").selectOption(award.round);
  };
  await page.goto(base + "/press/en");
  await page.getByText(/Award recipient 2027/).waitFor();
  await audit.check(page, "press-room");
  await page
    .locator(".pressLink")
    .filter({ hasText: "Nigeria" })
    .first()
    .click();
  await page.getByRole("link", { name: "العربية" }).click();
  await page.getByText("تنزيل النص").waitFor();
  assert.equal(
    await page
      .locator("article.pressBody, .pressRoom article")
      .first()
      .evaluate((el) => getComputedStyle(el).direction),
    "rtl",
  );
  await audit.check(page, "arabic-press");
  await page.goto(base + "/hall-of-fame");
  await page.getByLabel("Search winners").fill("Énergie");
  await page.getByText("1 matching awards").waitFor();
  await audit.check(page, "hall-of-fame");
  await page.getByText("View certified results →").click();
  await page.getByRole("heading", { name: "Certified results" }).waitFor();
  await page
    .locator(".certificateArt")
    .evaluate(async (img) => await img.decode());
  await audit.check(page, "award-certificate");
  await page.screenshot({
    path: ".local/phase35-certificate.png",
    fullPage: true,
  });
  const originalRound = award;
  award = await automaticAwards();
  award.go("start");
  await award.tick();
  await award.screen();
  award.go("open");
  await selectRound();
  await page.getByText("Automatic nominations", { exact: true }).waitFor();
  await page.getByText(/Impact score 50/).click();
  await page.getByText("Review institutional evidence →").waitFor();
  await audit.check(page, "automatic-award");
  await page.getByLabel(/I am eligible/).check();
  await click("Confirm vote for Énergie Ltd · 2026 development performance");
  await page.getByText(/Ballot recorded · Held/).waitFor();
  award = originalRound;
  await selectRound();
  await page.getByText(/Impact score 80/).click();
  await audit.check(page, "hosted-awards");
  await page.screenshot({ path: ".local/hosted-awards.png", fullPage: true });
  await page.getByLabel(/I am eligible/).check();
  await click("Confirm vote for Village grid pilot");
  await page.getByText(/Ballot recorded · Valid/).waitFor();
  await selectRound();
  await page.getByText(/Ballot recorded · Valid/).waitFor();
  assert.equal(
    await page.getByRole("button", { name: /Confirm vote/ }).count(),
    0,
  );
  award.go("close");
  site.me = {
    ...member,
    verified: true,
    mfa: true,
    role: "Judge",
    permissions: judge.permissions,
    id: judge.account,
  };
  await selectRound();
  await page
    .getByLabel("Rationale and source locator")
    .fill("Verified against the cited register entry.");
  for (const field of await page.locator("input[name=points]").all())
    await field.fill("80");
  await page.getByLabel(/I reviewed the cited/).check();
  await click("Submit independent marks");
  await page
    .getByRole("button", { name: "Submit independent marks" })
    .waitFor({ state: "detached" });
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const [verified] = await lab.db.list("leads", { state: "Verified" });
  await lab.act(
    { action: "publishSource", id: verified.$id, consent: true },
    { account: "publisher", permissions: ["review"] },
  );
  site.records = await publicRecords(lab.db);
  site.me = null;
  await page.goto(base + "/institutions");
  await page
    .getByText("Sample Energy Cooperative", { exact: true })
    .first()
    .click();
  await page.getByText(/2024 · Example registry/).click();
  await page.getByText(/View national context/).click();
  await page.getByText("National level").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByLabel("Geography").selectOption("AFR");
  await page.getByText("Reporting median").waitFor();
  await audit.check(page, "continental");
  await page.screenshot({ path: ".local/continental.png", fullPage: true });
  await page.goto(base + "/intelligence");
  const live = page.locator(".dispatches");
  await live.locator(".league").getByText("Énergie Ltd").waitFor();
  const indicatorFilter = live.getByLabel(
    "Institutional performance indicator",
  );
  await indicatorFilter.selectOption("SP.POP.TOTL");
  await live.getByText(/No eligible institutions/).waitFor();
  await indicatorFilter.selectOption("EG.FEC.RNEW.ZS");
  await live.locator(".league").getByText("Énergie Ltd").waitFor();
  await live.getByRole("button", { name: "Ghana 50/100" }).press("Enter");
  await live.getByText(/Open country profile/).waitFor();
  assert.equal(await live.locator(".stream article a[target]").count(), 1);
  await live.screenshot({ path: ".local/public-releases.png" });
  await audit.check(page, "public-releases");
  await live.getByText(/Open country profile/).click();
  await page.waitForURL(/countries\/GHA/);
  await page.getByRole("heading", { name: "Country progress" }).waitFor();
  await page.locator(".dispatches .league").getByText("Énergie Ltd").waitFor();
  await audit.check(page, "country-releases");
  await dispatches.act(
    { ...dispatches.release, version: 2, withdraw: true },
    dispatches.publisher,
  );
  await click("Refresh releases");
  await page.getByText(/No eligible institutions/).waitFor();
  site.me = { ...member, verified: true };
  await page.goto(base + "/institutions/" + site.records[0].id);
  await page.getByText("Submit evidence", { exact: true }).click();
  {
    const form = page
      .locator("details[open] form")
      .filter({ hasText: "Describe the source" });
    await form
      .getByLabel("Record to review")
      .selectOption(site.records[0].projectId);
    await form
      .getByLabel("Describe the source")
      .fill("Example delivery receipt");
    await form
      .getByLabel("Public source URL")
      .fill("https://registry.example/project");
    await form.locator("[name=consent]").check();
    await audit.check(page, "institutional-participation");
    await form.getByRole("button", { name: "Send for review" }).click();
    await page.getByText("Changes saved.").waitFor();
    assert.equal(contribution.target, site.records[0].projectId);
    assert.equal(contribution.consent, true);
  }
  site.me = null;
  await page.goto(base + "/ask");
  await page
    .getByLabel("Your question")
    .fill("Electricity in Nigeria and Ghana 2019 to 2024");
  await click("Ask");
  await page.locator(".response").getByText(/62.5%/).first().waitFor();
  await audit.check(page, "ask");
  await page.screenshot({ path: ".local/ask.png", fullPage: true });
  await page.getByLabel("Answer language").selectOption("ar");
  await page
    .locator('[dir="rtl"] .response')
    .getByText(/نيجيريا/)
    .first()
    .waitFor();
  await page.locator(".examples button").last().click();
  await click("اسأل");
  await page
    .locator(".response")
    .first()
    .getByText(/البنية التحتية القارية/)
    .waitFor();
  await page.getByLabel("لغة الإجابة").selectOption("fr");
  await page
    .locator(".response")
    .first()
    .getByText(/Infrastructures continentales/)
    .waitFor();
  await page.getByLabel("Langue de réponse").selectOption("ar");
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await audit.check(page, "arabic");
  await page.goto(base + "/ask");
  await page.getByLabel("Research indicator").selectOption("SP.POP.TOTL");
  await page.getByLabel("Your question").fill("Nigeria 2019 to 2024");
  await click("Ask");
  await page
    .locator(".studyResult")
    .getByText(/Exploratory linear projection/)
    .waitFor();
  await audit.check(page, "indicator-research");
  await page.getByLabel("Research indicator").selectOption("");
  await page.getByLabel("Your question").fill("GDP per capita in Kenya 2022");
  await click("Ask");
  await page
    .locator(".response")
    .first()
    .getByText(/NY.GDP.PCAP.CD/)
    .waitFor();
  audit.finish(41);
  assert.deepEqual(errors, []);
  console.log(
    "Production HTTP offline checks and simulated Appwrite browser workflow passed.",
  );
} finally {
  await browser?.close();
  http.close();
  http.closeAllConnections();
}
