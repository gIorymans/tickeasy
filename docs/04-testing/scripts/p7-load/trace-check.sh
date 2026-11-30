#!/usr/bin/env bash
# Checks that every Spring Boot service's traces reach SigNoz (README.md, step 0). Run it on
# profile small before switching to peak, and again on peak before the first measurement: on
# 2026-11-29 only catalog and the gateway had spans, so the runs had no traces to explain them.
#
#   docs/04-testing/scripts/p7-load/trace-check.sh
#
# 1. A pod in the cluster calls each service's liveness endpoint, and the catalog through the
#    gateway, with a W3C traceparent that forces sampling, so the result does not depend on the
#    profile's sampling rate.
# 2. Through IAP SSH on VM signoz, ClickHouse counts the spans of those trace ids per service,
#    the spans of the last 10 minutes per service, and the collector's recent export errors.
# Exits non-zero when a service has no span of its test trace.
set -euo pipefail

ns=tickeasy
pod=p7-trace-check
zone=asia-southeast1-a
services="api-gateway:8080 identity:8081 catalog:8082 booking:8083 payment:8084 ticketing:8085 analytics:8086 notification:8087"
run_id="$(head -c 4 /dev/urandom | od -An -tx1 | tr -d ' \n')"

# Trace id per service: 32 hex digits, the run id first so a rerun never matches older spans.
trace_id() { printf '%s%024d' "$run_id" "$1"; }

calls=""
ids=""
n=0
for entry in $services; do
  n=$((n + 1))
  name="${entry%%:*}"
  port="${entry##*:}"
  tid="$(trace_id "$n")"
  ids="$ids,'$tid'"
  calls="$calls curl -s -o /dev/null -w '$name %{http_code}\n' -H 'traceparent: 00-$tid-00f067aa0ba902b7-01' http://$name:$port/actuator/health/liveness;"
done
n=$((n + 1))
via_gateway="$(trace_id "$n")"
ids="${ids#,},'$via_gateway'"
calls="$calls curl -s -o /dev/null -w 'gateway->catalog %{http_code}\n' -H 'traceparent: 00-$via_gateway-00f067aa0ba902b7-01' 'http://api-gateway:8080/api/v1/events?page=0&size=1';"

echo "==> Requests from the cluster (run $run_id)"
kubectl -n $ns delete pod $pod --ignore-not-found >/dev/null
kubectl -n $ns run $pod --rm -i --quiet --restart=Never --image=curlimages/curl:8.11.1 \
  --command -- sh -c "$calls"

echo "==> Waiting 30 s for the exporters (5 s batches) and the collector (5 s batches)"
sleep 30

remote="$(cat <<EOF
set -e
ch() { sudo docker exec -i signoz-telemetrystore-clickhouse-0-0 clickhouse-client --format PrettyCompactMonoBlock; }
echo '--- spans of the test traces, per service'
echo "SELECT serviceName, count() AS spans, groupUniqArray(name) AS names FROM signoz_traces.distributed_signoz_index_v3 WHERE timestamp > now() - INTERVAL 15 MINUTE AND traceID IN ($ids) GROUP BY serviceName ORDER BY serviceName" | ch
echo '--- every span of the last 10 minutes, per service (sampled traffic)'
echo "SELECT serviceName, count() AS spans FROM signoz_traces.distributed_signoz_index_v3 WHERE timestamp > now() - INTERVAL 10 MINUTE GROUP BY serviceName ORDER BY serviceName" | ch
echo '--- collector errors of the last 15 minutes'
c=\$(sudo docker ps --format '{{.Names}}' | grep -m1 ingester)
sudo docker logs --since 15m "\$c" 2>&1 | grep -iE '"level":"(error|warn)"|error' | tail -20 || echo '(none)'
EOF
)"

echo "==> SigNoz (IAP SSH to tickeasy-signoz)"
result="$(gcloud compute ssh tickeasy-signoz --zone "$zone" --tunnel-through-iap --quiet \
  --command "echo $(printf '%s' "$remote" | base64 | tr -d '\n') | base64 -d | bash" </dev/null)"
echo "$result"

echo "==> Verdict"
section="$(echo "$result" | sed -n '/spans of the test traces/,/every span of the last/p')"
missing=""
for entry in $services; do
  name="${entry%%:*}"
  service="$name"
  [ "$name" = api-gateway ] || service="$name-service"
  echo "$section" | grep -q "[[:space:]]$service[[:space:]]" || missing="$missing $service"
done
if [ -n "$missing" ]; then
  echo "FAIL: no span from:$missing" >&2
  for service in $missing; do
    name="${service%-service}"
    echo "--- $name: exporter settings and export log lines" >&2
    kubectl -n $ns exec "deploy/$name" -- sh -c \
      'env | grep -E "^(OTEL_|TRACING_|MANAGEMENT_)" | sort; wget -q -O- -T 5 --post-data="" "$OTEL_EXPORTER_OTLP_ENDPOINT/v1/traces" 2>&1 | head -c 200; echo' >&2 || true
    kubectl -n $ns logs "deploy/$name" --since=30m | grep -iE 'otlp|opentelemetry|export|span' | tail -10 >&2 || true
  done
  exit 1
fi
echo "PASS: every service exported its test trace"
