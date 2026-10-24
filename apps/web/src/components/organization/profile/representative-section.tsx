"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { FieldShell } from "@/components/ui/form-field";
import { useOrgWorkspace } from "../org-workspace-context";
import { RepresentativeOnlySection } from "../ui/representative-only-section";
import { StatusTag } from "../ui/status-tag";
import { SkeletonBlock } from "../ui/skeleton-block";
import { CREATOR_INPUT } from "../event-creator/creator-fields";
import { fetchOrganizerContract } from "@/services/organizer-application-service";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { OrgProfileData, ProfileSensitiveAction } from "@/types/org-profile";
import { ProfileDialog } from "./profile-dialog";
import { ProfileOtp } from "./profile-otp";

/** Initiation and acceptance are separate actor-specific flows, each with its own OTP. */
export function RepresentativeSection({ data, refresh }: { data: OrgProfileData; refresh: () => Promise<void> }) {
  const { membership, can } = useOrgWorkspace();
  const { formatTableDateTime } = useOrgFormatters();
  const [open, setOpen] = useState(false);
  const transfer = data.transfer;
  const pending = !!transfer && transfer.status !== "COMPLETED";
  const representative = data.managers.find((item) => item.id === data.representative_membership_id);
  const receiver = transfer ? data.managers.find((item) => item.id === transfer.to_membership_id) : null;
  const canAccept = transfer?.status === "AWAITING_RECIPIENT" && transfer.to_membership_id === membership.membershipId;
  const hasRecipient = data.managers.some((item) => item.id !== membership.membershipId);
  return <RepresentativeOnlySection title="Người đại diện" actions={<Button variant="secondary" size="compact" disabled={pending || !!data.closure || !hasRecipient} onClick={() => setOpen(true)}>Chuyển Người đại diện</Button>}>
    <p className="text-body-md">Người đại diện hiện tại: <strong className="font-semibold">{representative?.full_name ?? representative?.email ?? "Chưa có thông tin"}</strong>.</p>
    <p className="text-body-sm text-ink-muted">Chỉ chuyển cho một Quản lý tổ chức hiện có. Hai phía xác thực OTP bằng tài khoản của mình; người nhận chấp thuận hợp đồng dịch vụ BTC.</p>
    {!hasRecipient && can("representativeActions") && <p className="text-body-sm text-ink-subtle">Chưa có Quản lý tổ chức khác để nhận chuyển giao. Mời hoặc bổ sung Quản lý tổ chức từ trang Nhân sự trước.</p>}
    {data.closure && <p className="text-body-sm text-ink-subtle">Yêu cầu đóng tổ chức đang chờ xử lý; chưa thể chuyển Người đại diện.</p>}
    {transfer && <div className="flex flex-col gap-md bg-neutral p-lg">
      <div className="flex flex-wrap items-center gap-md"><h3 className="text-label-lg">Chuyển giao cho {receiver?.full_name ?? receiver?.email ?? "Quản lý tổ chức"}</h3><StatusTag tone={transfer.status === "COMPLETED" ? "positive" : "waiting"}>{transfer.status === "COMPLETED" ? "Đã hoàn tất" : transfer.status === "PENDING_APPROVAL" ? "Chờ duyệt pháp lý" : "Chờ người nhận xác nhận"}</StatusTag></div>
      <p className="text-body-sm">Người chuyển đã xác thực OTP lúc {formatTableDateTime(transfer.sender_confirmed_at)}.</p>
      {transfer.recipient_confirmed_at && <p className="text-body-sm">Người nhận đã xác thực OTP và chấp thuận hợp đồng phiên bản {transfer.accepted_contract_version} lúc {formatTableDateTime(transfer.recipient_confirmed_at)}.</p>}
      {pending && <p className="text-body-sm">Người đại diện hiện tại tiếp tục chịu trách nhiệm đến khi chuyển giao hoàn tất.{transfer.legal_change_request_id && " Chuyển giao chỉ hoàn tất sau khi yêu cầu pháp lý kèm theo được duyệt."}</p>}
      {canAccept ? <Button variant="secondary" size="compact" className="self-start" onClick={() => setOpen(true)}>Xem hợp đồng và nhận chuyển giao</Button> : transfer.status === "AWAITING_RECIPIENT" && <p className="text-body-sm text-ink-muted">Người nhận cần đăng nhập tài khoản của mình và mở Hồ sơ tổ chức để xác nhận.</p>}
    </div>}
    {open && <TransferDialog data={data} accepting={canAccept} onClose={() => setOpen(false)} onSuccess={async () => { await refresh(); setOpen(false); }} />}
  </RepresentativeOnlySection>;
}

