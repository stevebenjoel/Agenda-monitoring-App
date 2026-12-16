# Research Director phase 2

## Try the local workflow

Open Agenda framework, search for connectivity and follow the PDF page links. Preview a School connectivity mission for North Africa in 2026. Inspect both candidate goals. Select Egypt to preview the disabled national series. On completion, inspect the evidence and research follow-up, select or reject a proposed goal, then record an internal note. No decision publishes a result.

## Provenance and scope

AU-STYIP-2024.1 contains English editorial summaries of [AU goals and aspirations](https://www.au.int/en/agenda2063/goals) and the [Second Ten-Year Implementation Plan](https://au.int/sites/default/files/newsevents/workingdocuments/43517-wd-Agenda_2063_STYIP_Feb_2024_Launch_Version.pdf#page=22). PDF pages 27 and 33 supply four selected 2033 targets. Target IDs are local locators. Missing baselines are unavailable. Goal-to-aspiration numbering follows the AU table. Pairing aspirations and Moonshots by theme is provisional and limited to 2024–2033. These summaries do not constitute a complete official indicator import. Additional editions, crosswalks, independent approval and rollback remain pending.

NB-en-v1 fits a small multinomial naive Bayes model to one curated keyword document per goal. It ranks up to three candidates with evidence words and abstains when no supported words occur. Sparse and ambiguous topics need review. No calibrated probabilities or multilingual performance claims. Legacy missions get a derived mapping on read. Writes persist the mapping version and optional reviewer decision with the mission.

## External context

The local worker reads server process variables only. Leave them unset until deployment authorization. Do not prefix with VITE_. Explicitly enabling ARD_ENABLE_WDI or ARD_ENABLE_WHO with the exact string true permits one fixed-host request for an eligible mission with a selected country, including scheduled successors. The six pilot countries are Nigeria, Ghana, Kenya, Egypt, Cameroon and South Africa. Only country, series and year enter the URL. No objective or evidence text is transmitted. Review provider terms before retaining or redistributing data.

| Operator | Definition | Isolated 2021 contract check on 16 Dec 2026 |
|---|---|---|
| World Bank WDI | [Internet use](https://data.worldbank.org/indicator/IT.NET.USER.ZS) | Nigeria passed |
| World Bank WDI | [Electricity access](https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS) | Kenya passed |
| WHO GHO | [Health service coverage](https://www.who.int/data/gho/data/indicators/indicator-details/GHO/uhc-index-of-service-coverage) | South Africa passed |

The [World Bank API](https://datahelpdesk.worldbank.org/knowledgebase/articles/1886674-new-features-and-enhancements-in-the-v2-api) default route must return dataset 2. The [WHO OData API](https://www.who.int/data/gho/info/gho-odata-api) must return an unsplit national observation. Redirects, unexpected series, non-JSON, excessive size, ambiguous results and invalid ranges fail closed. A timeout consumes the reserved retrieval and leaves project evidence untouched. Earlier WDI requests timed out before the route change. Passing samples establish schema compatibility only. The test observations were discarded.

A validated context record retains its query, response digest, locator and retrieval date. It is a national proxy, excluded from project findings and continental target progress. For example, population electricity access differs from household access. No automatic conversion. Full licensed snapshot archiving remains pending.

## AI review

ARD_LOCAL_MODEL remains blank. When explicitly configured later, an offline Ollama model can rewrite questions and respond to POST /api/research with a mission id. Evidence reviewer v1 receives structured synthetic observations, proposed goal IDs and predefined next steps. It selects one step and proposes one question. The response must reference exactly the operational records. The engine never accepts model-supplied numbers as evidence, changes verdicts or executes generated text. Review and planning share ten reservations per UTC day, one per stage per mission. Review is optional and expires at the mission deadline. A fallback keeps the deterministic brief. No live generative model was tested. The local service has no production authentication and must remain on loopback.
