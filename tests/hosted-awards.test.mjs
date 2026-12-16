import test from "node:test";
import assert from "node:assert/strict";
import { awardView } from "../backend/award-view.mjs";
import {
  awardsLab,
  user,
  voter,
  review,
  integrity,
  judge,
  judge2,
  audit,
  trustee,
  note,
} from "./awards-fixture.mjs";
test("offline gate, independent screening, private nominations and frozen deadlines", async () => {
  const { view, act, f, nominate, screen, go } = await awardsLab(false);
  assert.deepEqual(await awardView(f.db, null), { enabled: false });
  assert.equal((await view()).round.entries.length, 0);
  await assert.rejects(act(voter, nominate));
  await assert.rejects(act({ ...voter, permissions: ["review"] }, screen));
  await assert.rejects(act(f.admin, screen));
  await act(review, screen);
  assert.equal((await view()).round.entries.length, 0);
  go("open");
  assert.equal((await view()).round.entries[0].card.score, 80);
  await assert.rejects(act(review, screen));
  await assert.rejects(act(voter, nominate));
});
test("short-lived per-account vote token, duplicate submission, concealed tally and stale assessment block", async () => {
  const { view, act, f, ballot, go } = await awardsLab();
  let vote = await ballot(voter);
  await assert.rejects(act(user("other"), vote));
  await assert.rejects(act({ ...voter, verified: false }, vote));
  f.advance(600001);
  await assert.rejects(act(voter, vote));
  vote = await ballot(voter);
  await Promise.all([act(voter, vote), act(voter, vote)]);
  assert.equal(await f.db.count("ballots"), 1);
  assert.ok((await view(voter)).round.receipt.hash);
  assert.doesNotMatch(
    JSON.stringify(await view()),
    /receipt|pseudonym|votes|juror-one|voter-one/,
  );
  const other = user("other"),
    second = await ballot(other);
  await f.command({
    action: "evidence",
    id: f.anchor,
    decision: "Revoked",
    note,
  });
  assert.ok((await view()).round.blocked);
  await assert.rejects(act(other, second));
  go("close");
  await assert.rejects(act(voter, vote));
});
test("held vote, appeal, cited jury quorum, independent audit, dual approval, scheduled release and revocation", async () => {
  const { view, act, f, ballot, score, go, assessment } = await awardsLab();
  for (let i = 0; i < 6; i++) {
    const u = user("member" + i);
    await act(u, await ballot(u));
  }
  const u = user("member5"),
    receipt = (await view(u)).round.receipt;
  assert.equal(receipt.status, "Held");
  go("close");
  assert.equal((await view(integrity)).round.holds.length, 1);
  await assert.rejects(
    act(
      { ...u, permissions: ["integrity"] },
      { action: "Accept", id: receipt.id, note },
    ),
  );
  await act(u, { action: "appeal", id: receipt.id, note });
  await assert.rejects(act(user("unassigned", "judge"), score));
  await assert.rejects(act(judge, { ...score, citation: "invented" }));
  await act(judge, score);
  await assert.rejects(act(judge, score));
  await act(judge2, score);
  await act(user("juror-three", "judge"), { ...score, recused: true });
  go("appeals");
  await assert.rejects(act(audit, { action: "audit" }));
  const queue = (await view(integrity)).round;
  assert.equal(queue.holds.length, 1);
  assert.equal(queue.holds[0].choice, undefined);
  await act(integrity, { action: "Accept", id: receipt.id, note });
  await act(integrity, { action: "Resolve", id: queue.appeals[0].id, note });
  await assert.rejects(act(f.admin, { action: "audit" }));
  await act(audit, { action: "audit" });
  const approval = { action: "approve", pick: assessment, note };
  await act(f.admin, approval);
  await assert.rejects(act(f.admin, approval));
  await act(trustee, approval);
  await assert.rejects(act(f.admin, { action: "publish" }));
  assert.equal((await view()).round.results, undefined);
  go("ceremony");
  await act(f.admin, { action: "publish" });
  const result = (await view()).round;
  assert.equal(result.results[0].total, 83);
  assert.equal(result.results[0].votes, 6);
  assert.ok(result.citation);
  const original = await f.db.get("awardResults", result.id);
  await f.db.patch("awardResults", result.id, { body: "[]" });
  await assert.rejects(view());
  await f.db.patch("awardResults", result.id, { body: original.body });
  await act(f.admin, { action: "cancel", note });
  assert.equal((await view()).round.phase, "Revoked");
});
test("tampered ballots prevent certification", async () => {
  const { act, f, go, ballot } = await awardsLab();
  await act(voter, await ballot(voter));
  const [row] = await f.db.list("ballots");
  await f.db.patch("ballots", row.$id, { state: "Held" });
  go("appeals");
  await assert.rejects(act(audit, { action: "audit" }), /integrity/);
});
test("frozen shortlist cannot be rolled back to a signed pending version", async () => {
  const { f, view, id, act, screen, go } = await awardsLab(false);
  const original = await f.db.get("awardEntries", id);
  await act(review, screen);
  go("open");
  await f.db.patch("nominations", id, { state: "Pending" });
  await f.db.patch("awardEntries", id, original);
  await assert.rejects(view(), /Incomplete nominations/);
});
test("an established account is not held solely for high turnout and quorum failures prevent certification", async () => {
  const { view, act, go, ballot } = await awardsLab();
  for (let i = 0; i < 6; i++) {
    const u = user("existing" + i);
    u.profile.registered = "2024-09-01T00:00:00.000Z";
    await act(u, await ballot(u));
    assert.equal((await view(u)).round.receipt.status, "Valid");
  }
  go("appeals");
  await assert.rejects(act(audit, { action: "audit" }), /Jury quorum/);
});