function TransferDialog({ data, accepting, onClose, onSuccess }: { data: OrgProfileData; accepting: boolean; onClose: () => void; onSuccess: () => Promise<void> }) {
  const { membership } = useOrgWorkspace();
  const [target, setTarget] = useState("");
  const [changesLegal, setChangesLegal] = useState(!!data.change_request);
  const [accepted, setAccepted] = useState(false);
  const [action, setAction] = useState<ProfileSensitiveAction | null>(null);
  const [busy, setBusy] = useState(false);
  const contract = useQuery({ queryKey: ["organizer", "contract", "vi"], queryFn: ({ signal }) => fetchOrganizerContract("vi", signal), enabled: accepting, retry: false });
  const recipients = data.managers.filter((item) => item.id !== membership.membershipId && item.status === "ACTIVE" && item.role_code === "ORG_MANAGER");
  return <ProfileDialog title={accepting ? "Nhận chuyển giao Người đại diện" : "Chuyển Người đại diện"} onClose={onClose} pending={busy}>
    {action ? <ProfileOtp action={action} onBack={() => setAction(null)} onSuccess={onSuccess} onBusyChange={setBusy} /> : accepting ? <div className="flex flex-col gap-lg">
      <p className="text-body-sm">Sau khi xác thực OTP và chấp thuận hợp đồng, bạn nhận trách nhiệm về hồ sơ pháp lý, tài khoản nhận tiền và công nợ. Nếu có thay đổi pháp lý kèm theo, cần chờ duyệt trước khi hoàn tất.</p>
      {contract.isPending && <div role="status" aria-label="Đang tải hợp đồng"><SkeletonBlock className="h-4xl" /></div>}
      {contract.isError && <div className="flex flex-col gap-md"><p role="alert" className="text-body-sm text-danger">Không tải được hợp đồng. Vui lòng thử lại trước khi xác nhận.</p><Button variant="secondary" size="compact" onClick={() => void contract.refetch()}>Thử lại</Button></div>}
      {contract.data && <>
        <article aria-label="Hợp đồng dịch vụ BTC" className="flex flex-col gap-lg border border-border p-lg"><h3 className="text-label-lg">{contract.data.title} · Phiên bản {contract.data.version}</h3>{contract.data.sections.map((section) => <section key={section.heading}><h4 className="text-label-md">{section.heading}</h4><p className="mt-xs text-body-sm">{section.body}</p></section>)}</article>
        <label className="flex min-h-tap-min items-center gap-md text-body-md"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />Tôi chấp thuận hợp đồng dịch vụ BTC phiên bản {contract.data.version}.</label>
        <Button size="compact" disabled={!accepted} onClick={() => { if (data.transfer && contract.data) setAction({ type: "accept-transfer", transfer_id: data.transfer.id, contract_version: contract.data.version }); }}>Tiếp tục xác thực OTP người nhận</Button>
        {!accepted && <p className="text-body-sm text-ink-subtle">Đọc và chấp thuận hợp đồng để nhận chuyển giao.</p>}
      </>}
    </div> : <form className="flex flex-col gap-lg" onSubmit={(event) => { event.preventDefault(); if (target) setAction({ type: "transfer", target_id: target, includes_legal_change: changesLegal }); }}>
      <FieldShell label="Quản lý tổ chức nhận chuyển giao">{({ id }) => <select id={id} value={target} required className={CREATOR_INPUT} onChange={(event) => setTarget(event.target.value)}><option value="">Chọn người nhận</option>{recipients.map((item) => <option key={item.id} value={item.id}>{item.full_name ?? item.email} · {item.email}</option>)}</select>}</FieldShell>
      <label className="flex min-h-tap-min items-center gap-md text-body-sm"><input type="checkbox" checked={changesLegal} disabled={!!data.change_request} onChange={(event) => setChangesLegal(event.target.checked)} />Có thay đổi Người đại diện pháp luật hoặc tài khoản nhận tiền.</label>
      {changesLegal ? <p className="bg-info-surface p-lg text-body-sm">{data.change_request ? "Yêu cầu pháp lý đang chờ được gắn với chuyển giao này. Chỉ hoàn tất sau khi cả hai phía xác thực và yêu cầu pháp lý được duyệt." : "Gửi yêu cầu thay đổi pháp lý và tài khoản nhận tiền trước, rồi quay lại chuyển giao."}</p> : <p className="text-body-sm text-ink-muted">Thông tin pháp lý và tài khoản nhận tiền giữ nguyên. Người nhận xác nhận bằng OTP và chấp thuận hợp đồng từ tài khoản riêng.</p>}
      <Button type="submit" size="compact" disabled={!target || (changesLegal && !data.change_request)}>Tiếp tục xác thực OTP người chuyển</Button>
      {!target && <p className="text-body-sm text-ink-subtle">Chọn một Quản lý tổ chức hiện có để tiếp tục.</p>}
    </form>}
  </ProfileDialog>;
}
