# Staff site and research operations

The `web` target serves the public surface. Authorized staff use the separate admin site. ADMIN_ORIGIN is optional and can direct old administration links to the staff site. No new migration is needed for this separation.

After DNS is ready, deploy one version of this repository to three separate Coolify applications. Keep secrets in the platform. Never put credentials into a Docker build argument or a browser variable.

| App | Docker target | Runtime | Origin |
|---|---|---|---|
| Staff | admin | node backend/server.mjs | https://admin.agenda2063monitor.online |
| Public | public | node backend/server.mjs | https://agenda2063monitor.online |
| AU55 | worker | node backend/worker.mjs --au55 | Private network only |

## Before rollout

1. Confirm the proposed admin hostname, DNS and TLS. Register both web hosts in the Appwrite project and check the Google login callback on each. Use separate host-only sessions. Require verified staff accounts and MFA. Have at least three distinct staff available to test preparation, independent verification and publication.
2. Compare local environment **names** with each Coolify app. Use the existing production Appwrite project, database and buckets. Set BACKEND_MODE=appwrite and SITE_ORIGIN to each site's own HTTPS origin. Set ADMIN_ORIGIN on web. Use distinct server-side APPWRITE_API_KEY credentials with the required backend scopes. Keep APPWRITE_WORKER_KEY private to AU55 and schema privileges out of all three services. The Docker targets set AGENDA_SURFACE automatically. Do not override it. Bare Node launches must set it explicitly to public or admin.
3. Keep paid AI stopped, all spending ceilings, reservations and publisher permissions unchanged. Back up Appwrite and verify the backup. With the separate schema credential run node backend/migrate.mjs plan, review, then apply and check using the same command with the corresponding mode. Schema v36 adds deskCases, deskHistory and deskRuns. Never clear historical reservations during upgrades.
4. Use the same Git commit and Dockerfile for each deployment. Deploy admin first, check /ready on port 8080 and sign in at /admin/operations. Deploy web next and check public staff redirects and rejection of staff API requests. Deploy worker last. Verify /ready, one AU55 instance, matching heartbeat and ordinary collection before queueing work. If a deployment fails, stop the rollout and restore previous images, keeping additive data intact.

## Mail

Keep existing Appwrite SMTP and Messaging settings for Resend. AU55 requires public SITE_ORIGIN and AGENDA_EMAIL_ENABLED=true for opted-in notifications. Verify delivery separately from account mail.

## Branded Appwrite sign-in address

The shared Appwrite instance currently serves other applications. Keep its existing address and settings in place. The prepared `deploy/agenda-auth-router.yaml` adds a separate HTTPS route for `auth.agenda2063monitor.online/v1` to that instance. Confirm the target container and proxy network still match before installation. The proxy must issue a valid certificate before changing any application endpoint.

Google's authorized redirect URI must include `https://auth.agenda2063monitor.online/v1/account/sessions/oauth2/callback/google/6b239ef2001be522a38d`. Keep the existing callback registered during the transition. Register the admin hostname as an Appwrite Web platform. For each app, change `APPWRITE_ENDPOINT` to `https://auth.agenda2063monitor.online/v1` only after the route and certificate work. Deploy the website, admin and worker one at a time, verifying each before proceeding. Compare environment names with Coolify before each deployment.

Check Google sign-in using a test account and confirm the consent screen shows the intended name. Google branding settings may require separate changes. Restore the previous endpoint if the new route or sign-in fails. Never change Appwrite's global domain solely for this application.

## Acceptance

1. From a verified public account submit an institution. Check that an unrelated member cannot see it. Review and publish using independent accounts. Confirm public attribution, private notes excluded and no automatic grant of representative rights.
2. Register a project and milestone using their parent IDs. Assign field work, return a case, revise and resubmit it. Check that withdrawal hides related public records. Source, investigation, correction and field notes stay private. A correction case does not silently overwrite a public record. Withdraw incorrect entries and publish reviewed replacements under distinct references.
3. Use Research Director for collection, publisher rights and paid processing controls. In Research operations use Research inbox for leads and Worker tasks for archive searches, indexing and refresh requests. Check status and Activity. Verify the archive search produces no provider charges. A lead or self-reported claim alone is insufficient for independent verification.
4. Confirm Administrator access, research staff preparation, FieldOfficer assignment visibility, reviewer separation and read-only audit access. Revoke a test role and verify writes fail. Never grant rights to publishers or authorize paid work just to test startup.

Run pnpm test:help, pnpm build, pnpm test:public, node tests/desk-browser.mjs and node --test tests/desk.test.mjs locally with Node 24 and Edge installed. Browser fixtures do not verify production credentials.

## Repository layout

The website entry is in `apps/web/src`. Admin entry and staff screens are in `apps/admin/src`. The AU55 worker entry is in `apps/worker/worker.mjs`, with the existing `backend/worker.mjs` command kept as a compatibility wrapper. The frontend shell is in `packages/shared/src` and shared components remain in `src` and server services in `backend`. Both frontend bundles are built together. The admin image serves `dist-admin`, while the website serves `dist`.

Deploy one app at a time. The website uses the default `web` target, which enforces the public surface. The admin uses `admin`, and the worker uses `worker`. The running older worker can continue until its separate deployment is authorized, although its version will differ from the new website and admin builds.
