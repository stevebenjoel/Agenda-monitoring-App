FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN npm install -g pnpm@11.25.0
COPY package.json pnpm-lock.yaml ./
FROM base AS runtime-deps
RUN pnpm install --prod --frozen-lockfile --ignore-scripts

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY --from=build /app/dist ./dist
COPY --from=runtime-deps /app/node_modules ./node_modules
COPY --from=build /app/backend ./backend
COPY --from=build /app/research ./research
COPY --from=build /app/data ./data
COPY --from=build /app/src/portfolio.json /app/src/atlas.json ./src/
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","backend/server.mjs"]
