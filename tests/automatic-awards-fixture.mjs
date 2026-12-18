import { dispatchFixture } from "./dispatch-fixture.mjs";
import { awardView } from "../backend/award-view.mjs";
import { awardAction, nominationTick } from "../backend/awards.mjs";
import {
  judge,
  judge2,
  secret,
  review,
  note,
  user,
} from "./awards-fixture.mjs";

export async function automaticAwards(overrides = {}, link = {}) {
  const f = await dispatchFixture(link);
  await f.publish();
  const panel = [judge.account, judge2.account, "third"];
  for (const id of panel)
    await f.db.add("profiles", id, {
      role: "Judge",
      disabled: false,
      name: id,
    });
  const manager = user("organizer", "manage");
  const config = {
    action: "create",
    year: 2027,
    period: 2026,
    category: "Energy",
    area: "West Africa",
    threshold: 50,
    minimumProjects: 1,
    automatic: true,
    quorum: 1,
    judges: 2,
    panel,
    weights: [60, 25, 15],
    start: Date.UTC(2027, 0, 5),
    open: Date.UTC(2027, 1, 5),
    close: Date.UTC(2027, 2, 5),
    appeals: Date.UTC(2027, 3, 5),
    ceremony: Date.UTC(2027, 4, 5),
    ...overrides,
  };
  let round;
  const act = (actor, x) =>
    f.db.transaction((t) =>
      awardAction(t, actor, { round, ...x }, secret, f.clock()),
    );
  await act(manager, config);
  round = (await f.db.list("rounds"))[0].$id;
  const view = (a = null) => awardView(f.db, a, round, secret, f.clock());
  const go = (step) => f.advance(config[step] - f.clock());
  const tick = () => nominationTick(f.db, secret, f.clock);
  async function screen() {
    const [entry] = (await view(review)).round.entries;
    await act(review, {
      action: "screen",
      id: entry.id,
      decision: "Shortlisted",
      consent: true,
      note,
    });
    return entry;
  }
  return { act, view, tick, go, screen, round, f, manager };
}
