# Phase 21 · Quality assurance

## Local verification on 17 December 2026

| Check | Result |
| --- | --- |
| Automated tests | 117 passed, zero failed or skipped |
| Browser workflows | Public, gateway, simulated hosted and local research suites passed in headless Edge |
| Accessibility | 68 automated scans across 34 states, zero reported violations. Contrast checks remained inconclusive in 16 scans. Inspect gradients, SVG labels, plot values and horizontally scrolling table cells manually. |
| Reflow | 136 viewport checks passed with no detected horizontal page overflow |
| Release checks | Production build and offline preflight passed. Dependency audit reported no known vulnerabilities. |
| Original specification | 215 source rows matched. The matrix records 125 in progress and 90 planned. All remain open at the compound requirement level. |

The checks exposed low contrast in the footer and question field, an inline privacy link without an underline, a small atlas link and keyboard-inaccessible scroll regions. The fixes are covered by the rerun. No live provider, real mobile hardware or production infrastructure participated.

## Reproduce the local checks

Use Node 24, pnpm 11.25.0 and a local Chromium browser. The default channel is Edge. CI sets BROWSER_CHANNEL to chrome. Keep live credentials blank. The tests use loopback servers and synthetic identities. The research browser fixture uses an in-memory SQLite database. No site, publishing account, payment integration or model service needs to be connected.

```sh
pnpm install --frozen-lockfile
pnpm audit --audit-level high
pnpm qa
```

The combined command stops at the first failed stage. Browser suites require permission to launch a headless browser and bind loopback ports. The local research suite also uses port 5198. Run individual browser commands after a fresh build.

| Check | Evidence and boundary |
| --- | --- |
| `pnpm test:trace` | Checks the matrix against the pinned baseline. Writes .local/traceability.json. |
| `pnpm test` | Unit and integration fixtures cover data, research, access, awards, publications, billing, licensed API, recovery and traceability. |
| `pnpm build` and `pnpm preflight` | Type checks, production bundle, asset budgets, selected secret patterns and dependency inventory. |
| `pnpm test:public` | Runs 16 public states against the built offline gateway. Tests keyboard navigation, touch menu, registry map selection, country history, continental ranks, gap scenarios, CSV export, reduced motion mode and disabled account services. |
| `pnpm test:gateway` | Exercises the real Node gateway and service with an in-memory Appwrite substitute. Tests registration, verification, cookie flags, preference persistence across reloads, guest isolation, restricted endpoints, redirect validation and sign-out. No intercepted API routes. |
| `pnpm test:deployment` | Tests actual offline HTTP responses, downloads and compressed assets. Uses browser contract fixtures for 38 states including registry-backed research, the indicator registry, the press room and Arabic press release, the Hall of Fame, award certificates, automatic nominations, correction adjudication, institutional participation, registration, login, account, library, premium access, developer, alerts, administration, research, source registry, news inbox, multilingual analysis, project histories, evidence review, development progress, live continental intelligence, research briefings, public releases, country profiles, assessments, awards, intelligence and Arabic answers. |
| `pnpm test:browser` | Exercises local account, review, autonomous research, graph, mapping, reporting, speech, participation and award journeys. |

## Accessibility and responsive design

The public and hosted suites run axe-core against rendered pages at 360 and 1280 CSS pixels. They include WCAG A and AA rule tags through 2.2 supported by the pinned engine. Any reported violation fails the suite. Each state also checks horizontal page overflow at widths 320, 360, 768 and 1280. Wide data tables may scroll within named keyboard-focusable regions. These checks do not measure every kind of clipping or visual overlap.

CI collects .local/public-a11y.json, .local/hosted-a11y.json and .local/traceability.json. Each accessibility result includes the viewport, rule pass count, violation selectors and incomplete rules requiring manual inspection. Reports are written as each state completes. Check the suite exit code and state totals before using a report. Screenshots and credentials are excluded from the uploaded QA artifact.

### Manual release checks

- Start from /accessibility and use keyboard only. Verify visible focus, Skip to main content, menu dismissal and return focus. Confirm focus stays visible with the virtual keyboard open. Check forms, validation errors, notifications and dynamic results with a screen reader.
- Review the incomplete-rule selectors in both JSON reports. Measure text contrast over the home gradient and SVG elements, inspect map labels against every fill, and verify equivalent information is reachable through the country selector and tables. Check forced colors and reduced motion.
- Repeat critical routes on iOS Safari with VoiceOver, Android Chrome with TalkBack and desktop with NVDA. Test portrait and landscape, 200% text enlargement, 400% browser zoom, Arabic reading order and local speech controls. Record device, browser, build, reproduction steps and result.
- Test real Appwrite identities, role changes, mail delivery, assisted research, partner signatures and sandbox billing in isolated staging. Confirm disabled features stay unavailable without keys. Follow the [release and recovery checklist](PRODUCTION_RECOVERY.md) before rollout.

## Traceability

The [requirements matrix](REQUIREMENTS_TRACEABILITY.md) distinguishes 88 local entries from 215 source requirements. IMP-04 retains the local assessment interface. IMP-07 identifies the hosted assessment workflow previously assigned the same ID.

The baseline digest covers ordered IDs and excerpts in the 23 numbered sections. For source verification, pass the original Markdown path to `node tests/traceability.mjs` as its first argument. It compares line numbers, normalized excerpts and a full-document SHA-256 digest after newline normalization. Section headings, code examples and the closing marker do not create separate rows. Their original text remains covered by the document digest. The original attachment stays out of Git and CI.

The verifier rejects duplicate IDs, omitted or changed source rows, unrecognized status values, invalid feature references and missing implementation or test files. All 15 section 21 requirements have test references and scope notes. A reference establishes where a check lives. It cannot certify every clause in a compound requirement. Keep partially tested requirements open. Review original text, update mappings and refresh digests together for a new approved specification.

Automated results provide regression evidence only. Manual accessibility review, independently annotated multilingual evaluation, live provider checks and production sign-off remain separate.
