import { evidenceLab } from "./project-fixture.mjs";
import { key } from "../backend/spending.mjs";
import { dispatchTick, publicDesk } from "../backend/dispatches.mjs";
export async function dispatchFixture(link = {}) {
  const f = await evidenceLab();
  const publisher = { account: "editor", permissions: ["review"] };
  const org = key("institution", "GHA", "EN-01");
  await f.db.add("institutions", org, {
    state: "Indexed",
    country: "GHA",
    name: "Énergie Ltd",
    registry: "EN-01",
    category: "Energy",
  });
  for (const r of (await f.read()).reports)
    await f.rate(r, { documented: ["stage", "beneficiaries", "implementer"] });
  const {
    indicators: [c],
    reports: [r],
  } = await f.read();
  const verify = {
    action: "newsImpact",
    caseId: f.caseId,
    id: c.id,
    revision: c.revision,
    version: 0,
    confirmed: true,
    reference: "https://register.example/plan",
    goal: 7,
    ...link,
    baseline: 10,
    target: 50,
    registry: "EN-01",
    note: "Private review of the primary return",
  };
  await f.act(verify);
  const common = { action: "newsRelease", version: 0, consent: true };
  const release = {
    ...common,
    id: c.id,
    kind: "Indicator",
    revision: c.revision,
    benchmark: 1,
  };
  const headline = { ...common, id: r.id, digest: r.digest, kind: "Headline" };
  const desk = () => publicDesk(f.db);
  const publish = async () => {
    await f.act(headline, publisher);
    await f.act(release, publisher);
    await dispatchTick(f.db, f.clock());
  };
  return { ...f, publisher, verify, release, headline, desk, publish };
}
