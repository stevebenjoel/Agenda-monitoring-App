# Phase 8 public site and local access

Open [the website](http://127.0.0.1:5173/) after starting the local preview. The atlas and framework use bundled public snapshots. The six sample institutions and their projects are fictional. Directory entries come from an explicit fixture snapshot. New discoveries, raw evidence, ballots and private research never automatically appear on public pages.

## Set up the local operator

1. Open [registration](http://127.0.0.1:5173/register). Use a test email and a unique local password of at least 12 characters.
2. Expand **First administrator setup** and paste the one-time code from `.local/administrator-code.txt` in the project folder. Keep the code private. The worker generates it locally and consumes its database entry on successful registration. No default administrator password exists.
3. Open [Administration](http://127.0.0.1:5173/admin). Use **Research Director** for earlier phases. An ordinary registration always starts as a member. Sign out before creating another identity or use another browser profile.

## Server permissions

| Access | Available actions |
| --- | --- |
| Visitor | View the atlas, comparison, framework, projects, demonstration profiles and reviewed descriptions |
| Member | Save institutions, edit preferences, change password, request deletion, submit claims and corrections and withdraw pending requests |
| Institution representative | Propose descriptions only for institutions with an approved claim |
| Researcher | View operational counters and mission status, plan and create research missions |
| Editor | View operational counters, review claims, profile changes and corrections, revoke representation or published descriptions |
| Auditor | View counters and the latest 100 account and review events |
| Administrator | All staff features, role assignment, suspension and the private research simulation |

Representation is an additional per-institution permission. Other roles are mutually exclusive. Staff cannot change their own role or suspend themselves. Role changes and suspension invalidate active sessions. Reviewers cannot decide their own requests or review an institution they represent. An administrator cannot bypass these checks through the account API.

## Try a profile review

Use a second test account to open [Institutions](http://127.0.0.1:5173/institutions). Submit a fictional affiliation. The Editor or Administrator records a decision and reason under [Profile reviews](http://127.0.0.1:5173/review). An approved representative can use the [institution dashboard](http://127.0.0.1:5173/institution/dashboard) to propose a description. A separate approval publishes the text in the local preview. Check the public profile while signed out. Revoking a claim blocks further edits and rejects pending descriptions. Previously published revisions can be revoked separately.

## Boundaries and verification

The loopback worker uses SQLite, salted scrypt password verifiers and eight-hour HttpOnly SameSite sessions. It checks the origin on writes. Local filesystem access remains privileged. Use fictional data. Keep the worker, SQLite files and bootstrap code off public hosts. Access events record actions and IDs. Deletion requests require manual processing. Language and email preferences are saved locally.

The static Coolify image serves bundled pages only. It returns an offline response for account APIs. Live Appwrite authentication, email verification and recovery, privileged MFA, notifications, production storage and role migration remain pending. The earlier awards and assessment desks remain simulations within the administrator workspace. Local accounts do not establish voter eligibility.

Run `pnpm test`, `pnpm build` and `pnpm test:browser`. The browser rehearsal uses an isolated database, separate administrator and representative sessions and a signed-out visitor. It leaves the operator’s local database untouched.
