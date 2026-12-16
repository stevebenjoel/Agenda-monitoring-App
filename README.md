# Agenda Monitoring

React and TypeScript starter with Vite and the Appwrite web SDK. The initial page works offline from Appwrite and makes no backend requests.

## Local development

Use Node.js 24 and pnpm 11.25.0. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Run `pnpm build` to type-check and generate `dist/`. Use `pnpm preview` to inspect the build.

## Coolify

Once the starter is pushed, select the GitHub repository and branch `main`. Choose the Dockerfile build pack, use the root Dockerfile, expose container port `8080`, and use `/health` for HTTP health checks. This image serves the frontend only. Appwrite runs separately.

Leave both build arguments blank until the domain is ready. Then register the frontend hostname as a web platform in Appwrite and supply these public build arguments in Coolify.

| Name | Value |
| --- | --- |
| VITE_APPWRITE_ENDPOINT | Public Appwrite API URL ending in `/v1` |
| VITE_APPWRITE_PROJECT_ID | Appwrite project ID |

Rebuild after changing either value. Vite embeds them in browser code. Keep API keys and server credentials out of the frontend. For local testing later, copy `.env.example` to `.env.local`, fill in the public values and restart Vite.
