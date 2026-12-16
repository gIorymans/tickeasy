#!/usr/bin/env bash
# Installs or upgrades the cluster add-ons and the Tickeasy chart (ADR-0004 sections 2 and 10).
#
#   deploy/helm/deploy.sh <cloud> <image-tag> [helm args...]   e.g. deploy/helm/deploy.sh gcp 2639f10
#
# Extra arguments go to the Tickeasy release, e.g. --set components.web.enabled=false on a first
# install, before the Web App image exists (its build needs the live API, see cloudbuild-web.yaml).
#
# Needs helm, kubectl pointing at the production cluster, and tofu able to read the state of
# infra/envs/prod-<cloud>: every endpoint and the profile come from its outputs.
set -euo pipefail

cloud="${1:?usage: deploy.sh <cloud> <image-tag>}"
tag="${2:?usage: deploy.sh <cloud> <image-tag>}"
helm="${HELM:-helm}"

here="$(cd "$(dirname "$0")" && pwd)"
stack="$here/../../infra/envs/prod-$cloud"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

out() { tofu -chdir="$stack" output "$@"; }

profile="$(out -raw profile)"
if [ "$profile" = off ]; then
  echo "Profile is off: there is no cluster to deploy to." >&2
  exit 1
fi
out -raw helm_values > "$work/infra-values.yaml"

case "$cloud" in
  gcp) eso_identity=(--set "serviceAccount.annotations.iam\.gke\.io/gcp-service-account=$(out -raw external_secrets_gsa)") ;;
  *) echo "Unsupported cloud: $cloud" >&2; exit 1 ;;
esac

"$helm" repo add traefik https://traefik.github.io/charts --force-update >/dev/null
"$helm" repo add external-secrets https://charts.external-secrets.io --force-update >/dev/null
"$helm" repo add signoz https://charts.signoz.io --force-update >/dev/null
"$helm" repo update traefik external-secrets signoz >/dev/null

# 10 minutes: on a new cluster the first pull of the operator image from ghcr.io took 5.5 minutes
# (2026-11-30).
echo "==> External Secrets Operator"
"$helm" upgrade --install external-secrets external-secrets/external-secrets \
  --version 2.15.0 --namespace external-secrets --create-namespace \
  -f "$here/addons/external-secrets.yaml" "${eso_identity[@]}" \
  --wait --timeout 10m

# A profile may add to the Traefik values (addons/traefik-<profile>.yaml).
traefik_profile=()
if [ -f "$here/addons/traefik-$profile.yaml" ]; then
  traefik_profile=(-f "$here/addons/traefik-$profile.yaml")
fi

echo "==> Traefik"
"$helm" upgrade --install traefik traefik/traefik \
  --version 43.0.0 --namespace traefik --create-namespace \
  -f "$here/addons/traefik.yaml" "${traefik_profile[@]}" \
  --set "service.spec.loadBalancerIP=$(out -raw lb_ip)" \
  --set-json "ports.websecure.forwardedHeaders.trustedIPs=$(out -json cloudflare_ipv4_cidrs)" \
  --set-json "ports.web.forwardedHeaders.trustedIPs=$(out -json cloudflare_ipv4_cidrs)" \
  --wait --timeout 10m

# Node and pod metrics for SigNoz (dashboard "Tickeasy - K8s"), sent to the OTLP endpoint the
# services use. Monitoring only: a failure here is reported and the application deploy goes on.
echo "==> SigNoz k8s-infra"
otlp="$(grep otlpEndpoint "$work/infra-values.yaml" | grep -o 'https\{0,1\}://[^"]*' || true)"
if [ -z "$otlp" ]; then
  echo "Warning: no otlpEndpoint in the tofu outputs, k8s-infra skipped." >&2
elif ! "$helm" upgrade --install k8s-infra signoz/k8s-infra \
  --version 0.18.0 --namespace signoz-k8s-infra --create-namespace \
  -f "$here/addons/k8s-infra.yaml" --set "otelCollectorEndpoint=$otlp" \
  --wait --timeout 5m; then
  echo "Warning: k8s-infra did not become ready; node and pod metrics may be missing." >&2
fi

# The chart is the source of truth: --force-conflicts takes back any field a manual kubectl
# change took over (kubectl set image, edit, scale). Without it Helm 4's server-side apply stops
# with "conflict with kubectl-set", and the rollback stops on the same conflict. Fields the chart
# leaves out stay with their owner, e.g. replicas under an HPA.
echo "==> Tickeasy ($profile, image $tag)"
"$helm" upgrade --install tickeasy "$here/tickeasy" \
  --namespace tickeasy --create-namespace \
  -f "$here/tickeasy/values-$cloud.yaml" \
  -f "$here/tickeasy/values-$profile.yaml" \
  -f "$work/infra-values.yaml" \
  --set "image.tag=$tag" \
  --server-side=true --force-conflicts \
  --rollback-on-failure --wait --timeout 15m \
  "${@:3}"
