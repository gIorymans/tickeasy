import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ATTENDEE_PAGE_SIZE,
  fallbackAttendeeFileName,
  toAttendeeQuery,
  toAttendeesData,
  toExportBody,
  toPaginationMeta,
} from "../src/lib/organization/attendees-map.ts";
import { attendeePageApiSchema } from "../src/types/org-attendees-api.ts";

function load(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

test("the backend page becomes a 1-based page for the UI", () => {
  const page = load("attendee-page");
  assert.equal(ATTENDEE_PAGE_SIZE, 50);
  assert.deepEqual(toPaginationMeta(page), {
    total: page.totalElements,
    page: page.page + 1,
    page_size: page.size,
    has_next: page.page + 1 < page.totalPages,
  });
});

test("rows stay masked, localized and free of invented zones", () => {
  const page = load("attendee-page");
  const data = toAttendeesData(page);
  assert.equal(data.tickets.length, page.content.length);
  assert.deepEqual(
    data.ticket_classes.map((ticketClass) => ticketClass.id),
    page.ticketClasses,
  );
  page.content.forEach((row, index) => {
    const ticket = data.tickets[index];
    assert.equal(ticket.id, row.id);
    assert.equal(ticket.order_id, row.orderId);
    assert.equal(ticket.zone_name, null);
    assert.equal(ticket.seat_label, row.seatLabel);
    assert.equal(ticket.status, row.status);
    assert.equal(ticket.checked_in_at, row.checkedInAt);
    assert.equal(ticket.customer_email_masked, row.customerEmailMasked);
    assert.equal(
      ticket.ticket_class_name === null ? null : ticket.ticket_class_name.vi,
      row.ticketClassName,
    );
    assert.ok(
      row.customerPhoneMasked === null ||
        row.customerPhoneMasked === "" ||
        ticket.customer_phone_masked.includes("*"),
      "a masked phone always keeps a mask",
    );
    assert.ok(ticket.customer_phone_masked !== null, "the phone field is never null in the UI");
  });
});

test("filters become the backend query with a zero-based page", () => {
  const params = new URLSearchParams(
    toAttendeeQuery(
      { sessionId: "s1", ticketClassId: "VIP", status: "CHECKED_IN", orderCode: "  DH-01 " },
      2,
    ),
  );
  assert.equal(params.get("page"), "1");
  assert.equal(params.get("size"), "50");
  assert.equal(params.get("sessionId"), "s1");
  assert.equal(params.get("ticketClass"), "VIP");
  assert.equal(params.get("status"), "CHECKED_IN");
  assert.equal(params.get("q"), "DH-01");
});

test("empty filters are not sent", () => {
  const params = new URLSearchParams(
    toAttendeeQuery({ sessionId: "s1", ticketClassId: "", status: "", orderCode: "   " }, 1),
  );
  assert.deepEqual([...params.keys()], ["page", "size", "sessionId"]);
});

test("the export body carries the same filters", () => {
  const body = JSON.parse(
    toExportBody({ sessionId: "s1", ticketClassId: "VIP", status: "VALID", orderCode: "DH-02" }),
  );
  assert.deepEqual(body, { sessionId: "s1", ticketClass: "VIP", status: "VALID", q: "DH-02" });
  assert.deepEqual(
    JSON.parse(toExportBody({ sessionId: "s1", ticketClassId: "", status: "", orderCode: "" })),
    { sessionId: "s1" },
  );
  assert.equal(fallbackAttendeeFileName("evt", { sessionId: "s1" }), "nguoi-tham-du-evt-s1.csv");
});

test("the attendee contract rejects an unknown ticket status", () => {
  const page = load("attendee-page");
  const broken = {
    ...page,
    content: [{ ...page.content[0], status: "REFUNDED" }],
  };
  assert.equal(attendeePageApiSchema.safeParse(broken).success, false);
});
