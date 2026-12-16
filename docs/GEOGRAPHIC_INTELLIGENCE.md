# Phase 4 · Africa atlas

Open [the atlas](http://127.0.0.1:5173/#atlas) in local preview or choose Africa atlas in the sidebar. The statistical map runs from a static bundle. No provider, token, external tile request or working research API is needed to read the snapshot. A running local worker adds a separate synthetic project layer.

## Walkthrough

1. Pick a member by map, keyboard, dropdown or the Countries directory. Use the zoom controls to centre the selection. A small island can also be selected by its circle. Choose Full profile for the country dashboard. The project overlay aggregates local examples by country label point across all dates, with topic and reported stage filters. Markers are not project coordinates.
2. Select a region, indicator and report year. The chart displays annual values from 2015 through the chosen year. Select a base year to measure change. The latest available common reporting window ends in 2024.
3. Compare one to five countries or AU regions. The annual table gives values and coverage. Use CSV to export the current selection with sources, unrounded values, comparison years, benchmark and reporting counts. Empty numeric fields indicate missing observations.
4. In Development gaps, select a scenario and expand a shortfall to see a research question. Treat these prompts as possible investigations. They cannot establish causes or attribute change to an institution.

## Statistical method

The selected percentage is a planning scenario. The initial 100% represents universal coverage. No comparison is a determination of compliance with Agenda 2063. The official household electricity target and minimum internet speed target have different definitions from these population indicators.

Shortfall in percentage points is max(0, benchmark minus observed level). Positive and negative changes are end minus base, not annual growth rates. Country medians are unweighted. For a region, the change statistic is the median of individual differences among members with both endpoints. It can differ from subtracting two annual medians. Levels and coverage are recomputed for each year. Gaps in the data stay missing, without interpolation. Calculations use unrounded inputs. Changes of survey method or model revisions can affect comparability.

## Sources and transformations

Snapshot built 16 December 2026. The [African Union member directory](https://au.int/en/member_states/countryprofiles2) supplies the five geographic groups and reported OAU/AU joining dates. Month-only dates retain their published precision. Morocco retains both years. The project uses short region labels to preserve existing local records. These are current groupings applied consistently across the series, not historical boundary reconstructions.

The map uses [Natural Earth 1:50m country polygons v5.1.2](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_50m_admin_0_countries.geojson), [public domain](https://www.naturalearthdata.com/about/terms-of-use/). The builder projects coordinates to an equirectangular SVG, rounds to tenths of a display unit, and groups the source's SOM and SOL shapes under one AU membership selection. ESH is a display crosswalk for the Sahrawi Arab Democratic Republic using the Western Sahara geometry. No World Bank statistical series is assigned to that member. Borders, labels and area groupings do not express a position on sovereignty or imply exact statistical alignment.

World Bank World Development Indicators, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), dataset updated 11 November 2026. The atlas redistributes a subset of published population percentages. No endorsement is implied.

| Series | Origin | 2015–2024 values | 2024 coverage |
|---|---|---:|---:|
| [Electricity access](https://data.worldbank.org/indicator/EG.ELC.ACCS.ZS) | World Bank, SDG 7.1.1 | 540 | 54/55 |
| [Internet use](https://data.worldbank.org/indicator/IT.NET.USER.ZS) | International Telecommunication Union | 515 | 51/55 |
| [At least basic drinking water](https://data.worldbank.org/indicator/SH.H2O.BASW.ZS) | WHO / UNICEF Joint Monitoring Programme | 522 | 51/55 |

## Rebuilding

The checked-in src/atlas.json includes the archive SHA-256 digests and boundary digest. The builder only reads local files. For a reviewed refresh, save the linked Natural Earth GeoJSON as .local/boundaries.json. Download each WDI archive from https://api.worldbank.org/v2/en/indicator/{code}?downloadformat=csv using the series codes above. Keep .local/{code}.zip and its API_ data file as .local/{code}.csv. Update the snapshot version, reviewed coverage assertions and provenance notes, then run node data/build-atlas.mjs, pnpm test, pnpm build and pnpm test:browser. Use Git history for snapshot rollback.

## Scope

The 55-member registry is shared with mission planning and institution intake. External retrieval retains its six-country policy and remains off by default. This phase does not import national plans, verified project coordinates, subnational populations, fiscal measures, or official national targets. Overlapping economic communities, PostGIS and continuous data refresh remain open.
