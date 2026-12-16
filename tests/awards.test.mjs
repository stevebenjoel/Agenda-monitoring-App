import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { awardService, tally } from "../research/awards.mjs";
const note = "Fictional record checked independently";
const cards = ["a", "b"].map((id) => ({
  id,
  hash: id,
  name: "Organization " + id,
  title: "Initiative " + id,
  country: "NGA",
  type: "Enterprise",
  score: 80,
  evidence: [{ refs: ["source"] }],
}));
function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  let now = Date.UTC(2027, 1),
    available = cards;
  function open() {
    return awardService({
      db,
      clock: () => now,
      cards: () => available,
      tx(fn) {
        db.exec("BEGIN IMMEDIATE");
        try {
          const r = fn();
          db.exec("COMMIT");
          return r;
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
      },
    });
  }
  let service = open();
  const run = (op, actor = "Coordinator", x = {}) =>
    service.command({ op, actor, entry: "a", note, confirm: true, ...x });
  const view = (actor) => run("view", actor);
  const r = view().config;
  function start() {
    run("schedule");
    run("nominate", "Coordinator", { channel: "Citizen" });
    run("shortlist", "Reviewer");
    now = r.open;
  }
  function vote(i) {
    const actor = "Voter " + i;
    const { token } = run("ticket", actor);
    return { ...run("vote", actor, { token }), token };
  }
  function judge(n) {
    run("judge", "Juror " + n, { ref: "source", points: [90, 80, 70] });
  }
  return {
    run,
    view,
    r,
    start,
    vote,
    judge,
    db,
    set: (n) => (now = n),
    stale: () => (available = []),
    restart: () => (service = open()),
  };
}
test("annual rounds enforce geography, current impact, nominations and immutable schedules", (t) => {
  const { r, run, view, start, stale } = setup(t);
  assert.equal(view().phase, "Draft");
  assert.throws(() =>
    run("edit", "Coordinator", { config: { ...r, weights: [61, 25, 15] } }),
  );
  assert.throws(() => run("create", "Coordinator", { config: r }));
  const { id } = run("create", "Coordinator", {
    config: { ...r, area: "Kenya" },
  });
  assert.deepEqual(run("view", "Coordinator", { id }).candidates, []);
  start();
  assert.throws(() => run("edit", "Coordinator", { config: r }));
  assert.throws(() =>
    run("nominate", "Coordinator", { channel: "Citizen", entry: "b" }),
  );
  assert.throws(() => run("shortlist", "Reviewer"));
  stale();
  assert.equal(view().stale, true);
  assert.throws(() => run("ticket", "Voter 1"));
  run("cancel", "Chair");
  assert.equal(view().phase, "Cancelled");
  const retry = run("create", "Coordinator", {
    config: { ...r, open: r.open + 10000 },
  });
  assert.equal(run("view", "Coordinator", retry).round, 2);
});
test("voter-bound expiring passes, retry-safe receipts, database constraint and secret totals", (t) => {
  const { r, run, start, view, vote, set, db, restart } = setup(t);
  assert.throws(() => run("ticket", "Voter 1"));
  start();
  assert.throws(() => run("ticket", "Voter 1", { confirm: false }));
  const old = run("ticket", "Voter 1");
  assert.throws(() => run("ticket", "Voter 1"));
  assert.throws(() => run("vote", "Voter 2", old));
  set(r.open + 300000);
  assert.throws(() => run("vote", "Voter 1", old));
  const { token, reference } = vote(1);
  restart();
  assert.equal(run("vote", "Voter 1", { token }).reference, reference);
  assert.throws(() => run("vote", "Voter 1", { token, entry: "b" }));
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO award_ballots SELECT cycle,voter,choice,'new','other',at,status FROM award_ballots",
      ),
    /UNIQUE/,
  );
  assert.equal(view().result, null);
  assert.equal(view("Voter 2").receipt, null);
  assert.equal(view("Voter 1").receipt.choice, undefined);
  assert.deepEqual(view("Auditor").queue, []);
  set(r.close);
  assert.throws(() => vote(2));
  assert.match(view().result.issue, /quorum/);
});
test("velocity holds, appeals, recusals, cited quorum, audit, dual approval and revocation", (t) => {
  const { r, run, start, view, vote, set, judge } = setup(t);
  start();
  for (let i = 1; i <= 6; i++) vote(i);
  assert.equal(view("Voter 6").receipt.status, "Held");
  set(r.close);
  const ref = view("Integrity").queue.find((b) => b.status === "Held").receipt;
  assert.match(view().result.issue, /suspended/);
  assert.throws(() => run("release", "Chair", { ref }));
  run("exclude", "Integrity", { ref });
  run("appeal", "Voter 6");
  run("recuse", "Juror 1");
  assert.throws(() => judge(1));
  assert.throws(() =>
    run("judge", "Juror 2", { ref: "invented", points: [70, 80, 90] }),
  );
  judge(2);
  assert.match(view().result.issue, /Jury/);
  judge(3);
  assert.equal(view().result.rows[0].votes, 5);
  assert.equal(view().result.rows[0].total, 83);
  set(r.appeals);
  assert.throws(() => run("audit", "Auditor"));
  run("hold", "Integrity", { ref });
  run("release", "Integrity", { ref });
  run("resolve", "Integrity", { ref: view().appeals[0].id });
  assert.throws(() => run("approve", "Chair"));
  run("audit", "Auditor");
  assert.throws(() => run("hold", "Integrity", { ref }));
  run("approve", "Chair");
  assert.throws(() => run("approve", "Chair"));
  run("approve", "Trustee");
  assert.equal(view().phase, "Locked");
  assert.throws(() => run("publish"));
  set(r.ceremony);
  run("publish");
  assert.equal(view("Voter 1").citation.recipient, cards[0].name);
  run("revoke", "Chair");
  assert.equal(view().phase, "Revoked");
});
test("audit refuses altered ballots", (t) => {
  const { r, run, start, vote, set, judge, db } = setup(t);
  start();
  vote(1);
  vote(2);
  vote(3);
  set(r.close);
  judge(1);
  judge(2);
  set(r.appeals);
  db.exec("UPDATE award_ballots SET request='tampered' WHERE rowid=1");
  assert.throws(() => run("audit", "Auditor"), /integrity/);
});
test("cohort maximum normalization, equal rank and evidence tie-break", () => {
  const c = {
    entries: cards.map((card) => ({
      card: { ...card },
      status: "Shortlisted",
    })),
    reviews: cards.flatMap((card) =>
      [1, 2].map(() => ({ entry: card.id, points: [80, 80, 80] })),
    ),
    config: { weights: [60, 25, 15], quorum: 2, judges: 2 },
  };
  const votes = ["a", "b", "b"].map((choice) => ({ choice, status: "Valid" }));
  assert.equal(tally(c, votes).rows[1].popularity, 50);
  assert.deepEqual(tally(c, votes.slice(0, 2)).ties, ["a", "b"]);
  c.entries[0].card.score = 92.5;
  assert.equal(tally(c, votes).winner, "a");
});
