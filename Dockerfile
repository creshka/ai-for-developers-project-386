FROM node:22.22.3-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS build
RUN npm ci
COPY api/ api/
COPY scripts/generate.mjs scripts/
COPY src/ src/
COPY index.html tsconfig.json vite.config.ts ./
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATABASE_PATH=/data/slotly.sqlite
RUN npm ci --omit=dev && npm cache clean --force && mkdir /data && chown node:node /data
COPY --from=build /app/dist/ dist/
COPY --from=build /app/generated/openapi.json generated/
COPY server/app.ts server/start.ts server/catalog.ts server/slots.ts server/bookings.ts server/
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "server/start.ts"]
