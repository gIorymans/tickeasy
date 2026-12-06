import assert from "node:assert/strict";
import test from "node:test";
import { formatDisplayCode, isUuid } from "../src/lib/format/display-code.ts";

const SAMPLE_UUID = "550e8400-e29b-41d4-a716-446655440000";

test("isUuid recognizes standard 36-char UUIDs case-insensitively", () => {
  assert.equal(isUuid(SAMPLE_UUID), true);
  assert.equal(isUuid(`  ${SAMPLE_UUID.toUpperCase()}  `), true);
  assert.equal(isUuid("ORD-1234ABCD"), false);
  assert.equal(isUuid("STL-202612-0001"), false);
  assert.equal(isUuid(""), false);
});

test("formatDisplayCode produces deterministic prefixed codes for UUIDs", () => {
  const expectedPrefixes = [
    ["order", "ORD"],
    ["ticket", "TK"],
    ["refund", "RF"],
    ["cancellation", "CN"],
    ["refundBatch", "RB"],
    ["transaction", "TX"],
    ["changeRequest", "CR"],
    ["debt", "DB"],
    ["settlement", "STL"],
    ["event", "EV"],
    ["session", "SS"],
    ["account", "USR"],
    ["organization", "ORG"],
    ["entry", "WR"],
  ];

  for (const [kind, prefix] of expectedPrefixes) {
    const first = formatDisplayCode(kind, SAMPLE_UUID);
    const second = formatDisplayCode(kind, `  ${SAMPLE_UUID.toUpperCase()}  `);
    assert.equal(first, second);
    assert.match(first, new RegExp(`^${prefix}-[0-9A-F]{8}$`));
  }
});

test("formatDisplayCode distinguishes UUIDs that share a UUIDv7 timestamp prefix", () => {
  const a = "0193a1b2-c3d4-7000-8000-000000000001";
  const b = "0193a1b2-c3d4-7000-8000-000000000002";
  assert.notEqual(
    formatDisplayCode("ticket", a),
    formatDisplayCode("ticket", b),
  );
});

test("formatDisplayCode prefers backend business code when provided", () => {
  assert.equal(
    formatDisplayCode("settlement", SAMPLE_UUID, "  STL-202612-0042  "),
    "STL-202612-0042",
  );
  assert.match(
    formatDisplayCode("settlement", SAMPLE_UUID, "   "),
    /^STL-[0-9A-F]{8}$/,
  );
});

test("formatDisplayCode passes through non-UUID codes and handles empty inputs", () => {
  assert.equal(formatDisplayCode("order", "ORD-20261206-0001"), "ORD-20261206-0001");
  assert.equal(formatDisplayCode("transaction", "ZP_261206_998877"), "ZP_261206_998877");
  assert.equal(formatDisplayCode("order", null), "");
  assert.equal(formatDisplayCode("order", undefined), "");
  assert.equal(formatDisplayCode("order", "   "), "");
});
