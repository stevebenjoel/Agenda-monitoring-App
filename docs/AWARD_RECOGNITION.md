# Public award recognition · Phase 35

## Scheduling

Open Awards as an administrator and select **Announce the winner automatically** before scheduling a round. This option is independent of the automatic nomination setting. It defaults to off, including for existing rounds. All deadlines are UTC. The administrator can still publish a certified result manually once the ceremony deadline arrives.

The hosted web gateway checks for due awards at startup and every minute. After the publication deadline, it revalidates the signed round, shortlist evidence, voting and judging records, independent audit, eligible winner and two approvals. Scheduled publication also checks the current roles, status and conflicts of the approving administrators and auditor. Invalid or incomplete decisions stop automatic release. A missed ceremony can be processed on restart once the checks pass.

The publication transaction stores the aggregate and citation, records the release and creates notices for verified representatives of the winning institution and any individual nominator. Existing email preferences and worker delivery controls apply. There is no broadcast to every account. The feed and Hall of Fame read published records directly.

## Public results

- Open `/hall-of-fame` for the latest announcement, year filter and search by institution, geography or category.
- Open `/hall-of-fame/{citation}` to verify the recipient and view the published impact, judging, valid vote count, normalized public support, weights and final score for each finalist.
- Open `/api/award-announcements.xml` for the public RSS feed.
- Each matching public institution profile links to the live awards it holds. A public result does not automatically release a private institution profile.

The 64-character citation points to an independently audited award. Award entries are checked against current evidence and the signed aggregate before display. The public response excludes individual votes, judge identities, internal review notes, contact details and private attachments. The programme is independent of the African Union.

## Certificates and badges

Download the scalable SVG certificate or badge from the verification page. Use **Print or save PDF** for a paper or PDF copy. The verification URL uses the configured application origin. When displaying a badge elsewhere, link it to the verification page.

A citation verifies a published record. Downloaded artwork can be edited or retained after withdrawal. Compare the recipient, category, area, year and final score with the live record before relying on a copy. The files are not independently signed PDF documents.

Revoking an award or invalidating shortlisted evidence removes the live result, feed entry and profile badge and stops new downloads. Open verification pages refresh every minute while visible. Prior emails, feed-reader copies, printed certificates and downloaded files cannot be recalled. Use the signed audit history when investigating a dispute.

## Coolify

Use the existing [awards deployment settings](HOSTED_AWARDS.md) and [schema v19](APPWRITE_COOLIFY.md). No new table or variable is required. Keep the signing key in the web runtime only. Confirm the public HTTPS origin before issuing credentials. Preserve the key, compatible build and database backup together.

Rehearse with a test round and distinct accounts. Verify ceremony timing, representative notifications, public and anonymous access, the RSS entry, both SVG downloads, browser printing, stale evidence and revocation. The pilot archive supports 500 published rounds. Check performance with representative staging data before scaling. Local tests simulate Appwrite, identity and award timing.
