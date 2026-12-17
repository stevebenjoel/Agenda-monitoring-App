import { fixture } from "./hosted-fixture.mjs";
import { newsView, newsTick } from "../backend/news.mjs";
import { analysisTick } from "../backend/news-analysis.mjs";

import { analysis, answer } from "./news-analysis-fixture.mjs";

export async function evidenceLab(options = {}) {
  const f = await lab();
  await f.publish("one.example", {
    ...options,
    headline: "Coastal power",
    extra:
      "Local residents welcomed new panels during the public inauguration on Friday",
  });
  await f.publish("two.example", {
    ...options,
    headline: "Independent analysis",
    extra:
      "Engineers measured household consumption before and after construction using detailed logs",
  });
  const [{ id: caseId }] = (await f.view()).projects;
  const read = (actor = f.admin) =>
    newsView(
      f.db,
      actor,
      new URLSearchParams("view=confidence&case=" + caseId),
    );
  const rate = (r, patch = {}, actor) =>
    f.act(
      {
        action: "newsRate",
        caseId,
        id: r.id,
        revision: r.revision,
        digest: r.digest,
        version: r.rating?.version || 0,
        kind: "Original",
        owner: r.feed,
        origin: r.url,
        checks: [
          "identity",
          "editorial",
          "corrections",
          "trackRecord",
          "place",
          "time",
          "disclosure",
        ],
        documented: ["beneficiaries"],
        document: r.url,
        period: "2026",
        note: "Reviewed original publisher",
        ...patch,
      },
      actor,
    );
  return { ...f, caseId, read, rate };
}
export async function lab() {
  const f = fixture();
  await f.act({ action: "ai", value: true });
  const view = async (filter = "", actor = f.staff) =>
    newsView(f.db, actor, new URLSearchParams("view=projects&" + filter));
  async function publish(
    host,
    {
      country = "GHA",
      location = "Tema",
      org = "Énergie Ltd",
      project = "Coastal Solar Phase 1",
      stage = "Implementation",
      quantity = 30,
      investment = "",
      output = "",
      date = "2026-02-05",
      url = "https://" + host + "/story",
      name = host,
      headline = "Local energy update",
      extra = "",
      existing = false,
    } = {},
  ) {
    const hosts = new Set([host]);
    const cfg = {
      ...analysis,
      hosts,
      target: "en",
      policy: { ...analysis.policy, perUser: 100000, daily: 100000, calls: 10 },
    };
    if (!existing) {
      await f.act({
        action: "newsRegister",
        country,
        kind: "Feed",
        url: "https://" + host + "/feed",
        name,
      });
      const [r] = await f.db.list("newsSources", { state: "Pending", name });
      await f.act({
        action: "newsApprove",
        state: r.state,
        id: r.$id,
        consent: true,
        language: "English",
        rights: "Approved news feed",
      });
    }
    const summary = [
      project,
      location,
      org,
      "Solar Bank",
      stage,
      quantity + " families",
      investment,
      output,
      extra,
    ]
      .join(" ")
      .trim();
    const body =
      "<feed><entry><title>" +
      headline +
      "</title><summary>" +
      summary +
      "</summary><published>" +
      date +
      'T12:00:00Z</published><link href="' +
      url +
      '"/></entry></feed>';
    await newsTick(
      f.db,
      { hosts, read: async () => ({ body }) },
      f.clock(),
      cfg,
    );
    await analysisTick(
      f.db,
      cfg,
      async () =>
        answer({
          language: "en",
          english: headline + " " + summary,
          translation: "",
          category: "Progress",
          stage,
          stageQuote: stage,
          facts: {
            project: project ? [project] : [],
            implementer: [org],
            funder: ["Solar Bank"],
            location: [location],
            beneficiaries: [quantity + " families"],
            investment: investment ? [investment] : [],
            output: output ? [output] : [],
          },
          goals: [{ id: 7, quote: "Solar Bank" }],
        }),
      f.clock,
    );
    return (await f.db.list("newsSources", { name }))[0];
  }
  return { ...f, view, publish };
}
