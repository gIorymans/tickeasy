"""Summarize measured k6 runs and sampled resources without averaging percentiles."""

import argparse
import csv
import gzip
import json
from collections import defaultdict
from datetime import datetime
from pathlib import Path


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def records(path):
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8-sig").splitlines() if line.strip()]


def instant(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def maximum(values):
    values = list(values)
    return max(values) if values else None


def percentile(values, quantile):
    values = sorted(values)
    position = (len(values) - 1) * quantile
    index = int(position)
    return values[index] + (values[min(index + 1, len(values) - 1)] - values[index]) * (position - index)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runs", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    measurements, resources, failures, windows = [], [], [], []
    for directory in sorted(args.runs.iterdir()):
        if not directory.is_dir() or not (directory / "environment.json").exists():
            continue
        environment = read_json(directory / "environment.json")
        for failure in directory.glob("*/failure.json"):
            value = {"runId": directory.name, "targetRps": environment["rate"],
                     "warmupSeconds": environment["warmupSeconds"], **read_json(failure)}
            warmup_path = failure.parent / "warmup" / "summary.json"
            if warmup_path.exists():
                warmup = read_json(warmup_path)["metrics"]
                value["warmup"] = {"requestStarts": warmup["request_starts"]["count"],
                                   "droppedIterations": warmup["dropped_iterations"]["count"],
                                   "httpFailureRate": warmup["http_req_failed"]["value"],
                                   "p95Ms": warmup["http_req_duration"]["p(95)"]}
            failures.append(value)
        if not (directory / "results.json").exists():
            continue
        decoded = read_json(directory / "results.json")
        for result in decoded if isinstance(decoded, list) else [decoded]:
            endpoint = result["endpoint"]
            endpoint_dir = directory / endpoint
            summary = read_json(endpoint_dir / "measurement" / "summary.json")
            result = {"runId": directory.name, **result,
                      "maxMs": summary["metrics"]["http_req_duration"]["max"],
                      "distribution": environment["distribution"],
                      "warmupSeconds": environment["warmupSeconds"],
                      "preAllocatedVUs": environment["preAllocatedVUs"],
                      "maxVUs": environment["maxVUs"]}
            measurements.append(result)
            start, end = instant(result["startedUtc"]), instant(result["endedUtc"])
            raw_path = endpoint_dir / "measurement" / "metrics.json.gz"
            if raw_path.exists():
                buckets = defaultdict(list)
                errors = defaultdict(int)
                with gzip.open(raw_path, "rt", encoding="utf-8") as raw:
                    for line in raw:
                        point = json.loads(line)
                        if point.get("type") != "Point" or point["metric"] not in ("http_req_duration", "http_req_failed"):
                            continue
                        timestamp = instant(point["data"]["time"])
                        if not start <= timestamp <= end:
                            continue
                        bucket = int((timestamp - start).total_seconds() // 30)
                        if point["metric"] == "http_req_duration":
                            buckets[bucket].append(point["data"]["value"])
                        else:
                            errors[bucket] += int(point["data"]["value"])
                for bucket, latencies in sorted(buckets.items()):
                    windows.append({"runId": directory.name, "endpoint": endpoint,
                                    "responseEndWindowStartSeconds": bucket * 30,
                                    "responseEndWindowEndSeconds": min((bucket + 1) * 30, (end - start).total_seconds()),
                                    "requests": len(latencies), "httpFailures": errors[bucket],
                                    "p50Ms": percentile(latencies, 0.5),
                                    "p95Ms": percentile(latencies, 0.95),
                                    "p99Ms": percentile(latencies, 0.99)})
            monitor = endpoint_dir / "monitor"

            def window(path):
                return [r for r in records(monitor / path) if start <= instant(r["utc"]) <= end]

            app = window("application-metrics.ndjson")
            local = window("local-host.ndjson")
            process_samples = window("local-processes.ndjson")
            sampled = {"runId": directory.name, "endpoint": endpoint,
                       "localSamples": len(local), "applicationSamples": len({r["utc"] for r in app}),
                       "hostAvailableMinMiB": min((r["availablePhysicalBytes"] / 2**20 for r in local), default=None),
                       "monitorErrors": len(records(monitor / "monitor-errors.ndjson"))}
            cpu = []
            for first, last in zip(local, local[1:]):
                total = last["kernel100ns"] + last["user100ns"] - first["kernel100ns"] - first["user100ns"]
                if total > 0:
                    cpu.append(100 * (1 - (last["idle100ns"] - first["idle100ns"]) / total))
            sampled["hostCpuMaxPercent"] = maximum(cpu)
            k6 = defaultdict(list)
            for sample in process_samples:
                for process in sample["processes"]:
                    if process["name"] == "k6":
                        k6[process["pid"]].append((instant(sample["utc"]), process["cpuSeconds"], sample["logicalProcessors"]))
            k6_cpu = []
            for samples in k6.values():
                for first, last in zip(samples, samples[1:]):
                    elapsed = (last[0] - first[0]).total_seconds()
                    if elapsed > 0 and first[1] is not None and last[1] is not None:
                        k6_cpu.append(100 * (last[1] - first[1]) / elapsed / last[2])
            sampled["generatorCpuMaxPercentOfHost"] = maximum(k6_cpu)
            for service in ("api-gateway", "catalog-service"):
                service_app = [r for r in app if r["service"] == service]
                sampled[service + ".cpuMaxPercent"] = maximum(
                    r["value"] * 100 for r in service_app if r["metric"] == "process_cpu_usage")
                heap = defaultdict(float)
                counter = defaultdict(list)
                for row in service_app:
                    if row["metric"] == "jvm_memory_used_bytes" and 'area="heap"' in row["labels"]:
                        heap[row["utc"]] += row["value"]
                    if row["metric"] in ("catalog_read_cache_total", "jvm_gc_pause_seconds_sum", "jvm_gc_pause_seconds_count"):
                        counter[(row["metric"], row["labels"])].append(row["value"])
                sampled[service + ".heapMaxMiB"] = maximum(v / 2**20 for v in heap.values())
                deltas = {metric + "{" + labels + "}": values[-1] - values[0]
                          for (metric, labels), values in counter.items() if len(values) >= 2}
                sampled[service + ".sampledCounterDeltas"] = deltas
            remote = defaultdict(list)
            for sample in window("ec2-samples.ndjson"):
                for line in sample["lines"]:
                    if not line.startswith("{"):
                        continue
                    value = json.loads(line)
                    remote[value["Name"]].append(float(value["CPUPerc"].rstrip("%")))
            sampled["dockerCpuMaxPercent"] = {name: max(values) for name, values in remote.items()}
            resources.append(sampled)
    for name, value in (("measurements", measurements), ("resources", resources), ("failures", failures)):
        (args.output / (name + ".json")).write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
    if measurements:
        with (args.output / "measurements.csv").open("w", newline="", encoding="utf-8-sig") as output:
            writer = csv.DictWriter(output, fieldnames=list(measurements[0]))
            writer.writeheader()
            writer.writerows(measurements)
    if resources:
        flattened = [{key: value for key, value in row.items() if not isinstance(value, dict)}
                     for row in resources]
        with (args.output / "resources.csv").open("w", newline="", encoding="utf-8-sig") as output:
            writer = csv.DictWriter(output, fieldnames=list(flattened[0]))
            writer.writeheader()
            writer.writerows(flattened)
    if windows:
        with (args.output / "windows-30s.csv").open("w", newline="", encoding="utf-8-sig") as output:
            writer = csv.DictWriter(output, fieldnames=list(windows[0]))
            writer.writeheader()
            writer.writerows(windows)
    print(json.dumps({"measurements": len(measurements), "resourceSummaries": len(resources), "failures": len(failures)}))


if __name__ == "__main__":
    main()
