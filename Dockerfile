FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY server ./server
RUN npm run build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5180 STAGEFORM_DATA_DIR=/data
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force && mkdir -p /data && chown node:node /data
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/server ./server
COPY --from=build --chown=node:node /app/src/fixtures.ts ./src/fixtures.ts
COPY docker-entrypoint.sh ./docker-entrypoint.sh
USER node
EXPOSE 5180
VOLUME ["/data"]
ENTRYPOINT ["sh", "/app/docker-entrypoint.sh"]
CMD ["node", "server/index.mjs"]
