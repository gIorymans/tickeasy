import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  activeHoldId,
  toHoldBody,
  toNoteBody,
  toPayoutFormData,
  toSettlementDetail,
  toSettlementExportBody,
  toSettlementListData,
  toSettlementQuery,
} from "../src/lib/admin/settlements-map.ts";

const QUERY = {
  status: "CALCULATED",
  keyword: "",
  organizer: null,
  event: null,
  dMilestone: null,
  nearPayoutDue: false,
  sort: "payoutDueAt",
  direction: "asc",
  page: 2,
  pageSize: 25,
};

function load(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

test("a settlement page becomes the UI page with one-based paging", () => {
  const page = load("settlement-page");
  const data = toSettlementListData(page, QUERY);
  assert.equal(data.items.length, page.content.length);
  assert.equal(data.meta.total, page.totalElements);
  assert.equal(data.meta.counts_by_status.CALCULATED, page.totalElements);
  assert.equal(data.items[0].event_name, page.content[0].eventId);
  assert.equal(data.items[0].net_revenue, page.content[0].orgNetAmount);
  assert.equal(data.items[0].paid_amount, page.content[0].paidAmount);
  assert.equal(data.items[0].payout_amount, page.content[0].remainingPayoutAmount);
  assert.equal(data.items[0].last_session_ends_at, "2026-11-08T14:30:00Z");
  assert.equal(data.items[1].last_session_ends_at, null);
});

test("snapshot names and settlementNumber replace raw ids when backend supplies them", () => {
  const page = load("settlement-page");
  const named = {
    ...page,
    content: [
      {
        ...page.content[0],
        settlementNumber: "STL-202611-0001",
        eventNameVi: "Đêm Nhạc Mùa Thu",
        eventNameEn: "Autumn Concert",
        organizerName: "Công ty Âm Nhạc Việt",
      },
    ],
  };
  const data = toSettlementListData(named, QUERY);
  assert.equal(data.items[0].settlement_number, "STL-202611-0001");
  assert.equal(data.items[0].event_name, "Đêm Nhạc Mùa Thu");
  assert.equal(data.items[0].organizer_name, "Công ty Âm Nhạc Việt");

  const detail = toSettlementDetail({
    ...load("settlement-detail"),
    settlementNumber: "STL-202611-0001",
    eventNameVi: null,
    eventNameEn: "Autumn Concert",
    organizerName: "Công ty Âm Nhạc Việt",
  });
  assert.equal(detail.settlement_number, "STL-202611-0001");
  assert.equal(detail.event_name, "Autumn Concert");
  assert.equal(detail.organizer_name, "Công ty Âm Nhạc Việt");
});

test("the list query translates paging, sorting and filters", () => {
  const params = new URLSearchParams(toSettlementQuery(QUERY));
  assert.equal(params.get("page"), "1");
  assert.equal(params.get("size"), "25");
  assert.equal(params.get("status"), "CALCULATED");
  assert.equal(params.get("sortBy"), "payoutDueAt");
  assert.equal(params.get("sortDirection"), "ASC");
  const byD = new URLSearchParams(toSettlementQuery({ ...QUERY, sort: "dMilestone" }));
  assert.equal(byD.get("sortBy"), "lastSessionEndsAt");

  const uuids = new URLSearchParams(
    toSettlementQuery({
      ...QUERY,
      keyword: " STL ",
      organizer: "2f7c9a10-6d3b-4c8e-8f21-9b6d0e4a3c55",
      event: "8d1f4b62-7c2a-4a09-9a63-0f4a1d5e7b11",
    }),
  );
  assert.equal(uuids.get("keyword"), "STL");
  assert.equal(uuids.get("orgId"), "2f7c9a10-6d3b-4c8e-8f21-9b6d0e4a3c55");
  assert.equal(uuids.get("eventId"), "8d1f4b62-7c2a-4a09-9a63-0f4a1d5e7b11");

  const mockIds = new URLSearchParams(toSettlementQuery({ ...QUERY, organizer: "org-001", event: "evt-001" }));
  assert.equal(mockIds.get("orgId"), null);
  assert.equal(mockIds.get("eventId"), null);
});

test("the ledger identity holds and the latest note wins", () => {
  const detail = load("settlement-detail");
  const view = toSettlementDetail(detail);
  const ledger = view.ledger;
  const sum =
    ledger.gross_revenue -
    ledger.organizer_discount +
    ledger.platform_discount_subsidy -
    ledger.platform_fee -
    ledger.payment_gateway_fee -
    ledger.refund_amount_to_buyers -
    ledger.event_cancellation_debt +
    ledger.adjustments;
  assert.equal(sum, view.net_revenue);
  assert.equal(view.accountant_notes, "Approved for payout.");
  assert.equal(view.accountant_notes_updated_at, "2026-11-28T06:10:00Z");
  assert.equal(view.event_name, detail.eventId);
  assert.equal(activeHoldId(detail), null);
});

test("ticket sale lines become the ticket class breakdown", () => {
  const view = toSettlementDetail(load("settlement-detail"));
  assert.equal(view.ticket_classes.length, 1);
  assert.deepEqual(view.ticket_classes[0], {
    id: "2b1c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c01",
    name: "VIP",
    session_name: "Đêm 1",
    quantity_sold: 1200,
    unit_price: 3500000,
    total_amount: 4200000000,
  });
});

test("a sales line not split by ticket class keeps quantity and unit price empty, not zero", () => {
  const detail = load("settlement-detail");
  const sale = detail.lines.find((line) => line.itemType === "TICKET_SALE");
  const view = toSettlementDetail({
    ...detail,
    lines: [{ ...sale, ticketClassId: null, ticketClassName: null, quantity: null, unitPrice: null }],
  });
  assert.deepEqual(view.ticket_classes[0], {
    id: sale.id,
    name: null,
    session_name: "Đêm 1",
    quantity_sold: null,
    unit_price: null,
    total_amount: sale.amount,
  });
});

test("payouts map to the record table without inventing a bank number", () => {
  const view = toSettlementDetail(load("settlement-detail"));
  assert.equal(view.payouts.length, 1);
  assert.equal(view.payouts[0].amount, 3000000000);
  assert.equal(view.payouts[0].reference_code, "FT261027883391");
  assert.equal(view.payouts[0].recipient_account.bank_name, "VCB");
  assert.equal(view.payouts[0].recipient_account.account_number, "");
  assert.equal(
    view.payouts[0].document_url,
    "https://minio.local/settlements/proof-01.pdf?X-Amz-Signature=abc",
  );
});

test("request bodies carry the backend field names", () => {
  assert.deepEqual(JSON.parse(toHoldBody("Dispute check")), {
    reasonType: "MANUAL_REVIEW",
    note: "Dispute check",
  });
  const proof = new File(["%PDF-1.7"], "statement.pdf", { type: "application/pdf" });
  const payout = toPayoutFormData({
    amount: 1000,
    referenceCode: "FT01",
    transferredAt: "2026-11-29T02:00:00Z",
    proof,
    note: "First",
  });
  assert.equal(payout.get("amount"), "1000");
  assert.equal(payout.get("bankTransRef"), "FT01");
  assert.equal(payout.get("paidAt"), "2026-11-29T02:00:00Z");
  assert.equal(payout.get("note"), "First");
  assert.equal(payout.get("proof").name, "statement.pdf");
  const withoutProof = toPayoutFormData({
    amount: 1000,
    referenceCode: "FT02",
    transferredAt: "2026-11-29T02:00:00Z",
  });
  assert.equal(withoutProof.has("proof"), false);
  assert.equal(withoutProof.has("note"), false);
  assert.deepEqual(JSON.parse(toNoteBody("Checked")), { content: "Checked" });
  assert.deepEqual(
    JSON.parse(
      toSettlementExportBody({
        status: "ON_HOLD",
        organizer: "2f7c9a10-6d3b-4c8e-8f21-9b6d0e4a3c55",
        event: "evt-001",
        keyword: " STL ",
      }),
    ),
    { status: "ON_HOLD", orgId: "2f7c9a10-6d3b-4c8e-8f21-9b6d0e4a3c55", keyword: "STL" },
  );
});
