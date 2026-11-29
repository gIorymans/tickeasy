import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  isItemStillProcessing,
  retryPendingAfter,
  toRefundBatchView,
} from "../src/lib/admin/refund-batches-map.ts";

function load(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

test("only an action-required item can be retried", () => {
  const view = toRefundBatchView(load("refund-batch"));
  assert.deepEqual(
    view.items.map((item) => [item.status, item.retryable]),
    [
      ["SUCCEEDED", false],
      ["ACTION_REQUIRED", true],
    ],
  );
  assert.equal(view.finishedItems, 1);
});

test("pending statuses keep the retry poll running", () => {
  for (const status of [
    "PENDING",
    "WAITING_EXISTING_REFUND",
    "PROCESSING",
    "WAITING_PROVIDER_CONFIRMATION",
    "RETRY_SCHEDULED",
  ]) {
    assert.equal(isItemStillProcessing(status), true, status);
  }
  assert.equal(isItemStillProcessing("SUCCEEDED"), false);
  assert.equal(isItemStillProcessing("ACTION_REQUIRED"), false);
});

test("the poll stops once the retried item reached a terminal status", () => {
  const view = toRefundBatchView(load("refund-batch"));
  assert.equal(retryPendingAfter(view, "29607172-3d4e-4a3b-4c5d-6e7f80910a13"), false);
  assert.equal(retryPendingAfter(view, "missing-item"), true);
});
