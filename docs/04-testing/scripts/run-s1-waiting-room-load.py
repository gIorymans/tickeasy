"""Steps the waiting room load up to saturation with k6 in Docker and records every step.

Needs the lt-gateway and lt-redis containers on the tickeasy-loadtest network; see
s1-waiting-room-load-case.md. Prints one JSON line per step and appends it to <out>/results.jsonl.
"""
import argparse
import json
import os
import statistics
import subprocess
import threading
import time
import urllib.request
import uuid

GATEWAY_URL = "http://lt-gateway:8080"
LOCAL_URL = "http://localhost:18080"
JWT_SECRET = "aVeryLongSecretKeyForJwtAuthenticationInTickeasyApp"
# Saturated when any of these is broken; p95 is the NFR02 reference for the sprint checklist.
MAX_P95_MS = 500
MAX_ERROR_RATE = 0.01
MIN_ACHIEVED_RATIO = 0.99


def docker(*args, **kwargs):
    env = dict(os.environ, MSYS_NO_PATHCONV="1")
    return subprocess.run(["docker", *args], capture_output=True, text=True, env=env, **kwargs)


def redis(*args):
    return docker("exec", "lt-redis", "redis-cli", *args).stdout.strip()


def redis_memory_bytes():
    for line in redis("INFO", "memory").splitlines():
        if line.startswith("used_memory:"):
            return int(line.split(":")[1])
    return 0


def send_alert(secret, status):
    body = {"status": status, "alerts": [{"status": status, "labels": {"alertname": "LOAD_TEST"}, "fingerprint": "load-test"}]}
    req = urllib.request.Request(
        LOCAL_URL + "/api/v1/internal/waiting-room/trigger",
        data=json.dumps(body).encode(),
        method="POST",
        headers={"Authorization": "Bearer " + secret, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        assert resp.status == 200


class ResourceSampler(threading.Thread):
    def __init__(self):
        super().__init__(daemon=True)
        self.samples = {"lt-gateway": [], "lt-redis": []}
        self.memory = {"lt-gateway": 0.0}
        self.halt = threading.Event()

    def run(self):
        while not self.halt.is_set():
            out = docker("stats", "--no-stream", "--format", "{{.Name}} {{.CPUPerc}} {{.MemUsage}}", "lt-gateway", "lt-redis").stdout
            for line in out.splitlines():
                parts = line.split()
                if len(parts) >= 3 and parts[0] in self.samples:
                    self.samples[parts[0]].append(float(parts[1].rstrip("%")))
                    if parts[0] == "lt-gateway" and parts[2].endswith("MiB"):
                        self.memory["lt-gateway"] = max(self.memory["lt-gateway"], float(parts[2][:-3]))
            self.halt.wait(3)

    def summary(self):
        def stat(values):
            return {"avg": round(statistics.mean(values), 1), "max": round(max(values), 1)} if values else None

        return {
            "gateway_cpu_pct": stat(self.samples["lt-gateway"]),
            "redis_cpu_pct": stat(self.samples["lt-redis"]),
            "gateway_mem_mib_max": round(self.memory["lt-gateway"]),
        }


def run_k6(scripts, out, scenario, rate, seconds, session, label):
    summary = f"{label}.json"
    result = docker(
        "run", "--rm", "--network", "tickeasy-loadtest",
        "-v", f"{scripts}:/scripts:ro", "-v", f"{out}:/out",
        "-e", f"BASE_URL={GATEWAY_URL}", "-e", f"JWT_SECRET={JWT_SECRET}",
        "-e", f"RUN_ID={label}", "-e", f"SESSION_ID={session}", "-e", f"SCENARIO={scenario}",
        "-e", f"RATE={rate}", "-e", f"DURATION_SECONDS={seconds}",
        "grafana/k6:2.3.0", "run", "--quiet", "--no-usage-report",
        f"--summary-export=/out/{summary}", "/scripts/s1-waiting-room-load.js",
    )
    path = os.path.join(out, summary)
    if not os.path.exists(path):
        raise RuntimeError(f"k6 produced no summary: {result.stdout[-800:]} {result.stderr[-800:]}")
    with open(path, encoding="utf-8") as f:
        return json.load(f)["metrics"]


def run_step(args, scenario, rate, attempt):
    session = "load-" + uuid.uuid4().hex[:8]
    redis("FLUSHALL")
    if scenario != "join_admitted":
        send_alert(args.secret, "firing")
    base_memory = redis_memory_bytes()
    sampler = ResourceSampler()
    sampler.start()
    label = f"{scenario}-{rate}-{attempt}"
    metrics = run_k6(args.scripts, args.out, scenario, rate, args.seconds, session, label)
    sampler.halt.set()
    sampler.join()

    duration = metrics["http_req_duration"]
    requests = metrics["http_reqs"]["count"]
    valid = metrics["valid_responses"]
    dropped = metrics.get("dropped_iterations", {}).get("count", 0)
    invalid = valid.get("fails", 0) if "fails" in valid else None
    error_rate = 1 - valid["value"]
    achieved = requests / args.seconds
    used = redis_memory_bytes() - base_memory
    row = {
        "scenario": scenario, "target_rps": rate, "attempt": attempt, "seconds": args.seconds,
        "requests": requests, "achieved_rps": round(achieved, 1), "dropped": dropped,
        "p50_ms": round(duration["med"], 1), "p95_ms": round(duration["p(95)"], 1),
        "p99_ms": round(duration["p(99)"], 1), "max_ms": round(duration["max"], 1),
        "error_rate": round(error_rate, 5), "invalid": invalid,
        "redis_mem_mib": round(used / 1048576, 1),
        "bytes_per_entry": round(used / requests) if scenario != "gate_rejected" and requests else None,
        **sampler.summary(),
    }
    row["passed"] = (
        row["p95_ms"] < MAX_P95_MS and error_rate <= MAX_ERROR_RATE and achieved >= rate * MIN_ACHIEVED_RATIO
    )
    with open(os.path.join(args.out, "results.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps(row) + "\n")
    print(json.dumps(row), flush=True)
    return row


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--scripts", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--secret", required=True)
    parser.add_argument("--scenarios", default="join_queued,join_admitted,gate_rejected")
    parser.add_argument("--rates", default="100,250,500,1000,1500,2000,3000,4000")
    parser.add_argument("--seconds", type=int, default=60)
    parser.add_argument("--warmup-seconds", type=int, default=30)
    parser.add_argument("--repeats", type=int, default=2)
    args = parser.parse_args()

    for scenario in args.scenarios.split(","):
        # Warm-up results are discarded: a cold JVM would make the first step look worse than it is.
        if scenario != "join_admitted":
            send_alert(args.secret, "firing")
        else:
            redis("FLUSHALL")
        run_k6(args.scripts, args.out, scenario, 200, args.warmup_seconds, "warm-" + uuid.uuid4().hex[:8], f"warmup-{scenario}")
        print(json.dumps({"scenario": scenario, "warmup": "done"}), flush=True)
        last_passed = None
        for rate in (int(r) for r in args.rates.split(",")):
            row = run_step(args, scenario, rate, 1)
            if not row["passed"]:
                break
            last_passed = rate
        # Repeats check that the highest passing step was not a lucky run.
        if last_passed:
            for attempt in range(2, 2 + args.repeats):
                run_step(args, scenario, last_passed, attempt)


main()
