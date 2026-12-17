# Phase 29 · Live continental intelligence

Open **Research Director → Live intelligence** with research, review, audit or management access. This dashboard reads the [verified development portfolio](DEVELOPMENT_PROGRESS.md). The public atlas keeps its historical series. The two views share the same [interactive Africa map](../src/AfricaMap.tsx) and locally bundled geometry.

## Reading the dashboard

1. Select the year, reporting interval, region and optional Agenda 2063 goal. The initial view uses the current UTC year and annual observations. Interval counts show available indicator rows for that year and region before the goal filter. Quarterly and monthly views show same-frequency observations within the year. Empty periods have no score.
2. Explore the 55 AU members using the map, zoom and pan, country menu or ranked list. The five regions use the app's member directory. Hover or focus for the score. Press Enter or Space to select a country. Small island states have extra markers. Gray means no eligible observation, while zero is a measured value. Boundaries are indicative.
3. Country selection focuses the lower panels. The overall figures, map and rankings retain the comparison group. Clear the country to compare across the whole region. Check project coverage before drawing conclusions.
4. Switch between 20 goals and seven aspirations. Each measure belongs to one confirmed goal and its parent aspiration. When a goal filter is active, its aspiration shows only that goal's contribution.
5. Institution comparison shows up to three leading eligible institutions by default. Select up to three registered implementers to compare overall and goal-specific scores. Distinct registry identities remain separate even when names match. Unattributed evidence may support a project score without crediting an institution.
6. Use **Development progress** for project targets, primary references and source reporting. Use **Project histories → Investigate evidence** to investigate an unexpected result.

## What the numbers mean

Each eligible indicator measures progress from its baseline toward its documented period target on a 0–100 scale. Within the selected group, average the indicators of each project, then average those project scores with equal weight. Both means round to one decimal. The continental figure weights projects equally across the selected countries. A country with more projects therefore contributes more observations. Country ranks are descending with shared ties (1, 1, 3). A single eligible project is sufficient for inclusion. The displayed counts and period are essential context. This is project target attainment in a monitored sample. It does not estimate national development levels, official AU completion, population coverage or award outcomes.

## Freshness, limits and deployment

The staff gateway recomputes eligible records on each read using current source, investigation, registry, policy and benchmark state. The response contains project identifiers, member codes, reporting periods, goal numbers, attribution and scores. It excludes notes, links, supporting articles and evidence text. The checked time refers to the gateway read. Actual delivery may be much older.

The visible dashboard requests an update 60 seconds after the previous request finishes and when it returns to the foreground. Staff can disable automatic refresh or refresh immediately. Failed requests clear scores and show an error. Requests time out at 45 seconds. Filters for year and region request a new snapshot. Country, goal and interval changes use the current snapshot. Freshness depends on available verified evidence and reviewer decisions.

The gateway reads up to 2,000 benchmark records for a year, with up to 500 projects in the selected scope. Narrow by region if the project limit is reached. Evidence batches split when they exceed 1,000 indexed reports. Projects above the 100-report review limit cannot score. Requests that cannot complete do not return partial rankings. Load-test representative volumes on the intended Appwrite instance before broad rollout.

Use [schema v21](APPWRITE_COOLIFY.md) and a matching gateway and web build. No additional environment variables, map tokens, worker processes or AI calls are needed. Run `pnpm qa` to check the local fixtures, accessibility, mobile layout and hosted browser workflow.
