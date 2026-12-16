import { fixture, ticks } from "./hosted-fixture.mjs";
import { feed, record } from "./catalogue-fixture.mjs";
import { impactAction, impactView } from "../backend/impact.mjs";
const editor = { account: "editor", verified: true, permissions: ["review"] };
const citizen = { account: "participant", verified: true, permissions: [] };
const visitor = { ...citizen, account: "visitor" };
const weights = [30, 20, 15, 15, 10, 10];
async function lab(extra = {}) {
  const f = fixture(),
    admin = { ...f.admin, verified: true },
    staff = { ...f.staff, verified: true };
  await f.request("one", { discovery: true });
  await ticks(f.run(feed([{ ...record, stage: "Completed" }])), 6);
  const anchor = (await f.view()).candidates[0].id;
  await f.act({
    action: "evidence",
    id: anchor,
    decision: "Verified",
    note: "Confirmed source",
  });
  let cycle;
  const act = (x, a = admin) =>
    f.db.transaction((t) => impactAction(t, a, { cycle, ...x }, f.clock()));
  const view = (a = admin) => impactView(f.db, a, cycle, f.clock());
  const open = {
    action: "open",
    anchor,
    consent: true,
    excludeScale: false,
    rationale: "Verified criteria",
    weights,
    ...extra,
  };
  await act(open);
  cycle = (await view()).cycles[0].id;
  const survey = async (ai = false) =>
    act(
      {
        action: "survey",
        hash: (await view()).card.hash,
        lang: "en",
        audience: "Community",
        ai,
      },
      staff,
    );
  return {
    ...f,
    admin,
    staff,
    cycle,
    act,
    view,
    open,
    survey,
    anchor,
    command: f.act,
  };
}
const doc = (criterion) => ({
  action: "submit",
  consent: true,
  kind: "Document",
  title: "Reviewed annual record",
  body: "Extract from the annual record",
  locator: "Annex A",
  criterion,
  baseline: 0,
  actual: 80,
  target: 100,
});
const moderate = (id, decision = "Verified") => ({
  action: "moderate",
  decision,
  id,
  note: "Checked the primary source",
});
export { lab, doc, moderate, editor, citizen, visitor };
