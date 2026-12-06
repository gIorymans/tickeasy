"use client";

import { useState } from "react";
import { CircleAlert, CircleCheck, Clock, Power } from "lucide-react";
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
import { IconButton } from "../ui/icon-button";
import { ProfileNote, ProfileSection } from "./profile-section";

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

  const isRep = can("representativeActions");
  if (!isRep && !data.closure) return null;
  const rows = [
    { label: "Sự kiện chưa kết thúc", count: conditions.unfinished_events, value: conditions.unfinished_events > 0 ? "Còn" : formatCount(0) },
    { label: "Kỳ quyết toán chưa chi", count: conditions.unpaid_settlements, value: conditions.unpaid_settlements > 0 ? "Còn" : formatCount(0) },
    { label: "Công nợ chưa xử lý", count: conditions.unresolved_debt_amount, value: conditions.unresolved_debt_amount > 0 ? "Còn công nợ" : formatMoney(0) },
  ];
  return <ProfileSection title="Đóng tổ chức" representativeOnly actions={isRep && !data.closure && <IconButton icon={Power} tone="danger" label="Yêu cầu đóng tổ chức" className="text-danger" disabled={checkUnavailable || missing || otherRequest} onClick={() => setOpen(true)} />}>
    {data.closure ? <div role="status" className="flex flex-wrap items-center justify-between gap-md bg-info-surface p-lg"><p className="flex items-center gap-sm text-body-sm"><Clock className="size-5 shrink-0 text-info" strokeWidth={1.75} aria-hidden="true" />Đã gửi yêu cầu lúc {formatTableDateTime(data.closure.submitted_at)}</p><StatusTag tone="waiting">Chờ xử lý</StatusTag></div>
    : checkUnavailable ? <ProfileNote icon={<CircleAlert strokeWidth={1.75} aria-hidden="true" />}>Chưa kiểm tra được điều kiện đóng tổ chức. Thử lại sau.</ProfileNote>
    : <ul className="divide-y divide-border text-body-sm">{rows.map((row) => <li key={row.label} className="flex items-center justify-between gap-md py-sm">
      <span className="flex items-center gap-sm">{row.count ? <CircleAlert className="size-5 shrink-0 text-warning" strokeWidth={1.75} aria-hidden="true" /> : <CircleCheck className="size-5 shrink-0 text-success" strokeWidth={1.75} aria-hidden="true" />}{row.label}</span>
      <span className="flex items-center gap-md"><span className="tabular-nums">{row.value}</span><StatusTag tone={row.count ? "attention" : "positive"}>{row.count ? "Cần xử lý" : "Đạt"}</StatusTag></span>
    </li>)}</ul>}
    {isRep && !data.closure && missing && !checkUnavailable && <div className="flex flex-wrap gap-md"><ButtonLink href={ORG_ROUTES.events} variant="tertiary" size="compact">Xem sự kiện</ButtonLink><ButtonLink href={ORG_ROUTES.settlements} variant="tertiary" size="compact">Xem quyết toán</ButtonLink></div>}
    {isRep && !data.closure && otherRequest && <ProfileNote icon={<Clock strokeWidth={1.75} aria-hidden="true" />}>Đang có yêu cầu pháp lý hoặc chuyển Người đại diện chờ xử lý.</ProfileNote>}
    {open && isRep && <ProfileDialog title={`Yêu cầu đóng ${data.display.display_name}?`} closeLabel="Giữ tổ chức" pending={busy} onClose={() => setOpen(false)}>
      <p className="bg-danger-surface p-lg text-body-sm">Tổ chức chỉ đóng sau khi Quản lý nền tảng duyệt. Dữ liệu kế toán và đối soát vẫn được lưu theo quy định.</p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-lg">
        <TextAreaField label="Lý do" optionalText="(không bắt buộc)" value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} />
        {error && <p role="alert" className="text-body-sm text-danger">{error}</p>}
        <div className="flex flex-wrap items-center gap-md">
          <Button variant="danger" size="compact" type="submit" disabled={busy}>{busy ? "Đang gửi..." : "Gửi yêu cầu đóng"}</Button>
          <Button variant="secondary" size="compact" disabled={busy} onClick={() => setOpen(false)}>Hủy</Button>
        </div>
      </form>
    </ProfileDialog>}
  </ProfileSection>;
}
