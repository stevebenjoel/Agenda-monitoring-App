import test from "node:test";
import assert from "node:assert/strict";
import { automaticAwards } from "./automatic-awards-fixture.mjs";
import {
  judge,
  judge2,
  user,
  integrity,
  review,
  audit,
  trustee,
  note,
} from "./awards-fixture.mjs";
import { shortlistPool } from "../backend/award-discovery.mjs";

test("annual nomination snapshot is signed, private, idempotent and eligibility gated", async () => {
  const { go, view, act, tick, f } = await automaticAwards();
  await tick();
  assert.equal(await f.db.count("nominations"), 0);
  go("start");
  await Promise.all([tick(), tick()]);
  await tick();
  assert.equal(await f.db.count("nominations"), 1);
  assert.equal((await view()).round.entries.length, 0);
  const r = (await view(review)).round;
  assert.equal(r.entries[0].card.score, 50);
  assert.equal(r.entries[0].card.projects, 1);
  assert.equal(r.discovery.nominated, 1);
  await assert.rejects(
    act(user("member"), {
      action: "nominate",
      assessment: r.entries[0].card.id,
      consent: true,
    }),
  );
  await assert.rejects(
    act(f.publisher, {
      action: "screen",
      id: r.entries[0].id,
      decision: "Shortlisted",
      consent: true,
      note,
    }),
  );
  for (const override of [
    { threshold: 51 },
    { minimumProjects: 2 },
    { category: "Healthcare" },
    { period: 2025 },
    { area: "Nigeria" },
  ]) {
    const other = await automaticAwards(override);
    other.go("start");
    await other.tick();
    assert.equal(await other.f.db.count("nominations"), 0);
  }
  const cards = new Map(
    Array.from({ length: 26 }, (_, i) => [
      i,
      { card: { id: String(i), score: i < 23 ? 90 : 80 } },
    ]),
  );
  assert.equal(shortlistPool(cards, () => true).selected.length, 23);
});
test("public ballot holds, independent judging, audit, publication and automatic withdrawal", async () => {
  const { go, view, act, tick, screen, manager, f } = await automaticAwards();
  go("start");
  await tick();
  const { id, card } = await screen();
  go("open");
  const member = user("public-voter");
  const { until, token } = (await view(member)).round;
  const vote = { action: "vote", consent: true, id, until, token };
  await assert.rejects(act(user("other"), vote));
  await act(member, vote);
  await act(member, vote);
  assert.equal(await f.db.count("ballots"), 1);
  const receipt = (await view(member)).round.receipt;
  assert.equal(receipt.status, "Held");
  assert.doesNotMatch(
    JSON.stringify(await view()),
    /public-voter|pseudonym|juror-one|EN-01|receipt/,
  );
  go("close");
  const mark = {
    action: "judge",
    id,
    recused: false,
    points: [80, 80, 80],
    citation: card.hash,
    note,
    consent: true,
  };
  await act(judge, mark);
  await assert.rejects(act(judge, mark));
  await act(judge2, mark);
  go("appeals");
  await assert.rejects(act(audit, { action: "audit" }));
  await act(integrity, { action: "Accept", id: receipt.id, note });
  await act(audit, { action: "audit" });
  for (const approver of [manager, trustee])
    await act(approver, { action: "approve", pick: card.id, note });
  go("ceremony");
  await act(manager, { action: "publish" });
  assert.equal((await view()).round.results[0].total, 65);
  await f.act({ ...f.release, version: 2, withdraw: true }, f.publisher);
  const result = (await view()).round;
  assert.equal(result.blocked, true);
  assert.equal(result.results, undefined);
});
test("representation conflicts block voting and jury scores, evidence revisions invalidate passes", async () => {
  const { go, view, act, tick, screen, f } = await automaticAwards();
  go("start");
  await tick();
  const { id, card } = await screen();
  go("open");
  const member = user("member");
  const { token, until } = (await view(member)).round;
  const vote = { action: "vote", id, token, until, consent: true };
  for (const account of [member.account, judge.account])
    await f.db.add("requests", account, {
      org: card.org,
      kind: "Claim",
      state: "Approved",
      account,
      body: "Private mandate",
      reason: "-",
      reviewer: "-",
      lockKey: account,
      attached: false,
    });
  assert.equal((await view(member)).round.token, undefined);
  await assert.rejects(act(member, vote));
  go("close");
  assert.equal((await view(judge)).round.entries[0].mustRecuse, true);
  await assert.rejects(
    act(judge, {
      action: "judge",
      id,
      citation: card.hash,
      points: [99, 99, 99],
      note,
      consent: true,
      recused: false,
    }),
  );
  await act(judge, { action: "judge", id, note, recused: true });
  await f.act({ ...f.verify, version: 1, target: 60 });
  assert.equal((await view()).round.blocked, true);
});
