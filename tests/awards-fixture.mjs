import { lab, doc, moderate, editor, citizen } from "./impact-fixture.mjs";
import { awardAction } from "../backend/awards.mjs";
import { awardView } from "../backend/award-view.mjs";
export const user = (account, permission) => ({
  account,
  verified: true,
  profile: { role: permission ? "Staff" : "Member" },
  permissions: permission ? [permission] : [],
});
export const voter = user("voter-one"),
  judge = user("juror-one", "judge"),
  judge2 = user("juror-two", "judge"),
  integrity = user("integrity", "integrity"),
  audit = user("auditor", "audit"),
  review = user("screening", "review"),
  trustee = user("trustee", "manage");
export const note = "Verified against the independent assessment.";
export const secret = "offline-fixture-only";
export async function awardsLab(shortlist = true) {
  const f = await lab();
  for (let i = 0; i < 6; i++) {
    await f.act(doc(i), citizen);
    await f.act(moderate((await f.view()).inbox[0].id));
  }
  const hash = (await f.view()).card.hash;
  await f.act({ action: "issue", hash, consent: true }, editor);
  const panel = [judge.account, judge2.account, "juror-three"];
  for (const id of panel)
    await f.db.add("profiles", id, { role: "Judge", name: id });
  let round;
  const act = (a, x) =>
    f.db.transaction((t) =>
      awardAction(t, a, { round, ...x }, secret, f.clock()),
    );
  const view = (a = null) => awardView(f.db, a, round, secret, f.clock());
  const config = {
    action: "create",
    category: "Cooperative",
    area: "West Africa",
    year: 2027,
    period: 2024,
    threshold: 60,
    quorum: 1,
    judges: 2,
    panel,
    weights: [60, 25, 15],
    start: Date.UTC(2027, 6),
    open: Date.UTC(2027, 9),
    close: Date.UTC(2027, 10),
    appeals: Date.UTC(2027, 10, 25),
    ceremony: Date.UTC(2027, 11, 15),
  };
  await act(f.admin, config);
  round = (await view()).rounds[0].id;
  const go = (key) => f.advance(config[key] - f.clock());
  go("start");
  const assessment = (await view(voter)).round.eligible[0].id;
  const nominate = {
    action: "nominate",
    assessment,
    consent: true,
    channel: "Institution",
    note,
  };
  await act(voter, nominate);
  const id = (await view(review)).round.entries[0].id;
  const screen = {
    action: "screen",
    id,
    decision: "Shortlisted",
    consent: true,
    note,
  };
  if (shortlist) {
    await act(review, screen);
    go("open");
  }
  const ballot = async (u) => {
    const { token, until } = (await view(u)).round;
    return { action: "vote", id, token, until, consent: true };
  };
  const score = {
    action: "judge",
    id,
    recused: false,
    citation: hash,
    points: [80, 80, 80],
    consent: true,
    note,
  };
  return {
    f,
    act,
    view,
    go,
    score,
    round,
    config,
    id,
    screen,
    nominate,
    ballot,
    assessment,
  };
}
