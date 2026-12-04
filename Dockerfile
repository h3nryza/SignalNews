# syntax=docker/dockerfile:1
# SignalDesk container: static reader + API + daily collector in one small image.

# ---- build stage: production deps + dist/ (built with empty data) ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY collector ./collector
COPY scripts ./scripts
COPY server ./server
COPY web ./web
COPY docs ./docs
COPY feeds.yaml ./feeds.yaml
# no data directory in the image: the build writes a "first collection pending" index
RUN npm run build

# ---- runtime stage ----
FROM node:22-alpine
LABEL org.opencontainers.image.title="SignalDesk" \
      org.opencontainers.image.description="Read-only, YAML-configured news, video and podcast reader" \
      org.opencontainers.image.source="https://github.com/h3nryza/Claude_SignalDesk" \
      org.opencontainers.image.licenses="MIT"
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    DIST_DIR=/app/dist \
    DATA_DIR=/data \
    CONFIG_PATH=/config/feeds.yaml
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/collector ./collector
COPY --from=build --chown=node:node /app/server ./server
COPY --from=build --chown=node:node /app/web ./web
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/feeds.yaml ./feeds.default.yaml
RUN mkdir -p /data /config && chown node:node /data /config && chmod +x /app/server/entrypoint.sh
VOLUME ["/data", "/config"]
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
ENTRYPOINT ["/app/server/entrypoint.sh"]
CMD ["node", "server/index.mjs"]
