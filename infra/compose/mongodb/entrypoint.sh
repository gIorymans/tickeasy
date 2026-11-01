#!/usr/bin/env bash
# Keep the internal authentication key across restarts; never print it.
set -euo pipefail
key=/data/configdb/replica.key
if [ ! -s "$key" ]; then
  umask 077
  openssl rand -base64 756 > "$key"
fi
chown mongodb:mongodb "$key"
chmod 400 "$key"
exec /usr/local/bin/docker-entrypoint.sh "$@"
