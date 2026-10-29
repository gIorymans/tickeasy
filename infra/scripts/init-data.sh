#!/usr/bin/env bash
# Initializes Mongo replication, Kafka topics and MinIO buckets.
# Idempotent: safe to run repeatedly. Run it once the stack is healthy.
set -euo pipefail
export MSYS_NO_PATHCONV=1   # stop Git Bash on Windows from rewriting /opt/... into a Windows path

cd "$(dirname "$0")/../compose"
set -a; . ./.env; set +a

read_list() { grep -v -E '^\s*(#|$)' "$1" || true; }

# Authentication stays inside the container; do not echo credentials.
docker compose exec -T mongodb bash -c \
  'mongosh --quiet --host localhost -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin /opt/tickeasy-mongo/init-replica.js'

while read -r topic partitions; do
  docker compose exec -T kafka /opt/kafka/bin/kafka-topics.sh \
    --bootstrap-server kafka:9092 --create --if-not-exists \
    --topic "$topic" --partitions "${partitions:-3}" --replication-factor 1
done < <(read_list kafka-topics.txt)

while read -r bucket; do
  docker compose exec -T minio sh -c \
    "mc alias set local http://localhost:9000 \"\$MINIO_ROOT_USER\" \"\$MINIO_ROOT_PASSWORD\" >/dev/null && mc mb -p local/$bucket"
done < <(read_list minio-buckets.txt)
