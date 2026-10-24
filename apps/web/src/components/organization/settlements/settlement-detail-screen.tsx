"use client";

import { useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useOrgSettlement } from "@/hooks/use-org-settlements";
import { downloadCsv } from "@/lib/admin/csv";
import { SETTLEMENT_STATUS } from "@/lib/organization/settlements";
import { OrgPageContainer } from "../org-page";
import { StatusTag } from "../ui/status-tag";
import { SettlementDebt, SettlementHistory } from "./settlement-history";
import { SettlementLedger } from "./settlement-ledger";
import { SettlementsError, SettlementsLoading } from "./settlements-state";

function formatDate(value: string | null, format: (value: string) => string): string {
  return value ? format(value) : "Chưa xác định";
}

export function SettlementDetailScreen({ reference }: { reference: { settlementId: string } | { eventId: string } }) {
  const query = useOrgSettlement(reference);
  const f = useOrgFormatters();
  const [isDownloading, setIsDownloading] = useState(false);

  if (query.isPending) return <OrgPageContainer><SettlementsLoading /></OrgPageContainer>;
  if (query.isError || !query.data) return <OrgPageContainer><SettlementsError error={query.error} retry={() => void query.refetch()} /></OrgPageContainer>;

  const settlement = query.data;
  const status = SETTLEMENT_STATUS[settlement.status];
  const downloadStatement = () => {
    setIsDownloading(true);
    downloadCsv(`ban-ke-quyet-toan-${settlement.id}.csv`, ["Khoản mục", "Số lượng", "Đơn giá", "Thành tiền (VND)"], settlement.lines.map((line) => [
      line.ticket_class_name ?? line.item_type,
      line.quantity === null ? "" : f.formatCount(line.quantity),
      line.unit_price === null ? "" : String(line.unit_price),
      String(line.amount),
    ]).concat([["Doanh thu ròng của BTC", "", "", String(settlement.org_net_amount)]]));
    window.setTimeout(() => setIsDownloading(false), 300);
  };

  return <OrgPageContainer>
    <div className="flex flex-col gap-2xl">
      <header className="flex flex-col gap-lg">
        <ButtonLink href={ORG_ROUTES.settlements} variant="tertiary" size="compact" className="self-start"><ArrowLeft aria-hidden size={16} />Danh sách quyết toán</ButtonLink>
        <div className="flex flex-wrap items-start justify-between gap-lg">
          <div className="min-w-0"><p className="text-body-sm text-ink-muted">Bản kê quyết toán</p><h1 className="mt-xs text-headline-lg text-ink">{settlement.event_name}</h1></div>
          <StatusTag tone={status.tone}>{status.label}</StatusTag>
        </div>
        <dl className="grid gap-lg border-y border-border py-lg text-body-sm sm:grid-cols-3">
          <div><dt className="text-ink-muted">Mốc D · kết thúc suất cuối</dt><dd className="mt-xs text-label-md">{formatDate(settlement.last_session_ends_at, f.formatTableDateTime)}</dd></div>
          <div><dt className="text-ink-muted">Lập quyết toán</dt><dd className="mt-xs text-label-md">{formatDate(settlement.calculated_at, f.formatTableDateTime)}</dd></div>
          <div><dt className="text-ink-muted">Hạn giải ngân</dt><dd className="mt-xs text-label-md">{formatDate(settlement.payout_due_at, f.formatTableDateTime)}</dd></div>
        </dl>
        {settlement.note && <p className="border-l-2 border-info bg-info-subtle p-md text-body-sm text-ink">{settlement.note}</p>}
        {settlement.on_hold_reason && <p className="border-l-2 border-warning bg-warning-subtle p-md text-body-sm text-ink">{settlement.on_hold_reason}</p>}
        <Button type="button" variant="secondary" size="compact" onClick={downloadStatement} disabled={isDownloading} className="self-start"><Download aria-hidden size={16} />{isDownloading ? "Đang tạo bản kê..." : "Tải bản kê CSV"}</Button>
      </header>
      <SettlementLedger settlement={settlement} />
      <SettlementHistory settlement={settlement} />
      <SettlementDebt settlement={settlement} />
    </div>
  </OrgPageContainer>;
}
