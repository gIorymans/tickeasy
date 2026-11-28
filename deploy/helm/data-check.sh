#!/usr/bin/env bash
# Checks the data tier from inside the cluster with a one-off Job (ADR-0004 section 8).
#
#   deploy/helm/data-check.sh <cloud> drain    before profile off: the outboxes are empty and
#                                              every consumer group has caught up
#   deploy/helm/data-check.sh <cloud> verify   after a deploy: MongoDB is a writable primary,
#                                              Kafka answers, the search index exists
#
# Cloud SQL, MongoDB, Kafka and Elasticsearch only accept the VPC, so the checks run as pods
# with the credentials of the application's own Kubernetes Secrets; nothing secret leaves the
# cluster. Needs kubectl pointing at the production cluster and tofu able to read the state.
set -euo pipefail

cloud="${1:?usage: data-check.sh <cloud> <drain|verify>}"
mode="${2:?usage: data-check.sh <cloud> <drain|verify>}"
timeout_min="${DATA_CHECK_TIMEOUT_MIN:-10}"

here="$(cd "$(dirname "$0")" && pwd)"
stack="$here/../../infra/envs/prod-$cloud"
out() { tofu -chdir="$stack" output -raw "$1"; }

ns=tickeasy
pg_host="$(out postgres_host)"
data_ip="$(out vm_data_ip)"
job="data-${mode}-$(date +%s)"
deadline_s=$((timeout_min * 60))

# Every container polls until its condition holds or the deadline passes.
poll() { # <seconds> <label> <command...>
  cat <<EOF
end=\$((\$(date +%s) + $1))
until $3; do
  if [ "\$(date +%s)" -ge "\$end" ]; then echo "$2: not reached within $1 s" >&2; exit 1; fi
  sleep 10
done
echo "$2: ok"
EOF
}

pg_env() {
  for db in identity booking payment ticketing analytics notification; do
    cat <<EOF
            - name: PG_${db^^}
              valueFrom: {secretKeyRef: {name: ${db}-secrets, key: POSTGRES_PASSWORD}}
EOF
  done
}

container() { # <name> <image> <script> [extra env yaml]
  local script
  script="$(printf '%s\n' "$3" | sed 's/^/              /')"
  cat <<EOF
        - name: $1
          image: $2
          resources: {requests: {cpu: 10m, memory: 128Mi}, limits: {memory: 384Mi}}
          command: ["sh", "-c"]
          args:
            - |
$script
          env:
            - {name: KAFKA, value: "$data_ip:9094"}
            - {name: PGHOST, value: "$pg_host"}
            - {name: PGSSLMODE, value: require}
            - name: MONGO_URI
              valueFrom: {secretKeyRef: {name: catalog-secrets, key: SPRING_DATA_MONGODB_URI}}
            - name: ELASTIC_PASSWORD
              valueFrom: {secretKeyRef: {name: catalog-secrets, key: ELASTIC_PASSWORD}}
${4:-}
EOF
}

case "$mode" in
  drain)
    pg_pending='total=0
for db in identity booking payment ticketing analytics notification; do
  eval "export PGPASSWORD=\$PG_$(echo "$db" | tr a-z A-Z)"
  n=$(psql -U "$db" -d "$db" -tAc "select count(*) from outbox_events where status = '"'"'PENDING'"'"'") || return 1
  [ "$n" = 0 ] || echo "$db: $n pending"
  total=$((total + n))
done
[ "$total" = 0 ]'
    mongo_pending='[ "$(mongosh --quiet "$MONGO_URI" --eval "db.catalog_outbox_messages.countDocuments({status: \"PENDING\"})")" = 0 ]'
    # A broker that does not answer must not read as "no lag".
    kafka_lag='groups=$(/opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server "$KAFKA" --describe --all-groups 2>/dev/null) || return 1
echo "$groups" | awk '"'"'$6 ~ /^[0-9]+$/ { lag += $6 } END { print "lag " lag + 0; exit (lag + 0 > 0) }'"'"''
    init="$(container postgres-outbox postgres:17-alpine "pending() {
$pg_pending
}
$(poll "$deadline_s" "PostgreSQL outboxes empty" pending)" "$(pg_env)")
$(container mongo-outbox mongo:8.0 "$(poll "$deadline_s" "MongoDB outbox empty" "$mongo_pending")")"
    main="$(container kafka-lag apache/kafka:3.9.1 "lagging() {
$kafka_lag
}
$(poll "$deadline_s" "Kafka consumer lag zero" lagging)")"
    ;;
  verify)
    mongo_primary='[ "$(mongosh --quiet "$MONGO_URI" --eval "db.hello().isWritablePrimary")" = true ]'
    kafka_up='/opt/kafka/bin/kafka-topics.sh --bootstrap-server "$KAFKA" --list >/dev/null 2>&1'
    # Catalog creates the index on its first synchronisation pass, seconds after it starts.
    es_index="curl -fsS -o /dev/null -u \"elastic:\$ELASTIC_PASSWORD\" http://$data_ip:9200/catalog-events-v2"
    init="$(container mongo-primary mongo:8.0 "$(poll "$deadline_s" "MongoDB writable primary" "$mongo_primary")")
$(container kafka-broker apache/kafka:3.9.1 "$(poll "$deadline_s" "Kafka broker" "$kafka_up")")"
    main="$(container search-index curlimages/curl:8.17.0 "$(poll "$deadline_s" "Search index catalog-events-v2" "$es_index")")"
    ;;
  *) echo "Unknown mode: $mode" >&2; exit 1 ;;
esac

manifest="$(mktemp)"
trap 'rm -f "$manifest"; kubectl -n "$ns" delete job "$job" --ignore-not-found --wait=false >/dev/null 2>&1 || true' EXIT
cat > "$manifest" <<EOF
apiVersion: batch/v1
kind: Job
metadata:
  name: $job
  labels: {app.kubernetes.io/part-of: tickeasy, app.kubernetes.io/component: data-check}
spec:
  backoffLimit: 0
  activeDeadlineSeconds: $((deadline_s * 3 + 300))
  template:
    metadata:
      labels: {app.kubernetes.io/part-of: tickeasy, app.kubernetes.io/component: data-check}
    spec:
      restartPolicy: Never
      initContainers:
$init
      containers:
$main
EOF

if [ -n "${DATA_CHECK_DRY_RUN:-}" ]; then cat "$manifest"; exit 0; fi
echo "==> Data check: $mode (job $job)"
kubectl -n "$ns" apply -f "$manifest" >/dev/null

# The Job finishes as Complete or Failed; the pod is gone with the Job, so logs are read first.
while true; do
  state="$(kubectl -n "$ns" get job "$job" -o jsonpath='{range .status.conditions[?(@.status=="True")]}{.type}{"\n"}{end}')"
  case "$state" in
    *Complete*|*Failed*) break ;;
  esac
  sleep 10
done
kubectl -n "$ns" logs "job/$job" --all-containers --prefix 2>/dev/null || true
if [[ "$state" == *Failed* ]]; then
  echo "Data check $mode failed." >&2
  exit 1
fi
echo "Data check $mode passed."
