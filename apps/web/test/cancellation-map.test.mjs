import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  toCancellationQuoteDtoFromApi,
  toOrderCancellationDtoFromApi,
} from "../src/lib/tickets/cancellation-map.ts";
import { cancellationQuoteApiSchema } from "../src/types/cancellation-api.ts";

function load(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

test("quote maps the backend amounts and tickets", () => {
  const api = load("cancellation-quote");
  const dto = toCancellationQuoteDtoFromApi(api);
  assert.equal(dto.order_id, api.orderId);
  assert.equal(dto.is_cancellable, api.isCancellable);
  assert.equal(dto.refund_base_amount, api.refundBaseAmount);
  assert.equal(dto.refund_rate_bp, api.refundRateBp);
  assert.equal(dto.refund_amount, api.refundAmount);
  assert.equal(dto.retained_amount, api.retainedAmount);
  assert.equal(dto.applied_min_hours_before_session, api.appliedMinHoursBeforeSession);
  assert.deepEqual(dto.next_tier, {
    starts_at: api.nextTier.startsAt,
    refund_rate_bp: api.nextTier.refundRateBp,
  });
  assert.equal(dto.voucher?.code, api.voucher.code);
  assert.equal(dto.tickets.length, api.tickets.length);
  api.tickets.forEach((ticket, index) => {
    const mapped = dto.tickets[index];
    assert.equal(mapped.id, ticket.ticketId ?? ticket.orderItemId);
    assert.equal(mapped.seat_number, ticket.seatLabel);
    assert.equal(mapped.seat_row, null);
    assert.equal(mapped.zone_name, null);
    assert.equal(mapped.paid_price, ticket.paidPrice);
    assert.deepEqual(mapped.ticket_class_name, {
      vi: ticket.ticketClassName ?? "",
      en: ticket.ticketClassName ?? "",
    });
  });
});

test("a backend blocked reason the UI does not know becomes unknown", () => {
  const dto = toCancellationQuoteDtoFromApi({
    ...load("cancellation-quote"),
    isCancellable: false,
    blockedReason: "REFUND_LIMIT_EXCEEDED",
  });
  assert.equal(dto.is_cancellable, false);
  assert.equal(dto.blocked_reason, null);
});

test("known blocked reasons are kept", () => {
  const dto = toCancellationQuoteDtoFromApi({
    ...load("cancellation-quote"),
    isCancellable: false,
    blockedReason: "TICKET_CHECKED_IN",
  });
  assert.equal(dto.blocked_reason, "TICKET_CHECKED_IN");
});

test("cancellation maps both state axes", () => {
  const api = load("order-cancellation");
  const dto = toOrderCancellationDtoFromApi(api);
  assert.equal(dto.id, api.id);
  assert.equal(dto.status, api.status);
  assert.equal(dto.order_status, api.orderStatus);
  assert.equal(dto.refund_status, api.refundStatus);
  assert.equal(dto.refund_amount, api.refundAmount);
  assert.equal(dto.failure_code, api.failureCode);
  assert.equal(dto.completed_at, api.completedAt);
  assert.equal(dto.updated_at, api.updatedAt);
});

test("the quote contract rejects a payload without an amount", () => {
  const broken = { ...load("cancellation-quote") };
  delete broken.refundAmount;
  assert.equal(cancellationQuoteApiSchema.safeParse(broken).success, false);
});
