# Institutional participation · Phase 32

## Public profiles

Open Institutions, a released project or the institution link in a country or continental ranking. Only current catalogue releases and eligible public bulletins can supply profiles. A ranked implementer can receive submissions before a catalogue project is released. The gateway uses the same public institution identifier for new requests through either route.

The verified representative label means at least one approved account has a recorded authority check and an active app profile. It does not endorse the organization, validate its performance or confer staff privileges. Representatives use individual Appwrite accounts with verified email. Account holders should never share credentials.

## Submitting and tracking

1. Sign in, verify your email and open the institutional profile.
2. To represent the institution, enter your role, official directory or register link and an explanation. Use only public references. Omit identity documents, personal contact details, credentials and confidential data.
3. Citizens can submit observations, proposed corrections or evidence about the institution, a project or a specific bulletin. Evidence requires a public HTTPS reference or a private UTF-8 text file of at most 8 KiB. Representatives choose whether they submit evidence personally or for the institution. Open assessments under Participate remain a separate workflow.
4. Use the institutional dashboard to withdraw pending requests. Account history shows reasons, attachments and decisions. Release representation there to cancel the mandate and reject pending official work. Previously published descriptions remain independently reviewable and revocable.

## Reviewer procedure

Use an MFA-protected reviewer account and open Profile reviews. Check the verified applicant address, role and mandate against an official register, independently sourced callback or authenticated authorization letter. Treat uploaded text and external links as untrusted. Never rely on a contact supplied solely by the applicant. Reject unverifiable cases and leave conflicted cases to another reviewer. Record a method for approval and a reason suitable for the applicant. A verified email alone cannot establish authority.

Only approved profile descriptions become public. Accepted citizen contributions and institutional evidence stay in the private review list for [adjudication and optional AI comparison](EVIDENCE_ADJUDICATION.md). Verify sources separately and use the existing release controls for corrections. Withdraw outdated releases when warranted. No submission directly changes published indicators, awards, rankings or scores. Private text downloads require owner or reviewer access. Approval rechecks attachment integrity and target availability.

## Deployment

Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md). Preserve a tested backup and matching release. Run `pnpm schema:plan`, `pnpm schema:apply` and `pnpm schema:check` in the migration environment before switching services. Version 18 adds the private `participation` table keyed by request ID. Keep gateway, worker and backup builds aligned. No additional environment variables are required.

Legacy claims lack verification records. Withdraw pending claims or release approved representation in account history and apply again. Reviewers can also reject or revoke legacy claims. Existing claims do not automatically receive verified permissions.

On staging, test distinct member and MFA reviewer accounts, real mail delivery, private storage, notifications, revocation, a withdrawn bulletin and recovery from a new backup. Local QA uses simulated Appwrite services.
