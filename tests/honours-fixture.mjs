import { automaticAwards } from "./automatic-awards-fixture.mjs";
import {
  judge,
  judge2,
  user,
  audit,
  trustee,
  note,
  secret,
} from "./awards-fixture.mjs";
import { honours } from "../backend/honours.mjs";
import { key } from "../backend/spending.mjs";
export async function ceremony() {
  const f = await automaticAwards({ autoAnnounce: true });
  const { manager, go, view, tick, screen, act } = f,
    db = f.f.db;
  for (const a of [manager, trustee, audit])
    await db.add("profiles", a.account, {
      role: a === audit ? "Auditor" : "Administrator",
      disabled: false,
    });
  go("start");
  await tick();
  const { id, card } = await screen();
  const account = "rep",
    email = "rep@example.test";
  await db.add("profiles", account, { email, role: "Member", disabled: false });
  await db.add("requests", "claim", {
    account,
    org: card.org,
    kind: "Claim",
    state: "Approved",
    body: "Private claim",
    reason: "-",
    reviewer: "-",
    lockKey: "claim",
    attached: false,
  });
  await db.add("participation", "claim", {
    target: card.org,
    targetName: card.name,
    category: "Manager",
    capacity: "Applicant",
    reference: "-",
    method: "Official register",
    emailHash: key(email),
  });
  go("open");
  const voter = user("supporter");
  voter.profile.registered = "2020-01-01T00:00:00.000Z";
  const { until, token } = (await view(voter)).round;
  await act(voter, { action: "vote", id, token, until, consent: true });
  go("close");
  for (const j of [judge, judge2])
    await act(j, {
      action: "judge",
      id,
      citation: card.hash,
      recused: false,
      consent: true,
      note,
      points: [80, 80, 80],
    });
  go("appeals");
  await act(audit, { action: "audit" });
  for (const admin of [manager, trustee])
    await act(admin, { action: "approve", pick: card.id, note });
  return { ...f, db, hall: (code) => honours(db, secret, code) };
}
