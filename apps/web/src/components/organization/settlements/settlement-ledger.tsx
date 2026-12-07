"use client";

import { Fragment } from "react";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { settlementGroups, SETTLEMENT_FORMULA } from "@/lib/organization/settlements";
import type { OrgSettlementDto } from "@/types/org-settlements";

/** A document table scrolls inside its frame; the item column stays visible on phones. */
export function SettlementLedger({ settlement }: { settlement: OrgSettlementDto }) {
  const f = useOrgFormatters();
  const money = (amount: number) => amount < 0 ? f.formatDeduction(amount) : f.formatMoney(amount);
  const itemClass = "sticky left-0 w-48 bg-surface px-md py-md text-left font-normal md:static";
  return <section aria-labelledby="statement-lines" className="min-w-0 bg-surface">
    <h2 id="statement-lines" className="px-lg py-lg text-headline-md">Bản kê khoản mục</h2>
    <div role="region" aria-label="Bảng khoản mục, cuộn ngang để xem đủ cột" tabIndex={0} className="overflow-x-auto">
      <table className="w-full min-w-reading-max border-collapse text-table-cell">
        <caption className="sr-only">Các khoản mục quyết toán theo thứ tự, đơn vị VND</caption>
        <thead><tr className="border-b border-border-strong text-label-md text-ink-muted">
          <th scope="col" className={`${itemClass} font-semibold`}>Khoản mục</th>
          {["Số lượng", "Đơn giá", "Thành tiền"].map((label) => <th key={label} scope="col" className="h-tap-min px-md text-right whitespace-nowrap">{label}</th>)}
        </tr></thead>
        <tbody>{settlementGroups(settlement).map((group, index) => <Fragment key={group.label}>
          <tr className="border-b border-border">
            <th scope="row" className={itemClass}><span className="text-label-md">{group.label}{index === 2 && settlement.fee_rate_bp !== null ? ` (${f.formatRateBp(settlement.fee_rate_bp)})` : ""}</span>
              {group.lines.some((line) => line.description) && <span className="mt-xs block text-body-sm text-ink-muted">{group.lines.map((line) => line.description).filter(Boolean).join(" ")}</span>}
            </th>
            <td className="px-md text-right">—</td><td className="px-md text-right">—</td>
            <td className="px-md py-md text-right whitespace-nowrap">{money(group.amount)}</td>
          </tr>
          {index === 0 && group.lines.map((line) => <tr key={line.id} className="border-b border-border">
            <th scope="row" className={itemClass}><span className="pl-lg">{line.ticket_class_name ?? `Mọi hạng vé · ${line.session_name ?? "toàn sự kiện"}`}</span></th>
            <td className="px-md py-md text-right">{line.quantity === null ? "—" : f.formatCount(line.quantity)}</td>
            <td className="px-md py-md text-right whitespace-nowrap">{line.unit_price === null ? "—" : f.formatMoney(line.unit_price)}</td>
            <td className="px-md py-md text-right whitespace-nowrap">{money(line.amount)}</td>
          </tr>)}
        </Fragment>)}</tbody>
        <tfoot><tr className="border-t-2 border-border-strong text-price-lg">
          <th scope="row" className={`${itemClass} font-bold`}>Doanh thu ròng của BTC</th>
          <td colSpan={3} className="px-md py-lg text-right whitespace-nowrap">{f.formatMoney(settlement.org_net_amount)}</td>
        </tr></tfoot>
      </table>
    </div>
    <div className="flex flex-col gap-md px-lg pb-lg text-body-sm text-ink-muted">
      <p>{SETTLEMENT_FORMULA}.</p>
      {settlement.debt_amount > 0 && <p>Số dư sau bù trừ trong sự kiện: {money(-settlement.debt_amount)}. Doanh thu ròng được giải ngân bằng 0; phần thiếu {f.formatMoney(settlement.debt_amount)} được ghi nhận tại vùng Công nợ bên dưới, không trừ thêm lần nữa.</p>}
      <p>Giảm giá do Tickeasy tài trợ: {f.formatMoney(settlement.platform_discount_amount)}. Khoản này không trừ vào doanh thu của BTC.</p>
    </div>
  </section>;
}
