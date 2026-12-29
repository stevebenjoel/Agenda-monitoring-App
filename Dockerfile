FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN npm install -g pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
FROM base AS runtime-deps
RUN pnpm install --prod --frozen-lockfile --ignore-scripts

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-admin ./dist-admin
COPY --from=runtime-deps /app/node_modules ./node_modules
COPY --from=build /app/backend ./backend
COPY --from=build /app/apps/worker ./apps/worker
COPY --from=build /app/research ./research
COPY --from=build /app/data ./data
COPY --from=build /app/src/atlas.json /app/src/atlasData.ts /app/src/study.ts /app/src/indicatorPolicy.json ./src/
USER node
RUN node backend/check-catalogue.mjs

# Private service. The web image remains the default target.
FROM runtime AS worker
HEALTHCHECK --start-period=120s --interval=30s --timeout=5s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","backend/worker.mjs","--au55"]

FROM runtime AS backups
HEALTHCHECK NONE
CMD ["node","backend/recovery.mjs","schedule"]

FROM runtime AS http
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","backend/server.mjs"]

FROM http AS admin
ENV AGENDA_SURFACE=admin

FROM http AS public
ENV AGENDA_SURFACE=public
USER root
RUN rm /app/dist/assets/Dashboard-*.js
USER node

# Transitional website keeps existing staff access until admin DNS is ready.
FROM http AS web
