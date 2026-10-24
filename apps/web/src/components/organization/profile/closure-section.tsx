"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useOrgWorkspace } from "../org-workspace-context";
import { StatusTag } from "../ui/status-tag";
import type { OrgProfileData } from "@/types/org-profile";
import { ProfileDialog } from "./profile-dialog";
import { ProfileOtp } from "./profile-otp";

/** Closing is a request; the frontend never invents a CLOSED organization enum. */
export function ClosureSection({ data, refresh }: { data: OrgProfileData; refresh: () => Promise<void> }) {
  const { can } = useOrgWorkspace();
  const { formatMoney, formatCount, formatTableDateTime } = useOrgFormatters();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const conditions = data.closure_conditions;
  const missing = conditions.unfinished_events > 0 || conditions.unpaid_settlements > 0 || conditions.unresolved_debt_amount > 0;
  const otherRequest = !!data.change_request || !!(data.transfer && data.transfer.status !== "COMPLETED");
  return <section aria-labelledby="org-closure-heading" className="flex flex-col gap-lg bg-surface p-lg sm:p-xl">
    <div className="flex flex-wrap items-baseline gap-md"><h2 id="org-closure-heading" className="text-headline-sm">Yêu cầu đóng tổ chức</h2><span className="text-label-sm text-ink-subtle">Chỉ Người đại diện</span></div>
    <p className="text-body-sm text-ink-muted">Chỉ gửi yêu cầu khi không còn sự kiện chưa kết thúc, mọi kỳ quyết toán đã chi và công nợ đã xử lý.</p>
    <ul className="divide-y divide-border text-body-sm">
      <li className="flex flex-wrap justify-between gap-md py-md"><span>Sự kiện chưa kết thúc: {formatCount(conditions.unfinished_events)}</span><StatusTag tone={conditions.unfinished_events ? "attention" : "positive"}>{conditions.unfinished_events ? "Cần xử lý" : "Đã đủ điều kiện"}</StatusTag></li>
      <li className="flex flex-wrap justify-between gap-md py-md"><span>Kỳ quyết toán chưa ghi nhận đã chi: {formatCount(conditions.unpaid_settlements)}</span><StatusTag tone={conditions.unpaid_settlements ? "attention" : "positive"}>{conditions.unpaid_settlements ? "Cần xử lý" : "Đã đủ điều kiện"}</StatusTag></li>
      <li className="flex flex-wrap justify-between gap-md py-md"><span>Công nợ chưa xử lý: <span className="tabular-nums">{formatMoney(conditions.unresolved_debt_amount)}</span></span><StatusTag tone={conditions.unresolved_debt_amount ? "attention" : "positive"}>{conditions.unresolved_debt_amount ? "Cần xử lý" : "Đã đủ điều kiện"}</StatusTag></li>
    </ul>
    {missing && <div className="flex flex-wrap gap-md"><ButtonLink href={ORG_ROUTES.events} variant="tertiary" size="compact">Xem sự kiện</ButtonLink><ButtonLink href={ORG_ROUTES.settlements} variant="tertiary" size="compact">Xem quyết toán và công nợ</ButtonLink></div>}
    {otherRequest && <p className="text-body-sm text-ink-subtle">Chờ xử lý yêu cầu thay đổi pháp lý hoặc chuyển Người đại diện trước khi yêu cầu đóng.</p>}
    {data.closure ? <div role="status" className="flex flex-col gap-sm bg-info-surface p-lg"><StatusTag tone="waiting">Yêu cầu đóng đang chờ xử lý</StatusTag><p className="text-body-sm">Đã gửi lúc {formatTableDateTime(data.closure.submitted_at)}. Đây là yêu cầu đóng; tổ chức chưa được ghi nhận là đã đóng.</p></div> : can("representativeActions") && <div><Button variant="tertiary" size="compact" className="text-danger" disabled={missing || otherRequest} onClick={() => setOpen(true)}>Yêu cầu đóng tổ chức</Button>{missing && <p className="text-body-sm text-ink-subtle">Hoàn thành các điều kiện còn thiếu ở trên trước khi gửi yêu cầu.</p>}</div>}
    {open && can("representativeActions") && <ProfileDialog title={`Yêu cầu đóng ${data.display.display_name}?`} closeLabel="Giữ tổ chức" pending={busy} onClose={() => setOpen(false)}>
      <p className="bg-danger-surface p-lg text-body-sm">Bạn đang gửi yêu cầu đóng tổ chức. Tất cả sự kiện đã kết thúc hoặc đã hủy, mọi kỳ quyết toán đã chi và không còn công nợ chưa xử lý. Dữ liệu kế toán và đối soát phải được lưu theo quy định.</p>
      {confirming ? <ProfileOtp action={{ type: "close" }} danger onBusyChange={setBusy} onBack={() => setConfirming(false)} onSuccess={async () => { await refresh(); setOpen(false); }} /> : <Button variant="danger" size="compact" onClick={() => setConfirming(true)}>Xác thực để gửi yêu cầu đóng</Button>}
    </ProfileDialog>}
  </section>;
}
