import type { StatusTone } from "./status-tone";
import type { OrgSettlementStatus } from "@/types/organization";
import type { OrgSettlementDto, SettlementLineType } from "@/types/org-settlements";

export const SETTLEMENT_STATUS: Record<OrgSettlementStatus, { label: string; tone: StatusTone }> = {
  CALCULATED: { label: "Đang lập", tone: "neutral" },
  APPROVED: { label: "Đã chốt", tone: "waiting" },
  ON_HOLD: { label: "Tạm giữ", tone: "attention" },
  PARTIALLY_PAID: { label: "Đã chi một phần", tone: "waiting" },
  PAID: { label: "Đã chi", tone: "positive" },
  CANCELLED: { label: "Đã hủy", tone: "negative" },
};

export const SETTLEMENT_FORMULA = "Doanh thu ròng = Doanh thu gộp − Giảm giá do BTC tài trợ − Phí nền tảng − Phí cổng thanh toán − Hoàn tiền + Phần được hưởng từ vé hoàn + Điều chỉnh";

const GROUPS: { label: string; types: readonly SettlementLineType[] }[] = [
  { label: "Doanh thu bán vé", types: ["TICKET_SALE"] },
  { label: "Giảm giá do BTC tài trợ", types: ["ORGANIZER_FUNDED_DISCOUNT"] },
  { label: "Phí nền tảng", types: ["PLATFORM_FEE"] },
  { label: "Phí cổng thanh toán", types: ["GATEWAY_PAYMENT_FEE", "GATEWAY_REFUND_FEE"] },
  { label: "Hoàn tiền cho người mua", types: ["REFUND_TO_BUYER"] },
  { label: "Phần BTC được hưởng từ vé hoàn", types: ["BUYER_CANCELLATION_RETENTION"] },
  { label: "Điều chỉnh", types: ["ORGANIZER_CANCELLATION_LIABILITY"] },
];

/** Fixed statement ordering; platform-funded discounts are notes, never deductions. */
export function settlementGroups(settlement: OrgSettlementDto) {
  return GROUPS.map((group) => {
    const lines = settlement.lines.filter((line) => group.types.includes(line.item_type));
    return { ...group, lines, amount: lines.reduce((sum, line) => sum + line.amount, 0) };
  });
}

/** Only confirmed full debt repayments reduce the outstanding amount. */
export function debtAmounts(debt: OrgSettlementDto["debt"]) {
  const paid = debt?.status === "PAID" ? debt.amount : 0;
  return { paid, remaining: (debt?.amount ?? 0) - paid };
}

/** Successful payouts are immutable analytics records. */
export function payoutAmounts(settlement: OrgSettlementDto) {
  const paid = settlement.payouts.reduce((sum, payout) => sum + payout.amount, 0);
  return { paid, remaining: settlement.org_net_amount - paid };
}

/** Fail closed if a future adapter passes an unmasked account number. */
export function maskedSettlementAccount(value: string): string {
  return /[*•]/u.test(value) ? value : "••••";
}
