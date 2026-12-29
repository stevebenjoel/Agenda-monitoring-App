import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./hosted-fixture.mjs";
import { appendRegistrations } from "../backend/participation.mjs";
import { desk, publishedDesk, applyInstitution } from "../backend/desk.mjs";
import { deskTick } from "../backend/desk-worker.mjs";
import { roles } from "../backend/administration.mjs";
import { emailChannel } from "../backend/notifications.mjs";
import { server } from "../backend/server.mjs";
import { once } from "node:events";
async function setup() {
  const { db, clock } = fixture();
  const staff = {};
  for (const [account, role] of Object.entries({
    sam: "Administrator",
    jo: "Editor",
    eve: "VerificationOfficer",
    lee: "FieldOfficer",
    ben: "Member",
  })) {
    const profile = { role, name: account, disabled: false, removal: false };
    await db.add("profiles", account, profile);
    staff[account] = { account, profile, permissions: roles[role] };
  }
  return { db, clock, act: (name, x) => desk(db, staff[name], x, clock()) };
}
const org = {
  action: "create",
  kind: "Institution",
  country: "NGA",
  reference: "NG-1",
  title: "Example Initiative",
  stage: "Nonprofit",
  summary: "Verified public information",
  occurred: "2025-01-01",
  source: "https://example.org/reports",
};
test("case review separates submitter, verifier and publisher; withdrawal hides dependent projects", async () => {
  const { db, act } = await setup();
  await assert.rejects(act("ben", org));
  await assert.rejects(act("lee", org));
  const { id } = await act("sam", org);
  const change = (actor, action, revision, which = id) =>
    act(actor, {
      action,
      id: which,
      revision,
      confirm: true,
      note: "Internal review only",
    });
  await change("sam", "Submit", 1);
  await assert.rejects(change("sam", "Approve", 2));
  await change("jo", "Approve", 2);
  await assert.rejects(change("jo", "Publish", 3));
  await assert.rejects(change("eve", "Publish", 2));
  await change("eve", "Publish", 3);
  const live = await publishedDesk(db, "Institution");
  assert.equal(live.items.length, 1);
  assert.ok(!JSON.stringify(live).includes("Internal review"));
  assert.ok(!("owner" in live.items[0]));
  const project = await act("sam", {
    ...org,
    kind: "Project",
    parent: id,
    stage: "Funded",
  });
  await change("sam", "Submit", 1, project.id);
  await change("jo", "Approve", 2, project.id);
  await change("eve", "Publish", 3, project.id);
  assert.equal(await db.count("projects"), 1);
  assert.equal((await publishedDesk(db, "Project")).items.length, 1);
  const records = [];
  await appendRegistrations(db, records);
  assert.equal(records[0].timeline[0].title, org.title);
  assert.ok(!JSON.stringify(records).includes("Internal review"));
  await change("eve", "Withdraw", 4);
  const hidden = [];
  await appendRegistrations(db, hidden);
  assert.equal(hidden.length, 0);
  assert.equal((await publishedDesk(db, "Project")).items.length, 0);
});
test("worker checks current role and preserves spending pause", async () => {
  const { db, act, clock } = await setup();
  const request = {
    action: "run",
    task: "Search archive",
    argument: "Nigeria",
  };
  await assert.rejects(act("jo", request));
  const { id } = await act("sam", request);
  await assert.rejects(act("sam", request));
  await db.patch("profiles", "sam", { disabled: true });
  await deskTick(db, null, clock);
  assert.equal((await db.get("deskRuns", id)).state, "Stopped");
  assert.equal(await db.count("charges"), 0);
});
test("mail uses Appwrite without new credentials", () => {
 const sdk={users:{},messaging:{}};
 assert.equal(emailChannel({AGENDA_EMAIL_ENABLED:"true",SITE_ORIGIN:"https://example.org"},sdk).messaging,sdk.messaging);
});
test("public service redirects admin pages and refuses staff API; admin requires same-origin JSON", async () => {
  for (const surface of ["public", "admin"]) {
    const c = { surface, adminOrigin: "https://staff.example" };
    const http = server(c, {
      desk: async (_, body) => ({ action: body.action }),
    });
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    try {
      c.origin = "http://127.0.0.1:" + http.address().port;
      const page = await fetch(
        c.origin + (surface === "public" ? "/admin/operations" : "/"),
        { redirect: "manual" },
      );
      assert.equal(
        page.headers.get("location"),
        surface === "public" ? c.adminOrigin + "/admin/operations" : "/admin",
      );
      const req = (origin) =>
        fetch(c.origin + "/api/admin/desk", {
          method: "POST",
          headers: { origin, "Content-Type": "application/json" },
          body: JSON.stringify({ op: "desk", action: "list" }),
        });
      assert.equal(
        (await req(c.origin)).status,
        surface === "admin" ? 200 : 404,
      );
      assert.equal(
        (await req("https://untrusted.example")).status,
        surface === "admin" ? 403 : 404,
      );
    } finally {
      http.closeAllConnections();
      http.close();
    }
  }
});

test("member applications require consent, can be returned and revised by staff", async () => {
  const { db, act, clock } = await setup();
  const applicant = { account: "ben", verified: true };
  await assert.rejects(applyInstitution(db, applicant, org, clock()));
  const { id } = await applyInstitution(
    db,
    applicant,
    { ...org, consent: true },
    clock(),
  );
  const note = "Please clarify the name";
  await act("jo", { id, action: "Return", revision: 1, note });
  await act("sam", {
    ...org,
    id,
    action: "Revise",
    title: "Revised public name",
    revision: 2,
    note,
  });
  assert.equal((await db.get("deskCases", id)).title, "Revised public name");
  await assert.rejects(act("ben", { action: "list" }));
  assert.equal((await publishedDesk(db, "Institution")).items.length, 0);
});
test("admin search returns matching links without paid processing", async () => {
  const { db, act, clock } = await setup();
  await db.add("newsStories", "demo", {
    title: "Nigeria transport",
    summary: "Transport development",
    url: "https://example.org/transport",
    country: "NGA",
    publisherUrl: "https://example.org",
    published: "2025-01-01",
    source: "demo",
    seen: new Date(clock()).toISOString(),
    digest: "abc",
  });
  await act("sam", {
    action: "run",
    task: "Search archive",
    argument: "transport",
  });
  await deskTick(db, null, clock);
  const { runs } = await act("sam", { action: "runs" });
  assert.equal(runs[0].links[0].id, "demo");
  assert.equal(await db.count("charges"), 0);
});
