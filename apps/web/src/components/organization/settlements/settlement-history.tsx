"use client";

import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { debtAmounts, maskedSettlementAccount, payoutAmounts } from "@/lib/organization/settlements";
import type { OrgSettlementDto } from "@/types/org-settlements";
import { DataTable } from "../ui/data-table";
import { DebtPayments } from "./debt-payments";
import { StatusTag } from "../ui/status-tag";

export function SettlementHistory({ settlement }: { settlement: OrgSettlementDto }) {
  const f = useOrgFormatters();
  const payout = payoutAmounts(settlement);
  return <section aria-labelledby="payout-history" className="flex min-w-0 flex-col gap-lg bg-surface p-lg">
    <h2 id="payout-history" className="text-headline-md">Lịch sử giải ngân</h2>
    {settlement.payouts.length ? <DataTable caption="Các lần giải ngân đã xác nhận" rows={settlement.payouts} getRowKey={(row) => row.id}
      columns={[
        { id: "date", header: "Ngày chuyển", cell: (row) => <time dateTime={row.paid_at}>{f.formatTableDateTime(row.paid_at)}</time> },
        { id: "amount", header: "Số tiền", align: "end", cell: (row) => f.formatMoney(row.amount) },
        { id: "account", header: "Tài khoản nhận", cell: (row) => <span>{row.bank_name} <span className="text-code-md">{maskedSettlementAccount(row.masked_account_number)}</span></span> },
        { id: "reference", header: "Mã tham chiếu", cell: (row) => <span className="text-code-md">{row.bank_trans_ref}</span> },
      ]} phoneLayout={{ type: "scroll" }} stickyTopClassName="top-0" /> : <p className="text-body-sm text-ink-muted">Chưa có lần giải ngân nào được xác nhận.</p>}
    <dl className="flex flex-wrap gap-x-2xl gap-y-md border-t border-border pt-lg text-body-sm">
      <div><dt className="text-ink-muted">Đã giải ngân</dt><dd className="mt-xs text-price-md tabular-nums">{f.formatMoney(payout.paid)}</dd></div>
      <div><dt className="text-ink-muted">Còn chờ giải ngân</dt><dd className="mt-xs text-price-md tabular-nums">{f.formatMoney(payout.remaining)}</dd></div>
    </dl>
  </section>;
}

export function SettlementDebt({ settlement }: { settlement: OrgSettlementDto }) {
  const f = useOrgFormatters();
  const debt = settlement.debt;
  if (!debt) return null;
  const amounts = debtAmounts(debt);
  return <section id="cong-no" aria-labelledby="debt-title" className="flex scroll-mt-sticky-bar flex-col gap-lg bg-surface p-lg">
    <div className="flex flex-wrap items-center justify-between gap-md"><h2 id="debt-title" className="text-headline-md">Công nợ</h2><StatusTag tone={debt.status === "PAID" ? "positive" : "negative"}>{debt.status === "PAID" ? "Đã trả" : "Chưa trả"}</StatusTag></div>
    <p className="text-body-sm">{debt.reason === "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION" ? "Bồi hoàn phí cổng thanh toán do BTC hủy sự kiện hoặc suất diễn." : "Phí khi người mua hủy vé vượt quá phần tiền giữ lại."}</p>
    {debt.note && <p className="text-body-sm text-ink-muted">{debt.note}</p>}
    <dl className="grid gap-lg text-body-sm sm:grid-cols-3">{[
      ["Số tiền công nợ", debt.amount], ["Đã trả", amounts.paid], ["Còn lại", amounts.remaining],
    ].map(([label, value]) => <div key={label}><dt className="text-ink-muted">{label}</dt><dd className="mt-xs text-price-md tabular-nums">{f.formatMoney(Number(value))}</dd></div>)}</dl>
    {debt.settled_at && <p className="text-body-sm text-ink-muted">Đã xác nhận thanh toán lúc <time dateTime={debt.settled_at}>{f.formatTableDateTime(debt.settled_at)}</time>.</p>}
    <p className="text-body-sm text-ink-muted">Công nợ còn lại sau bù trừ trong cùng sự kiện, không tự động cấn trừ vào sự kiện khác. Công nợ chỉ giảm sau khi Tickeasy xác minh lần chuyển khoản.</p>
    <DebtPayments debt={debt} />
  </section>;
}
