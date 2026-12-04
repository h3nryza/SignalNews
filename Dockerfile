# syntax=docker/dockerfile:1
# SignalNews container: static reader + API + daily collector in one small image.

# ---- build stage: production deps + dist/ (built with empty data) ----
# node:22-alpine, pinned by digest (Dependabot bumps the tag and digest together)
FROM node:26-alpine@sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f AS build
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
FROM node:26-alpine@sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f
# Alpine security fixes published after the base image was built. Behind a TLS-inspecting proxy this
# step needs the proxy CA at build time; the Trivy gate in CI fails the release if it is skipped.
RUN apk upgrade --no-cache \
 # npm, npx, corepack and yarn are not used at runtime (the server is plain `node`) and bundle
 # their own vulnerable dependencies, so drop them to shrink the attack surface.
 && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
LABEL org.opencontainers.image.title="SignalNews" \
      org.opencontainers.image.description="Read-only, YAML-configured news, video and podcast reader that runs as a container or on GitHub Pages" \
      org.opencontainers.image.url="https://h3nryza.github.io/SignalNews/" \
      org.opencontainers.image.documentation="https://github.com/h3nryza/SignalNews/blob/main/docs/getting-started.md" \
      org.opencontainers.image.source="https://github.com/h3nryza/SignalNews" \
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
