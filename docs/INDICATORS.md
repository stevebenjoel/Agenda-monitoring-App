# Phase 37 development indicators

Open `/indicators` from the homepage or the atlas. For example, `/indicators?country=NGA&series=SH.DYN.MORT` opens annual child mortality in Nigeria. Choose a common year to compare members. A blank year shows the latest observation per member or the full history for a selected member. CSV downloads preserve numeric precision and leave unavailable cells empty.

## Coverage and interpretation

The initial catalogue has 819 [World Bank World Development Indicators](https://databank.worldbank.org/source/world-development-indicators) and 8 [United Nations SDG series](https://unstats.un.org/sdgs/dataportal/). The 18 December 2026 WDI archive and 19 December 2026 UN retrieval provide 680,050 observations from 2000 onward across 822 series. Five donor-side aid series have no AU observations in this release. WDI excludes Western Sahara. The UN adapter recognizes M49 area 732 separately. Never substitute another country's data. All 55 members are selectable.

Each code has one editorial primary goal in the [Agenda 2063 framework](https://au.int/en/agenda2063/goals). These mappings are for discovery. For example, migration provides context for integration and cannot confirm political unity. Labels preserve the publisher's units and qualifiers. A local-currency value cannot be compared directly across currencies. The original percentage atlas and assessment scores keep their own methodologies. The registry does not convert raw measurements into ratings.

## Phase 38 maps, country dashboards and rankings

The homepage map and the Africa atlas share the registry API. The atlas also appears on the intelligence page and in country profiles. In the research workspace, choose **All indicators** in the atlas or **Explore national indicators and rankings** in the project overview. The older access comparison remains available under `/compare`.

| View | Example |
| --- | --- |
| Interactive map | `/indicators/SH.DYN.MORT?year=2020` |
| Country dashboard | `/countries/KEN?series=AG.YLD.CREL.KG&year=2022` |
| Continental rankings | `/rankings?series=SH.STA.ODFC.ZS&year=2023` |
| Development gaps | `/opportunities?series=IT.NET.USER.ZS&year=2022` |

Choose a member on the map or in a results table to inspect its observation, change from the baseline, rank, benchmark gap and annual history. The trend leaves breaks for missing years. The map uses five equal-width intervals across the continental range. Darker shades indicate larger numbers. A constant series uses a single shade. Missing observations remain grey and unranked.

All comparisons use a common year. The suggested year is the latest with at least half of peak annual member coverage for that indicator. An explicit year takes precedence. Country ties share a rank and skip the following position. A region filter narrows the visible rows while preserving continental ranks, color scales and the unweighted continental median.

For indicators in local currency, the dashboard preserves the original national amounts. Maps use percentage change from a positive base-year value to avoid comparing different currencies directly. The default baseline is five years earlier where possible. Currency reforms, inflation and differing definitions may still limit interpretation. The remaining indicators use published levels. Rates, counts, indices and totals must be interpreted in the units of the series.

The editorial policy in `src/indicatorPolicy.json` assigns each of the 827 codes exactly once. The monitor ranks 151 series higher first (including electricity access), 148 lower first (including mortality, exposure to particulate matter and open defecation), and youth literacy gender parity by absolute distance from 1. The remaining 527 are descriptive. They include totals, national currencies and measures without an agreed direction or comparable definition. Unknown codes default to descriptive and fail catalogue validation until assigned. At least two reporting members are required for any rank or gap.

For higher-first comparisons the gap equals max(0, benchmark − value). Lower-first comparisons use max(0, value − benchmark). The default benchmark is the unweighted median. Users can enter a numeric scenario instead. Parity uses the fixed absolute gap from 1. Percentage gaps are in percentage points. Descriptive and missing values have blank ranks and gaps in CSV downloads.

These numerical rankings are separate from project delivery, awards and official AU targets. No new environment variables or migration are needed beyond Phase 37. The bundled snapshot supports exploration without a hosted connection.

See [Phase 46](PHASE46.md) for the AU55 worker’s validated World Bank archive fallback and retry schedule.

## Coolify activation

The [Phase 45 worker](PHASE45.md) enables both providers by default in AU55 mode. The blank-provider behavior below applies to manual mode.

1. Back up the project with its matching build. Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) to plan, apply and check schema v21 in a migration environment. Deploy the same version to the gateway, worker and backup process. No new provider keys are required.
2. Set worker-only `ARD_REGISTRY_SOURCES=WDI,UN` or choose a single provider. Blank disables collection. Optionally set `ARD_REGISTRY_HOURS` to a whole number from 12 through 720. The default is 168 hours after each successful check. Allow HTTPS to api.worldbank.org and unstats.un.org. These settings are separate from mission retrieval switches.
3. Start the existing hosted worker and check that the director is unpaused. It attempts at most one series every 15 seconds per process, cycling through goals. A full first pass takes at least 3.5 hours. Private indicatorJobs rows hold leases, attempts and next check times. Successful results replace the indicatorChunks rows transactionally. Transient failures retry after one hour with exponential backoff up to the configured interval. Empty results retain the previous data. Pausing collection preserves existing series.
4. Check `GET /api/registry` for definitions and `GET /api/registry/SP.POP.TOTL` for a series. A worker response shows its last successful retrieval time. A snapshot response shows the bundled release or retrieval date. Neither date is the observation year. Confirm that WDI and UN series show worker updates and review Retry states before relying on scheduled data.

## Maintaining the catalogue

Review changes to source definitions and the primary goal rules in `data/build-registry.mjs` before release. The worker refreshes observations for registered codes. New definitions enter through a reviewed build. The web client and scheduler read the same catalogue. No API credentials are used at build time.

Run `node --use-system-ca data/fetch-indicators.mjs` to retrieve the [World Bank bulk file](https://databank.worldbank.org/data/download/WDI_CSV.zip) and eight [UN SDG series](https://unstats.un.org/SDGAPI/v1/sdg/Series/Data?seriesCode=VC_DTH_TOTR&pageSize=5000) into .local. Preserve those files and their metadata to reproduce a specific release. Live endpoints can change. Run `node --max-old-space-size=4096 data/build-seed.mjs` and review changes before publishing. This also refreshes the 2015–2024 comparison archive. Rebuild definitions separately with `node data/build-registry.mjs` using the phase37-wdi.json and phase37-sdg.json catalogues.

The builder verifies the CSV entry CRC and size, 54 WDI geographies per code, UN page completeness, numeric values, unique observations and consistent units. The provenance manifest records SHA-256 hashes of raw downloads and normalized series. Run `node backend/check-catalogue.mjs` and `pnpm qa`. Review coverage changes, including the five empty donor codes and the pinned observation count in the verification tests. Preflight and the runtime image check series hashes, policies, years, geographies, selected ranges and agreement with the archive. Older worker snapshots cannot supersede a newer bundled release. Publisher data may include estimates, reporting delays or corrections. Integrity checks do not independently establish field accuracy.
