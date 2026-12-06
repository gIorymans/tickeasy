"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { TextAreaField } from "@/components/ui/form-field";
import { ORG_ROUTES } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { profileErrorMessage } from "@/lib/organization/profile";
import { requestOrgClosure } from "@/services/org-profile-service";
import { useOrgWorkspace } from "../org-workspace-context";
import { StatusTag } from "../ui/status-tag";
import type { OrgProfileData } from "@/types/org-profile";
import { ProfileDialog } from "./profile-dialog";

/** Closing is a request; the frontend never invents a CLOSED organization enum. */
export function ClosureSection({ data, refresh }: { data: OrgProfileData; refresh: () => Promise<void> }) {
  const { can } = useOrgWorkspace();
  const { formatMoney, formatCount, formatTableDateTime } = useOrgFormatters();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const conditions = data.closure_conditions;
  const checkUnavailable = Boolean(data.closure_check_unavailable);
  const missing = conditions.unfinished_events > 0 || conditions.unpaid_settlements > 0 || conditions.unresolved_debt_amount > 0;
  const otherRequest = !!data.change_request || !!(data.transfer && data.transfer.status !== "COMPLETED");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await requestOrgClosure(reason.trim() || undefined);
      await refresh();
      setOpen(false);
    } catch (cause) {
      setError(profileErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return <section aria-labelledby="org-closure-heading" className="flex flex-col gap-lg bg-surface p-lg sm:p-xl">
    <div className="flex flex-wrap items-baseline gap-md"><h2 id="org-closure-heading" className="text-headline-sm">Yêu cầu đóng tổ chức</h2><span className="text-label-sm text-ink-subtle">Chỉ Người đại diện</span></div>
    <p className="text-body-sm text-ink-muted">Chỉ gửi yêu cầu khi không còn sự kiện chưa kết thúc, mọi kỳ quyết toán đã chi và công nợ đã xử lý.</p>
    <ul className="divide-y divide-border text-body-sm">
      <li className="flex flex-wrap justify-between gap-md py-md"><span>Sự kiện chưa kết thúc: {checkUnavailable ? "—" : conditions.unfinished_events > 0 ? "Còn" : formatCount(0)}</span><StatusTag tone={checkUnavailable ? "waiting" : conditions.unfinished_events ? "attention" : "positive"}>{checkUnavailable ? "Chưa thể kiểm tra" : conditions.unfinished_events ? "Cần xử lý" : "Đã đủ điều kiện"}</StatusTag></li>
      <li className="flex flex-wrap justify-between gap-md py-md"><span>Kỳ quyết toán chưa ghi nhận đã chi: {checkUnavailable ? "—" : conditions.unpaid_settlements > 0 ? "Còn" : formatCount(0)}</span><StatusTag tone={checkUnavailable ? "waiting" : conditions.unpaid_settlements ? "attention" : "positive"}>{checkUnavailable ? "Chưa thể kiểm tra" : conditions.unpaid_settlements ? "Cần xử lý" : "Đã đủ điều kiện"}</StatusTag></li>
      <li className="flex flex-wrap justify-between gap-md py-md"><span>Công nợ chưa xử lý: <span className="tabular-nums">{checkUnavailable ? "—" : conditions.unresolved_debt_amount > 0 ? "Còn công nợ" : formatMoney(0)}</span></span><StatusTag tone={checkUnavailable ? "waiting" : conditions.unresolved_debt_amount ? "attention" : "positive"}>{checkUnavailable ? "Chưa thể kiểm tra" : conditions.unresolved_debt_amount ? "Cần xử lý" : "Đã đủ điều kiện"}</StatusTag></li>
    </ul>
    {checkUnavailable && <p className="text-body-sm text-ink-subtle">Hệ thống kiểm tra điều kiện đóng tổ chức đang tạm thời không khả dụng. Chưa thể gửi yêu cầu đóng tổ chức lúc này.</p>}
    {missing && <div className="flex flex-wrap gap-md"><ButtonLink href={ORG_ROUTES.events} variant="tertiary" size="compact">Xem sự kiện</ButtonLink><ButtonLink href={ORG_ROUTES.settlements} variant="tertiary" size="compact">Xem quyết toán và công nợ</ButtonLink></div>}
    {otherRequest && <p className="text-body-sm text-ink-subtle">Chờ xử lý yêu cầu thay đổi pháp lý hoặc chuyển Người đại diện trước khi yêu cầu đóng.</p>}
    {data.closure ? <div role="status" className="flex flex-col gap-sm bg-info-surface p-lg"><StatusTag tone="waiting">Yêu cầu đóng đang chờ xử lý</StatusTag><p className="text-body-sm">Đã gửi lúc {formatTableDateTime(data.closure.submitted_at)}. Đây là yêu cầu đóng; tổ chức chưa được ghi nhận là đã đóng.</p></div> : can("representativeActions") && <div><Button variant="tertiary" size="compact" className="text-danger" disabled={checkUnavailable || missing || otherRequest} onClick={() => setOpen(true)}>Yêu cầu đóng tổ chức</Button>{missing && !checkUnavailable && <p className="text-body-sm text-ink-subtle">Hoàn thành các điều kiện còn thiếu ở trên trước khi gửi yêu cầu.</p>}</div>}
    {open && can("representativeActions") && <ProfileDialog title={`Yêu cầu đóng ${data.display.display_name}?`} closeLabel="Giữ tổ chức" pending={busy} onClose={() => setOpen(false)}>
      <p className="bg-danger-surface p-lg text-body-sm">Bạn đang gửi yêu cầu đóng tổ chức. Tất cả sự kiện đã kết thúc hoặc đã hủy, mọi kỳ quyết toán đã chi và không còn công nợ chưa xử lý. Dữ liệu kế toán và đối soát phải được lưu theo quy định.</p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-lg">
        <TextAreaField label="Lý do đóng tổ chức" optionalText="(không bắt buộc)" value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} />
        {error && <p role="alert" className="text-body-sm text-danger">{error}</p>}
        <div className="flex flex-wrap items-center gap-md">
          <Button variant="danger" size="compact" type="submit" disabled={busy}>{busy ? "Đang gửi yêu cầu..." : "Xác nhận gửi yêu cầu đóng"}</Button>
          <Button variant="secondary" size="compact" disabled={busy} onClick={() => setOpen(false)}>Hủy</Button>
        </div>
      </form>
    </ProfileDialog>}
  </section>;
}
