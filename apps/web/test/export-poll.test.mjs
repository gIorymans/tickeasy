import assert from "node:assert/strict";
import test from "node:test";
import { pollExport } from "../src/lib/organization/export-poll.ts";

function clock(start = 0) {
  let now = start;
  return {
    now: () => now,
    sleep: async (ms) => {
      now += ms;
    },
    slept: () => now - start,
  };
}

test("polling stops as soon as the job completes", async () => {
  const jobs = [
    { status: "PENDING" },
    { status: "PROCESSING" },
    { status: "COMPLETED", downloadUrl: "http://minio/file.csv" },
  ];
  let index = 0;
  const time = clock();
  const result = await pollExport({
    read: async () => jobs[index++],
    statusOf: (job) => job.status,
    now: time.now,
    sleep: time.sleep,
    intervalMs: 1500,
    timeoutMs: 60000,
  });
  assert.equal(result.outcome, "COMPLETED");
  assert.equal(result.job.downloadUrl, "http://minio/file.csv");
  assert.equal(index, 3);
  assert.equal(time.slept(), 3000);
});

test("a failed job stops the poll and keeps its message", async () => {
  const time = clock();
  let index = 0;
  const result = await pollExport({
    read: async () => ({ status: index++ === 0 ? "PROCESSING" : "FAILED", errorMessage: "storage down" }),
    statusOf: (job) => job.status,
    now: time.now,
    sleep: time.sleep,
    intervalMs: 1500,
    timeoutMs: 60000,
  });
  assert.equal(result.outcome, "FAILED");
  assert.equal(result.job.errorMessage, "storage down");
});

test("a job that never finishes times out", async () => {
  const time = clock();
  const result = await pollExport({
    read: async () => ({ status: "PENDING" }),
    statusOf: (job) => job.status,
    now: time.now,
    sleep: time.sleep,
    intervalMs: 1500,
    timeoutMs: 6000,
  });
  assert.equal(result.outcome, "TIMEOUT");
  assert.ok(time.slept() >= 6000);
});
