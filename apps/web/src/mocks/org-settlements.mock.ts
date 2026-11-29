import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { OrgSettlementDto, SettlementLineDto } from "@/types/org-settlements";
import { readMockCookie } from "./mock-utils";
import { mockGetCurrentMembership, mockGetOrgEvent } from "./org-workspace.mock";

/** empty, error, loading, calculated, approved, paid, debt-paid; default includes hold/partial/debt. */
export const MOCK_SETTLEMENTS_COOKIE = "tickeasy_mock_org_settlements";
const PERIODS = [
  { id: "6c738f28-50d2-48fb-a060-111111111106", eventId: "6711b2e0d3c2b4e5f6070106", gross: 25_000_000_000, price: 500_000, quantity: 50_000, fee: 2_500_000_000, gateway: 500_000_000, discount: 100_000_000, subsidy: 50_000_000, status: "ON_HOLD" },
  { id: "6c738f28-50d2-48fb-a060-111111111109", eventId: "6711b2e0d3c2b4e5f6070109", gross: 620_000_000, price: 500_000, quantity: 1240, fee: 62_000_000, gateway: 12_400_000, discount: 10_000_000, subsidy: 5_000_000, status: "PARTIALLY_PAID" },
  { id: "6c738f28-50d2-48fb-a060-111111111107", eventId: "6711b2e0d3c2b4e5f6070107", gross: 129_000_000, price: 200_000, quantity: 645, fee: 0, gateway: 0, discount: 0, subsidy: 0, status: "APPROVED" },
] as const;

function requireFinance() {
  const membership = mockGetCurrentMembership().data;
  if (membership?.role_code !== "ORG_MANAGER") {
    throw new ApiError("ORG_FINANCE_FORBIDDEN", "Finance access requires an organization manager", 403);
  }
  return membership;
}

function makeSettlement(period: typeof PERIODS[number]): OrgSettlementDto {
  const event = mockGetOrgEvent(period.eventId).data;
  const cancelled = event.status === "CANCELLED";
  const scenario = readMockCookie(MOCK_SETTLEMENTS_COOKIE);
  const status = cancelled ? "APPROVED" : scenario === "calculated" ? "CALCULATED" : scenario === "approved" ? "APPROVED" : scenario === "paid" ? "PAID" : period.status;
  const net = cancelled ? 0 : period.gross - period.discount - period.fee - period.gateway;
  const line = (item_type: SettlementLineDto["item_type"], amount: number, description: string | null = null): SettlementLineDto => ({
    id: `${period.id}-${item_type}`, item_type, amount, description,
    ticket_class_name: null, quantity: null, unit_price: null,
  });
  const lines: SettlementLineDto[] = [
    { ...line("TICKET_SALE", period.gross), ticket_class_name: cancelled ? "Vé vào cổng" : "Hạng phổ thông", quantity: period.quantity, unit_price: period.price },
    line("ORGANIZER_FUNDED_DISCOUNT", -period.discount),
    line("PLATFORM_FEE", -period.fee),
    line("GATEWAY_PAYMENT_FEE", -period.gateway),
    line("REFUND_TO_BUYER", cancelled ? -period.gross : 0),
    line("BUYER_CANCELLATION_RETENTION", 0),
  ];
  // Cancellation fees are liabilities, not another deduction from a zero payout.
  if (cancelled) lines.push(line("ORGANIZER_CANCELLATION_LIABILITY", -1_548_000, "Phí cổng thanh toán khi hủy sự kiện; toàn bộ số dư âm được ghi nhận thành công nợ riêng."));
  const paid = status === "PAID" ? net : status === "PARTIALLY_PAID" ? 300_000_000 : 0;
  return {
    id: period.id, event_id: event.id, event_name: event.name.vi, status, currency: "VND",
    last_session_ends_at: cancelled ? null : "2026-08-02T15:00:00Z",
    calculated_at: cancelled ? "2026-10-23T02:00:00Z" : "2026-08-05T02:00:00Z",
    finalized_at: status === "CALCULATED" || status === "ON_HOLD" ? null : cancelled ? "2026-10-23T03:00:00Z" : "2026-08-06T03:00:00Z",
    payout_due_at: cancelled ? null : "2026-08-21T10:00:00Z",
    fee_rate_bp: event.fee_rate_bp ?? 0, gross_amount: period.gross, org_net_amount: net,
    organizer_receivable_amount: net, organizer_liability_amount: cancelled ? 1_548_000 : 0,
    debt_amount: cancelled ? 1_548_000 : 0, platform_discount_amount: period.subsidy,
    on_hold_reason: status === "ON_HOLD" ? "Đang đối soát khiếu nại của người mua. Quyết toán sẽ được tính lại và duyệt lại trước khi giải ngân." : null,
    note: cancelled ? "Toàn bộ suất diễn đã hủy và hoàn tiền xong. Không có suất cuối không bị hủy để xác định mốc D." : null,
    lines,
    payouts: paid ? [{ id: `${period.id}-payout`, amount: paid, paid_at: "2026-08-07T03:15:00Z", bank_name: "Vietcombank", masked_account_number: "•••• 6789", bank_trans_ref: `TE-QT-20260807-${event.id.slice(-4)}` }] : [],
    debt: cancelled ? {
      id: "7c738f28-50d2-48fb-a060-111111111107", amount: 1_548_000,
      reason: "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION",
      status: scenario === "debt-paid" ? "PAID" : "UNPAID",
      paid_amount: scenario === "debt-paid" ? 1_548_000 : 0,
      remaining_amount: scenario === "debt-paid" ? 0 : 1_548_000,
      settled_at: scenario === "debt-paid" ? "2026-10-23T04:00:00Z" : null,
      note: "Bù phí thanh toán và phí hoàn tiền sau khi hoàn 100% cho người mua.",
    } : null,
  };
}

/** Authorized local response with the standard envelope; no finance payload reaches staff. */
export function mockGetOrgSettlements(): ApiResponse<OrgSettlementDto[]> {
  requireFinance();
  const scenario = readMockCookie(MOCK_SETTLEMENTS_COOKIE);
  if (scenario === "error") throw new ApiError("ANALYTICS_SETTLEMENT_UNAVAILABLE", "Settlement read model unavailable", 503);
  return { data: scenario === "empty" ? [] : PERIODS.map(makeSettlement), meta: {} };
}

/** Lookup by immutable settlement id or by the event profile's catalog id. */
export function mockGetOrgSettlement(reference: { settlementId: string } | { eventId: string }): ApiResponse<OrgSettlementDto> {
  const response = mockGetOrgSettlements();
  const data = response.data.find((item) => "settlementId" in reference ? item.id === reference.settlementId : item.event_id === reference.eventId);
  if (!data) throw new ApiError("ANALYTICS_SETTLEMENT_NOT_FOUND", "Settlement not found", 404);
  return { data, meta: {} };
}
