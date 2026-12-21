# Phase 22 · Appwrite runtime and worker

Use [node-appwrite 22.1.3](https://github.com/appwrite/sdk-for-node/tree/22.1.3) with Appwrite 1.8.1. Keep the frozen lockfile in the build. Repeat the staging checks when upgrading either side.

## Two server keys

Create two project [API keys](https://appwrite.io/docs/advanced/platform/api-keys). Select only these scopes.

| Coolify service                       | Runtime secret                       | Scopes                                                                                                                |
| ------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Web gateway                           | `APPWRITE_API_KEY`                   | `rows.read`, `rows.write`, `buckets.read`, `files.read`, `files.write`, `sessions.write`, `users.read`, `users.write` |
| Private worker                        | `APPWRITE_WORKER_KEY`                | `rows.read`, `rows.write`, `buckets.read`, `files.write`                                                              |
| Optional email on the same worker key | Only for `AGENDA_EMAIL_ENABLED=true` | Add `users.read`, `messages.write`                                                                                    |

[TablesDB transactions](https://github.com/appwrite/appwrite/blob/1.8.1/src/Appwrite/Platform/Modules/Databases/Http/TablesDB/Transactions/Create.php) use row write access. The gateway creates sessions, checks license holders and can revoke sessions. The worker inspects the private exports bucket and writes and removes generated files. Optional Messaging uses an active email target belonging to the verified account. Missing or mismatched targets suppress delivery.

Keep schema, key management, backups and bucket administration outside both services. Server keys can reach project data across users. Keep the project dedicated, use separate values, restrict access to Coolify secrets and rotate them independently. Retire temporary provisioning credentials after migration checks.

## Phase 23 · Verify before connecting the domain

Use a one-off process for each role with the shared project identifiers, its own key and `BACKEND_MODE=appwrite` set only in that process. Leave the deployed services offline. No site domain is needed for these commands. Keep optional email disabled.

```sh
# Web environment only
node backend/runtime-check.mjs web --probe
# Separate worker environment only
node backend/runtime-check.mjs worker --probe
```

The web probe uses a local placeholder origin when the site origin is blank. It opens no listener. After the standard checks, each probe stages a single private row in a 60-second transaction, reads it back, requests rollback and checks that the row is absent. The gateway tests an event and the worker tests its heartbeat. Neither starts the scheduler, sends mail or changes user sessions. Test file writes and full sign-in separately in staging. A successful probe does not enable either service.

## Staging sequence

1. Follow [Appwrite and Coolify](APPWRITE_COOLIFY.md) for the schema and Docker build. Start with `BACKEND_MODE=offline`. Set `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_DATABASE_ID` and `APPWRITE_BUCKET_ID` in both services. Use the same image, port 8080 and one replica per service. Give each process only its own secret at runtime. Keep secrets out of build arguments and Vite.
2. Register the site hostname as a Web platform in Appwrite. Set the web service's `SITE_ORIGIN` to its HTTPS origin and configure Appwrite Auth SMTP. Match the project session lifetime to the gateway's eight-hour cookie. Preserve the host and route `/auth/verify` and `/auth/reset` to the gateway. Redact query strings and request bodies in proxy and telemetry logs. The browser clears link parameters and waits for explicit confirmation. MFA uses a six-digit email code.
   For Google sign-in, enable the Google OAuth provider in Appwrite and configure the exact callback shown in its provider settings in Google Cloud. Register the site hostname in Appwrite's Web platform list. The gateway uses `/auth/google` and `/auth/google/callback`; do not cache them or log callback query strings. New Google accounts receive a Member profile after agreeing to the data policy; existing profile roles, locks and MFA remain in force. Test registration, existing users, MFA and rejected callbacks with disposable accounts before enabling production use.
3. Before starting either long-running service, use an isolated one-off container with its own settings and `BACKEND_MODE=appwrite`. Run `node backend/runtime-check.mjs web` or `node backend/runtime-check.mjs worker` as appropriate. From a checkout with injected settings use `pnpm check:web` or `pnpm check:worker`. Offline or failed checks exit nonzero. Each reads limited metadata and rows, opens an empty transaction and rolls it back. No jobs run. These checks cannot prove all write scopes or email delivery.
4. Enable staging web with `BACKEND_MODE=appwrite` and the default command. Check `/ready`. Test registration, verification, MFA, password reset, revocation and private upload and download with disposable accounts.
5. Enable the [private worker](HOSTED_RESEARCH.md) using `node backend/worker.mjs`, with no public route. Check internal `/ready` after its first tick and confirm its heartbeat. Run one controlled research job and export to verify row writes and file generation. Leave AI, source connectors and [optional email](HOSTED_NOTIFICATIONS.md) disabled until configured. Email also requires the canonical `SITE_ORIGIN` on the worker and an Appwrite Messaging provider. Verify receipt and opt-out with a controlled mailbox.
6. On failure, stop the worker and return the web service to offline mode. Preserve data and check outstanding jobs before retrying. Complete the [release gates](PRODUCTION_RECOVERY.md) before production.
