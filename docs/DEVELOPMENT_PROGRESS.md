# Phase 28 · Verified development progress

## Workflow

1. In Research Director → Project histories → Investigate evidence, follow [evidence review](CORROBORATION.md). Assign consistent periods, check place and time and link primary documentation for each supported field. For two independent groups under the default rules, the delivery stage and implementer may also need primary documentation to reach High confidence.
2. Development indicators automatically extracts a single beneficiary count or measured output per project, field and exact reporting period. Inspect the source reports and reasons for withheld measures. Source credibility alone cannot establish actual delivery.
3. A reviewer confirms delivery and selects one independently supported goal. Enter the documented baseline and period target in the displayed unit, a public HTTPS reference and a review note. Check for promises, duplicate projects, mismatched populations and inconsistent time windows. Never enter credentials or private links. The application validates the reference format. The reviewer checks the underlying records.
4. To attribute performance, enter the registry identifier of the corroborated implementer. It must match an indexed institution in the same country by registry and normalized name. Funders and uncertain names receive no automatic credit. Leaving the ID blank excludes the indicator from institution scores.
5. Open Research Director → Development progress. Select a year and optionally a member state. Expand each project measure for sources and calculation inputs. To correct or withdraw a benchmark, return to the project review. A new version is logged for each change.

## Conversion and limits

The server checks the current Phase 27 High threshold, time and place checks, independent source minimum, primary support for the quantity, named project, member state scope and delivery stage. It accepts Implementation, Commissioned, Operational and Completed subject to review of the actual delivered quantity. Each candidate goal must be mapped by at least the minimum number of independent representative reports. An unresolved location conflict prevents scoring.

The parser accepts unqualified whole counts and selected output units such as MW, MWh, km, ha and percentages. Use the [unit list](../backend/progress.mjs) for supported spellings. Ranges, unsupported terms, multiple quantities, thousands separators, fractional counts and ambiguous decimal formats are withheld. No conversion of currency, investment commitments or promises into delivered outcomes occurs. Language coverage depends on the exact unit spellings. Reports with different quoted quantities or translations may need investigation.

## Scoring method v1

The following methodology is provisional. The indicator score is 100 × (actual − baseline) ÷ (target − baseline), bounded to 0–100 and rounded to one decimal place. For example, a verified increase from 10 to 30 families toward a target of 50 scores 50. A flat baseline and target are invalid. A reduction target is permitted for outputs. Beneficiary targets must increase. The confidence rating controls eligibility only.

* Project impact is the arithmetic mean of its current, verified indicator scores in one period.
* Institution performance averages attributed indicators within each project, then gives each contributing project equal weight. A suspended registry entry loses credit on refresh.
* Agenda 2063 goals and aspirations use the same project weighting within each group. Each measure maps to one reviewed goal and its parent aspiration. Annual, quarterly and monthly records are separate. No percentages or beneficiary counts are summed across projects.
* Missing or withdrawn evidence is excluded. The dashboard shows withheld benchmark counts and contribution counts. Compare coverage before interpreting changes between periods. This is a staff view of target attainment in monitored projects. It does not estimate causal effects, national statistics or official AU completion. Existing public assessments and awards are unchanged.

The dashboard recomputes on read. Changes to the underlying evidence, assignments, appraisals, relevant conflict decisions, policy or framework may invalidate approval and require review. Each project is limited to 100 indexed reports. A dashboard request supports up to 2,000 annual benchmark records, 100 selected projects and batches of up to 50 projects that split above 1,000 indexed reports. The [continental view](CONTINENTAL_INTELLIGENCE.md) supports up to 500 projects per scope. Oversized selections return an error. Narrow the country scope when possible.

## Deployment and tests

Use [Appwrite schema v15](APPWRITE_COOLIFY.md). The Phase 27 private tables store annual benchmark decisions and their audit history. No new migration from v15, variables, paid AI calls or worker tasks are required. Calculation takes place in the authenticated staff gateway. Run `pnpm qa` for fixture coverage including browser verification, recalculation and mobile accessibility. Live Appwrite verification remains a deployment step.
