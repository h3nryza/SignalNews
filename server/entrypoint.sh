#!/bin/sh
# Seed /config/feeds.yaml on first start, then run the server.
set -e
CONFIG_PATH="${CONFIG_PATH:-/config/feeds.yaml}"
mkdir -p "$(dirname "$CONFIG_PATH")" "${DATA_DIR:-/data}" 2>/dev/null || true
if [ ! -f "$CONFIG_PATH" ]; then
  echo "No $CONFIG_PATH found; copying the default feeds.yaml"
  cp /app/feeds.default.yaml "$CONFIG_PATH"
fi
exec "$@"
