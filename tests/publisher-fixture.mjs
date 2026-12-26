import { fixture } from "./hosted-fixture.mjs";
import { purposes } from "../backend/article-rights.mjs";
import { newsTick } from "../backend/news.mjs";
import { analysis } from "./news-analysis-fixture.mjs";
import { researchTick } from "../backend/full-research.mjs";
import assert from "node:assert/strict";
const host = "press.example",
  url = "https://" + host + "/feed";
export const grant = {
  action: "newsPermission",
  coverage: "Article",
  attribution: "Credit author and publisher",
  exceptions: "Exclude third party material",
  host,
  authority: "https://press.example/policy",
  expires: "2030-01-01",
  state: "Approved",
  revision: 0,
  consent: true,
  basis: "CC BY 4.0",
  purposes,
};
export const sample = async (article) => {
  const f = fixture();
  await f.act({
    action: "newsRegister",
    kind: "Feed",
    name: "Publisher",
    country: "GHA",
    url,
  });
  const [s] = await f.db.list("newsSources");
  await f.act({
    action: "newsApprove",
    id: s.$id,
    state: s.state,
    language: "English",
    rights: "Approved excerpt",
    consent: true,
  });
  const xml =
    "<rss><channel>" +
    Array.from(
      { length: 9 },
      (_, i) =>
        "<item><title>Development report " +
        i +
        "</title><link>https://press.example/item/" +
        i +
        '</link><cc:license rdf:resource="https://creativecommons.org/licenses/by/4.0/"/></item>',
    ).join("") +
    "</channel></rss>";
  const hosts = new Set([host]);
  await newsTick(f.db, { hosts, read: async () => ({ body: xml }) }, f.clock());
  let reads = 0;
  const cfg = {
    ...analysis,
    hosts,
    mode: "preview",
    articleHosts: hosts,
    read: async (u) => {
      reads++;
      return {
        body: article
          ? article(u)
          : '<link rel="license" href="https://creativecommons.org/licenses/by/4.0/"><article><p>' +
            u +
            " Completed public infrastructure upgrades. ".repeat(15) +
            "</p><p>Additional context.</p></article>",
      };
    },
  };
  await f.act(grant);
  const tick = (c = cfg) =>
    researchTick(f.db, c, () => assert.fail("paid dispatch"), f.clock);
  return { ...f, cfg, tick, reads: () => reads };
};
