#!/usr/bin/env bash
# Records what every HPA sees while a measurement runs (README.md, step 3). In the phase 7 load
# test (2026-11-30) Booking ran at 85-160% of its CPU request for 17 minutes and its HPA never
# scaled; GKE keeps no log of HPA decisions, so the cause could not be found afterwards.
#
#   docs/04-testing/scripts/p7-load/hpa-watch.sh [seconds]     default 15; stop with Ctrl+C
#
# Every period, appended to .tools/p7-load/hpa-watch.txt with a UTC timestamp:
#   - each HPA: current/target CPU, current/desired replicas, and its conditions;
#   - the pod CPU the metrics API reports (what the HPA reads), against each pod's request.
set -uo pipefail
# No -e: one failed kubectl (an API timeout, metrics not ready) must not end the watch. On
# 2026-12-02 it stopped that way mid-run; errors now go into the file and the loop goes on.

ns=tickeasy
period="${1:-15}"
out="$(git rev-parse --show-toplevel)/.tools/p7-load/hpa-watch.txt"
mkdir -p "$(dirname "$out")"

echo "Writing to $out every ${period}s (Ctrl+C to stop)"
while true; do
  {
    echo "=== $(date -u +%Y-%m-%dT%H:%M:%SZ)"
    kubectl -n "$ns" get hpa -o custom-columns='HPA:.metadata.name,CPU:.status.currentMetrics[0].resource.current.averageUtilization,TARGET:.spec.metrics[0].resource.target.averageUtilization,CURRENT:.status.currentReplicas,DESIRED:.status.desiredReplicas,MIN:.spec.minReplicas,MAX:.spec.maxReplicas' 2>&1
    kubectl -n "$ns" get hpa -o jsonpath='{range .items[*]}{.metadata.name}{": "}{range .status.conditions[*]}{.type}={.status}({.reason}) {end}{"\n"}{end}' 2>&1
    kubectl -n "$ns" top pod --no-headers 2>&1 | sort
  } >> "$out"
  sleep "$period"
done
