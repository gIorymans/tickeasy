#!/usr/bin/env bash
# Drives the k6 VM of profile peak from an operator machine (README.md). SSH goes through IAP.
#
#   k6vm.sh push                         scripts + manifest to the VM (/opt/tickeasy/work)
#   k6vm.sh login                        log every seeded account in -> /work/tokens.json
#   k6vm.sh run <label> <script> [-e K=V ...]   one k6 run, results in /work/results/<run-id>/
#   k6vm.sh pull [--light]               every result folder to .tools/p7-load/results/
#                                        (--light leaves metrics.json.gz, ~500 MB, on the VM)
#
# Each run writes summary.json (numbers for the report), report.html (charts) and
# metrics.json.gz (every request, for charts across runs). tt03 and tt05 runs get OFFSET
# automatically: no two purchases reuse an (account, event) pair, and scans go on through the
# tickets instead of starting over.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
out="${OUT:-.tools/p7-load}"
vm=tickeasy-k6
zone=asia-southeast1-a
container=tickeasy-k6-1

ssh_vm() { gcloud compute ssh "$vm" --zone "$zone" --tunnel-through-iap --quiet --command "$1" </dev/null; }

# For short commands that always exit 0 on the VM: a failure is the IAP tunnel dropping, so try
# again. On 2026-12-02 two runs were lost when the tunnel dropped before k6 started.
ssh_retry() {
  local attempt
  for attempt in 1 2 3 4 5 6; do
    if ssh_vm "$1"; then return 0; fi
    echo "ssh to $vm failed (attempt $attempt); retrying in 10 s" >&2
    sleep 10
  done
  return 1
}

# Runs k6 in the container. Values come in through `docker exec -e` from this machine.
k6_exec() {
  local args="$1"; shift
  local env_flags=""
  for kv in "$@"; do env_flags="$env_flags -e $(printf '%q' "$kv")"; done
  ssh_vm "sudo docker exec $env_flags $container sh -c $(printf '%q' "cd /work/scripts && $args")"
}

case "${1:-}" in
  push)
    test -f "$out/manifest.json" || { echo "No $out/manifest.json: run seed-job.sh seed first" >&2; exit 1; }
    stage="$(mktemp -d)"
    cp "$here"/*.js "$stage/"
    cp "$out/manifest.json" "$stage/manifest.json"
    tar -C "$stage" -czf "$stage.tgz" .
    gcloud compute scp "$stage.tgz" "$vm:/tmp/p7-scripts.tgz" --zone "$zone" --tunnel-through-iap --quiet
    ssh_vm "sudo mkdir -p /opt/tickeasy/work/scripts /opt/tickeasy/work/results /opt/tickeasy/work/state \
      && sudo tar -xzf /tmp/p7-scripts.tgz -C /opt/tickeasy/work/scripts \
      && sudo mv /opt/tickeasy/work/scripts/manifest.json /opt/tickeasy/work/manifest.json && echo pushed"
    rm -rf "$stage" "$stage.tgz"
    ;;
  login)
    password="$(kubectl -n tickeasy get secret loadtest-accounts -o jsonpath='{.data.PASSWORD}' | base64 -d)"
    k6_exec "k6 run --quiet login.js" "PASSWORD=$password"
    ;;
  run)
    label="${2:?label, e.g. tt01-list-1000-r1}"; script="${3:?script, e.g. tt01-read.js}"; shift 3
    run_id="$label-$(date -u +%Y%m%dT%H%M%SZ)"
    extra=(); env_pairs=("RUN_ID=$run_id")
    while [ $# -gt 0 ]; do
      case "$1" in -e) env_pairs+=("$2"); shift 2 ;; *) extra+=("$1"); shift ;; esac
    done
    # tt03 and tt05 continue where the previous run of the same script stopped.
    state=""
    case "$script" in tt03-checkout.js|tt05-checkin.js) state="/opt/tickeasy/work/state/${script%%-*}-offset" ;; esac
    if [ -n "$state" ]; then
      offset="$(ssh_retry "cat $state 2>/dev/null || echo 0" | tr -d '\r')"
      env_pairs+=("OFFSET=$offset")
    fi
    if [ "$script" = tt02-waiting-room.js ]; then
      env_pairs+=("WEBHOOK_SECRET=$(gcloud secrets versions access latest --secret=waiting-room-webhook-secret)")
      env_pairs+=("JWT_SECRET=$(gcloud secrets versions access latest --secret=jwt-secret)")
    fi
    dir="/work/results/$run_id"
    host_dir="/opt/tickeasy/work/results/$run_id"
    echo "==> $run_id"
    # k6 runs detached in the container, so a dropped tunnel no longer kills the run. The start is
    # guarded by the result folder: sent again after a drop, it does not start a second k6.
    env_flags=""
    for kv in "${env_pairs[@]}"; do env_flags="$env_flags -e $(printf '%q' "$kv")"; done
    k6_cmd="cd /work/scripts && K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_PORT=-1 K6_WEB_DASHBOARD_PERIOD=5s \
      K6_WEB_DASHBOARD_EXPORT=$dir/report.html k6 run --summary-export=$dir/summary.json \
      --out json=$dir/metrics.json.gz ${extra[*]:-} $script > $dir/k6.log 2>&1; echo \$? > $dir/exit-code"
    names="$(printf '%s ' "${env_pairs[@]%%=*}")"
    ssh_retry "sudo test -e $host_dir || { sudo mkdir -p $host_dir \
      && echo $names | tr ' ' '\n' | sudo tee $host_dir/env-names.txt >/dev/null \
      && sudo docker exec -d $env_flags $container sh -c $(printf '%q' "$k6_cmd"); }; true"
    # Short polls until k6 writes its exit code.
    while :; do
      sleep 15
      done_code="$(ssh_retry "sudo cat $host_dir/exit-code 2>/dev/null || echo running" | tr -d '\r')"
      [ "$done_code" != running ] && break
    done
    ssh_retry "sudo cat $host_dir/k6.log"
    status="$done_code"
    if [ -n "$state" ]; then
      ssh_retry "python3 -c \"import json;s=json.load(open('$host_dir/summary.json'));\
print($offset+int(s['metrics']['iterations']['count']))\" | sudo tee $state"
    fi
    exit "${status:-0}"
    ;;
  pull)
    mkdir -p "$out/results"
    exclude=""
    [ "${2:-}" = --light ] && exclude="--exclude=metrics.json.gz"
    ssh_vm "sudo tar -C /opt/tickeasy/work $exclude -czf /tmp/p7-results.tgz results state && sudo chmod 644 /tmp/p7-results.tgz"
    gcloud compute scp "$vm:/tmp/p7-results.tgz" "$out/results.tgz" --zone "$zone" --tunnel-through-iap --quiet
    tar -xzf "$out/results.tgz" -C "$out" && rm "$out/results.tgz"
    ls "$out/results"
    ;;
  *)
    sed -n 2,11p "$0"; exit 1 ;;
esac
