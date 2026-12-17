# Phase 37 development indicators

Open `/indicators` from the homepage or the atlas. For example, `/indicators?country=NGA&series=SH.DYN.MORT` opens annual child mortality in Nigeria. Choose a common year to compare members. A blank year shows the latest observation per member or the full history for a selected member. CSV downloads preserve numeric precision and leave unavailable cells empty.

## Coverage and interpretation

The initial catalogue has 819 [World Bank World Development Indicators](https://databank.worldbank.org/source/world-development-indicators) and 8 [United Nations SDG series](https://unstats.un.org/sdgs/dataportal/). The 16 December 2026 WDI release and 17 December 2026 UN retrieval provide 674,553 observations from 2000 onward across 822 series. Five donor-side aid series have no AU observations in this release. WDI excludes Western Sahara. The UN adapter recognizes M49 area 732 separately. Never substitute another country's data. All 55 members are selectable.

Each code has one editorial primary goal in the [Agenda 2063 framework](https://au.int/en/agenda2063/goals). These mappings are for discovery. For example, migration provides context for integration and cannot confirm political unity. Labels preserve the publisher's units and qualifiers. A local-currency value cannot be compared directly across currencies. The original percentage atlas and assessment scores keep their own methodologies. The registry does not convert raw measurements into ratings.

## Phase 38 maps, country dashboards and rankings

The homepage map and the Africa atlas share the registry API. The atlas also appears on the intelligence page and in country profiles. In the research workspace, choose **All indicators** in the atlas or **Explore national indicators and rankings** in the project overview. The older access comparison remains available under `/compare`.

| View | Example |
| --- | --- |
| Interactive map | `/indicators/SH.DYN.MORT?year=2020` |
| Country dashboard | `/countries/KEN?series=AG.YLD.CREL.KG&year=2022` |
| Continental rankings | `/rankings?series=NY.GDP.PCAP.CD&year=2023` |
| Development gaps | `/opportunities?series=IT.NET.USER.ZS&year=2022` |

Choose a member on the map or in a results table to inspect its observation, change from the baseline, rank, benchmark gap and annual history. The trend leaves breaks for missing years. The map uses five equal-width intervals across the continental range. Darker shades indicate larger numbers. A constant series uses a single shade. Missing observations remain grey and unranked.

All comparisons use a common year. The suggested year is the latest with at least half of peak annual member coverage for that indicator. An explicit year takes precedence. Country ties share a rank and skip the following position. A region filter narrows the visible rows while preserving continental ranks, color scales and the unweighted continental median.

For indicators in local currency, the dashboard preserves the original national amounts. Maps, ranks and gaps use percentage change from a positive base-year value to avoid comparing different currencies directly. The default baseline is five years earlier where possible. Currency reforms, inflation and differing definitions may still limit interpretation. The remaining indicators use published levels. Rates, counts, indices and totals must be interpreted in the units of the series.

The order control pairs highest-first with a minimum target and lowest-first with a maximum target. Selected adverse measures such as mortality, homicide and unemployment default to lowest-first. Other series default to highest-first. Review the direction for the intended analysis. The default benchmark is the continental median. A custom scenario can use a negative, zero or positive numeric target. Gaps are the amount below a minimum or above a maximum, floored at zero. Percentage differences are in percentage points. CSV exports include the selected inputs, observed values, ranks and gaps.

These numerical rankings are separate from project delivery, awards and official AU targets. No new environment variables or migration are needed beyond Phase 37. The bundled snapshot supports exploration without a hosted connection.

## Coolify activation

1. Back up the project with its matching build. Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) to plan, apply and check schema v21 in a migration environment. Deploy the same version to the gateway, worker and backup process. No new provider keys are required.
2. Set worker-only `ARD_REGISTRY_SOURCES=WDI,UN` or choose a single provider. Blank disables collection. Optionally set `ARD_REGISTRY_HOURS` to a whole number from 12 through 720. The default is 168 hours after each successful check. Allow HTTPS to api.worldbank.org and unstats.un.org. These settings are separate from mission retrieval switches.
3. Start the existing hosted worker and check that the director is unpaused. It attempts at most one series every 15 seconds per process, cycling through goals. A full first pass takes at least 3.5 hours. Private indicatorJobs rows hold leases, attempts and next check times. Successful results replace the indicatorChunks rows transactionally. Transient failures retry after one hour with exponential backoff up to the configured interval. Empty results retain the previous data. Pausing collection preserves existing series.
4. Check `GET /api/registry` for definitions and `GET /api/registry/SP.POP.TOTL` for a series. A worker response shows its last successful retrieval time. A snapshot response shows the bundled release or retrieval date. Neither date is the observation year. Confirm that WDI and UN series show worker updates and review Retry states before relying on scheduled data.

## Maintaining the catalogue

Review changes to source definitions and the primary goal rules in `data/build-registry.mjs` before release. The worker refreshes observations for registered codes. New definitions enter through a reviewed build. The web client and scheduler read the same catalogue. No API credentials are used at build time.

To reproduce the December snapshot, place the following dated inputs under `.local/`. Live endpoints can change, so review differences and update release dates when rebuilding.

- Save the [WDI catalogue](https://api.worldbank.org/v2/indicator?source=2&format=json&per_page=2000) and [UN catalogue](https://unstats.un.org/SDGAPI/v1/sdg/Series/List) as phase37-wdi.json and phase37-sdg.json.
- Save the [WDI bulk archive](https://databank.worldbank.org/data/download/WDI_CSV.zip) as phase37-WDI.zip. The builder verifies the WDICSV.csv entry size and CRC, then checks every registered WDI code against all 54 WDI members.
- Download each registered UN code using [Series/Data](https://unstats.un.org/SDGAPI/v1/sdg/Series/Data?seriesCode=VC_DTH_TOTR&pageSize=5000) with pageSize 5000. Save phase37-CODE.json, using conflict for VC_DTH_TOTR and cul for GB_XPD_CULNAT_PBPV. The snapshot builder requires complete single-page inputs. The worker supports pagination. Only numeric global totals are retained. Ambiguous country-year values and inconsistent units fail validation.
- Run `node data/build-registry.mjs`, `node data/build-seed.mjs` and `pnpm qa`. Each bundled series is gzip compressed separately. The gateway decodes only the requested series. The browser receives no bulk archive.
