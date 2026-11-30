#!/usr/bin/env bash
# Runs seed.py inside the production cluster (README.md, step 2).
#
#   docs/04-testing/scripts/p7-load/seed-job.sh seed|status|reconcile|checkin|reset-checkin|cleanup [out-dir]
#
# Needs kubectl on the production cluster. The pod reads every password from the secrets the
# services already use, so none passes through this machine. The password of the load-test
# accounts is generated once into the secret `loadtest-accounts` and reused by later runs; `seed`
# saves the manifest the k6 scripts need to <out-dir>/manifest.json (default .tools/p7-load).
set -euo pipefail

action="${1:?usage: seed-job.sh seed|status|reconcile|checkin|reset-checkin|cleanup [out-dir]}"
out="${2:-.tools/p7-load}"
here="$(cd "$(dirname "$0")" && pwd)"
ns=tickeasy
pod="p7-seed-$action"

pg_host="$(kubectl -n $ns get deploy booking -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="POSTGRES_HOST")].value}')"
redis_host="$(kubectl -n $ns get deploy booking -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="REDIS_HOST")].value}')"

if ! kubectl -n $ns get secret loadtest-accounts >/dev/null 2>&1; then
  kubectl -n $ns create secret generic loadtest-accounts \
    --from-literal=PASSWORD="Lt-$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20)" >/dev/null
fi
kubectl -n $ns create configmap p7-seed --from-file=seed.py="$here/seed.py" \
  --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n $ns delete pod "$pod" --ignore-not-found >/dev/null

secret() { printf '{"name":"%s","valueFrom":{"secretKeyRef":{"name":"%s","key":"%s"}}}' "$1" "$2" "$3"; }
env_json="[
  {\"name\":\"PG_HOST\",\"value\":\"$pg_host\"},
  {\"name\":\"REDIS_HOST\",\"value\":\"$redis_host\"},
  $(secret MONGO_URI catalog-secrets SPRING_DATA_MONGODB_URI),
  $(secret REDIS_PASSWORD booking-secrets REDIS_PASSWORD),
  $(secret PG_PASSWORD_IDENTITY identity-secrets POSTGRES_PASSWORD),
  $(secret PG_PASSWORD_BOOKING booking-secrets POSTGRES_PASSWORD),
  $(secret PG_PASSWORD_NOTIFICATION notification-secrets POSTGRES_PASSWORD),
  $(secret PG_PASSWORD_TICKETING ticketing-secrets POSTGRES_PASSWORD),
  $(secret PG_PASSWORD_ANALYTICS analytics-secrets POSTGRES_PASSWORD),
  $(secret LOADTEST_PASSWORD loadtest-accounts PASSWORD)"
for var in READ_EVENTS BOOK_EVENTS BOOK_STOCK SCARCE_STOCK ACCOUNTS CHECKIN STAFF CHECKIN_TICKETS; do
  if [ -n "${!var:-}" ]; then env_json="$env_json, {\"name\":\"$var\",\"value\":\"${!var}\"}"; fi
done
env_json="$env_json]"

kubectl -n $ns run "$pod" --restart=Never --image=python:3.12-slim --overrides="{
  \"spec\": {
    \"restartPolicy\": \"Never\",
    \"containers\": [{
      \"name\": \"seed\", \"image\": \"python:3.12-slim\",
      \"command\": [\"sh\", \"-c\", \"pip install -q --disable-pip-version-check --root-user-action=ignore pymongo 'psycopg[binary]' bcrypt redis && python -u /seed/seed.py $action\"],
      \"env\": $env_json,
      \"volumeMounts\": [{\"name\": \"seed\", \"mountPath\": \"/seed\"}]
    }],
    \"volumes\": [{\"name\": \"seed\", \"configMap\": {\"name\": \"p7-seed\"}}]
  }
}" >/dev/null

# No resource request: a short job, and profile small has almost no CPU left to reserve.
if ! kubectl -n $ns wait --for=jsonpath='{.status.phase}'=Running "pod/$pod" --timeout=180s >/dev/null 2>&1   && [ "$(kubectl -n $ns get pod "$pod" -o jsonpath='{.status.phase}')" = Pending ]; then
  kubectl -n $ns describe pod "$pod" | tail -5 >&2
  kubectl -n $ns delete pod "$pod" --wait=false >/dev/null
  exit 1
fi
log="$(mktemp)"
kubectl -n $ns logs -f "$pod" | tee "$log" | grep -v '^MANIFEST ' || true
for _ in $(seq 1 30); do
  phase="$(kubectl -n $ns get pod "$pod" -o jsonpath='{.status.phase}')"
  case "$phase" in Succeeded|Failed) break ;; esac
  sleep 2
done
if grep -q '^MANIFEST ' "$log"; then
  mkdir -p "$out"
  grep '^MANIFEST ' "$log" | sed 's/^MANIFEST //' > "$out/manifest.json"
  echo "Manifest: $out/manifest.json"
fi
kubectl -n $ns delete pod "$pod" --wait=false >/dev/null
rm -f "$log"
[ "$phase" = Succeeded ]
