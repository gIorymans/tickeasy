import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  toDebtDetail,
  toDebtListData,
  toDebtPaymentForm,
  toDebtQuery,
  toRejectBody,
} from "../src/lib/admin/debts-map.ts";

const QUERY = {
  status: "UNPAID",
  keyword: "",
  reason: null,
  organizer: null,
  sort: "createdAt",
  direction: "desc",
  page: 2,
  pageSize: 25,
};

function load(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

test("a debt page keeps one-based paging and the page's uncollected total", () => {
  const page = load("debt-page");
  const data = toDebtListData(page, QUERY);
  assert.equal(data.items.length, 2);
  assert.equal(data.meta.total, page.totalElements);
  assert.equal(data.meta.page, page.page + 1);
  assert.equal(data.meta.has_next, false);
  assert.equal(data.meta.counts_by_status.UNPAID, page.totalElements);
  assert.equal(data.meta.total_uncollected_amount, 320000000);
  assert.equal(data.items[0].paid_amount, page.content[0].verifiedAmount);
  assert.equal(data.items[1].status, "PAID");
});

test("the reason enum becomes the UI reason type", () => {
  const data = toDebtListData(load("debt-page"), QUERY);
  assert.equal(data.items[0].reason_type, "EVENT_CANCELLATION");
  assert.equal(data.items[1].reason_type, "ADJUSTMENT");
});

test("the query maps the filters to the names Analytics reads", () => {
  const params = new URLSearchParams(
    toDebtQuery({
      ...QUERY,
      keyword: "anything",
      reason: "ADJUSTMENT",
      organizer: "5a2b8c41-3e6f-4d9c-bf10-7c8a2e9d1b33",
    }),
  );
  assert.equal(params.get("page"), "1");
  assert.equal(params.get("size"), "25");
  assert.equal(params.get("status"), "UNPAID");
  assert.equal(params.get("sortBy"), "createdAt");
  assert.equal(params.get("sortDirection"), "DESC");
  assert.equal(params.get("orgId"), "5a2b8c41-3e6f-4d9c-bf10-7c8a2e9d1b33");
  assert.equal(params.get("keyword"), "anything");
  assert.equal(params.get("reason"), "BUYER_CANCELLATION_FEE_SHORTFALL");

  const partial = new URLSearchParams(toDebtQuery({ ...QUERY, status: "PARTIALLY_PAID" }));
  assert.equal(partial.get("status"), "UNPAID");

  const cancelled = new URLSearchParams(toDebtQuery({ ...QUERY, status: "CANCELLED" }));
  assert.equal(cancelled.get("status"), null);

  const sorted = new URLSearchParams(toDebtQuery({ ...QUERY, sort: "remainingAmount" }));
  assert.equal(sorted.get("sortBy"), "amount");
});

test("a payment keeps its verification status and proof link", () => {
  const view = toDebtDetail(load("debt-detail"));
  assert.equal(view.payments.length, 1);
  const payment = view.payments[0];
  assert.equal(payment.status, "PENDING_VERIFICATION");
  assert.equal(payment.reference_code, "VCB261015091234");
  assert.equal(payment.installment_no, 1);
  assert.match(payment.document_url, /X-Amz-Signature/u);
  assert.equal(payment.rejected_reason, null);
});

test("the payment form is multipart with the backend field names", async () => {
  const form = toDebtPaymentForm({
    amount: 150000,
    reference_code: "FT01",
    paid_at: "2026-11-29T02:00:00Z",
    note: " First ",
    proof: new File(["proof"], "proof.pdf", { type: "application/pdf" }),
  });
  assert.equal(form.get("amount"), "150000");
  assert.equal(form.get("bankTransRef"), "FT01");
  assert.equal(form.get("paidAt"), "2026-11-29T02:00:00Z");
  assert.equal(form.get("note"), "First");
  const proof = form.get("proof");
  assert.equal(proof.name, "proof.pdf");
  assert.equal(await proof.text(), "proof");
});

test("the reject body names the reason", () => {
  assert.deepEqual(JSON.parse(toRejectBody("Amount does not match")), {
    reason: "Amount does not match",
  });
});

test("snapshot names and settlementNumber replace raw ids when backend supplies them", () => {
  const page = load("debt-page");
  const enriched = {
    ...page,
    content: [
      {
        ...page.content[0],
        settlementNumber: "STL-202612-0042",
        organizerName: "E2E Tickeasy Org",
        eventNameVi: "Đêm nhạc thử nghiệm",
        eventNameEn: "E2E Concert",
      },
    ],
  };
  const data = toDebtListData(enriched, QUERY);
  assert.equal(data.items[0].organizer_name, "E2E Tickeasy Org");
  assert.equal(data.items[0].event_name, "Đêm nhạc thử nghiệm");
  assert.equal(data.items[0].settlement_number, "STL-202612-0042");
});
