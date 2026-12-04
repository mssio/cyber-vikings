FROM node:26-alpine AS base
WORKDIR /app
RUN npm install --global corepack && corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS run
RUN pnpm install --prod --frozen-lockfile
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src/net/protocol.js ./src/net/protocol.js
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --start-period=5s CMD wget -qO- http://localhost:3000/healthz || exit 1
CMD ["node", "server/index.js"]
