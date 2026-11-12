"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { AdminCode, AdminDateTime } from "@/components/admin/ui/admin-cells";
import { AdminChangeDiff, type DiffField } from "@/components/admin/ui/admin-change-diff";
import { AdminDecisionPanel, AdminReviewLayout } from "@/components/admin/ui/admin-decision-panel";
import { AdminDocumentViewer } from "@/components/admin/ui/admin-document-viewer";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { QUERY_KEYS } from "@/hooks/query-keys";
import { useOrganizerApplication } from "@/hooks/use-admin-review";
import { ORGANIZER_APPLICATION_TONE } from "@/lib/admin/status";
import { MOCK_CURRENT_ADMIN } from "@/mocks/admin-review.mock";
import { decideOrganizerApplication, type ApplicationDecision } from "@/services/admin-review-service";
import type { OrganizerApplicationRowDto, OrganizerApplicationStatus } from "@/types/admin";

// Dev tool, not a product screen: labels are Vietnamese only (TASK 05 owns the real review page).
const DEFAULT_ID = "0a02c3e1-7b2d-4f5a-9e8c-1d6b3f0a4002";

/** Approval criteria, word for word from business rule 3.2. */
const CRITERIA = [
  { id: "complete", label: "Đủ thông tin và giấy tờ; ảnh rõ nét, giấy tờ còn hạn." },
  {
    id: "matches",
    label: "Tên pháp lý, mã số thuế và người đại diện khớp giấy tờ và dữ liệu cơ quan thuế; mã số thuế đang hoạt động.",
  },
  {
    id: "bank",
    label:
      "Tên chủ tài khoản ngân hàng khớp tên pháp lý. Doanh nghiệp phải dùng tài khoản doanh nghiệp; cá nhân phải dùng tài khoản chính chủ.",
  },
  {
    id: "risk",
    label:
      "Kiểm tra thủ công không phát hiện liên quan tới tổ chức bị khóa vì gian lận hoặc công nợ chưa thu hồi, đồng thời không có dấu hiệu mạo danh.",
  },
];

/** Groups follow the application table of business rule 3.1. */
const SUPPLEMENT_GROUPS = [
  { id: "legal", label: "Pháp lý", fields: [{ id: "legalName", label: "Tên pháp lý" }, { id: "taxCode", label: "Mã số thuế" }] },
  {
    id: "documents",
    label: "Giấy tờ",
    fields: [
      { id: "idFront", label: "CCCD mặt trước" },
      { id: "idBack", label: "CCCD mặt sau" },
      { id: "license", label: "Đăng ký hộ kinh doanh" },
    ],
  },
  {
    id: "payout",
    label: "Nhận tiền",
    fields: [
      { id: "bank", label: "Ngân hàng" },
      { id: "accountNo", label: "Số tài khoản" },
      { id: "holder", label: "Tên chủ tài khoản" },
    ],
  },
  { id: "display", label: "Hiển thị", fields: [{ id: "displayName", label: "Tên hiển thị" }, { id: "logo", label: "Logo" }] },
];

/** Examples of non-fixable faults from business rule 3.4. */
const REJECT_REASONS = [
  { id: "taxCodeInvalid", label: "Mã số thuế không tồn tại hoặc ngừng hoạt động" },
  { id: "forgedDocument", label: "Giấy tờ có dấu hiệu giả" },
  { id: "riskCriteria", label: "Liên quan tổ chức bị khóa vì gian lận hoặc công nợ chưa thu hồi" },
  { id: "impersonation", label: "Có dấu hiệu mạo danh" },
];

const FIELD_LABEL = new Map(SUPPLEMENT_GROUPS.flatMap((group) => group.fields).map((field) => [field.id, field.label]));

/** A critical event change (business rule 1.1 of event management) with 12 fields. */
const EVENT_DIFF: DiffField[] = [
  { id: "name", label: "Tên sự kiện", current: { kind: "text", value: "Đêm nhạc Trịnh Công Sơn - Hát cho quê hương Việt Nam" }, proposed: { kind: "text", value: "Đêm nhạc Trịnh Công Sơn - Hát cho quê hương Việt Nam" } },
  { id: "venue", label: "Địa điểm", current: { kind: "text", value: "Nhà hát Thành phố, 7 Công trường Lam Sơn, Quận 1" }, proposed: { kind: "text", value: "Nhà hát Hòa Bình, 240 Đường 3 Tháng 2, Quận 10" } },
  { id: "session1", label: "Suất 1", current: { kind: "text", value: "25/10/2026 19:30" }, proposed: { kind: "text", value: "25/10/2026 19:30" } },
  { id: "session2", label: "Suất 2", current: { kind: "text", value: "26/10/2026 19:30" }, proposed: { kind: "text", value: "26/10/2026 20:00" } },
  { id: "session3", label: "Suất 3", current: { kind: "text", value: "01/11/2026 19:30" }, proposed: { kind: "text", value: null } },
  { id: "vipPrice", label: "Giá hạng VIP", current: { kind: "money", value: 1_500_000 }, proposed: { kind: "money", value: 1_800_000 } },
  { id: "standardPrice", label: "Giá hạng Thường", current: { kind: "money", value: 500_000 }, proposed: { kind: "money", value: 650_000 } },
  { id: "balconyPrice", label: "Giá hạng Ban công", current: { kind: "money", value: 350_000 }, proposed: { kind: "money", value: 350_000 } },
  { id: "vipQuantity", label: "Số lượng VIP", current: { kind: "quantity", value: 120 }, proposed: { kind: "quantity", value: 96 } },
  { id: "standardQuantity", label: "Số lượng Thường", current: { kind: "quantity", value: 860 }, proposed: { kind: "quantity", value: 860 } },
  { id: "newClass", label: "Hạng vé mới", current: { kind: "text", value: null }, proposed: { kind: "text", value: "Hạng Sát sân khấu, 1.250.000 ₫, 40 vé" } },
  { id: "refund", label: "Chính sách hoàn vé", current: { kind: "text", value: "Hoàn 80% đến 7 ngày trước suất diễn" }, proposed: { kind: "text", value: "Hoàn 50% đến 3 ngày trước suất diễn" } },
];

/** Review workspace built from the shared parts: documents, change diff, audit log and decision panel. */
export function ReviewDemo() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? DEFAULT_ID;
  const query = useOrganizerApplication(id);

  if (query.isPending) return <p role="status" className="text-admin-body-md text-admin-ink-muted">Đang tải hồ sơ...</p>;
  if (query.isError) {
    return (
      <AdminNotice
        tone="danger"
        message="Chưa tải được hồ sơ. Kiểm tra kết nối mạng rồi thử lại."
        action={
          <button type="button" onClick={() => void query.refetch()} className={adminButtonVariants({ variant: "secondary" })}>
            Thử lại
          </button>
        }
      />
    );
  }
  if (!query.data) return <p className="text-admin-body-md text-admin-ink-muted">Không tìm thấy hồ sơ mock với mã này.</p>;
  return <ReviewWorkspace key={query.data.id} application={query.data} />;
}

function ReviewWorkspace({ application }: { application: OrganizerApplicationRowDto }) {
  const tStatus = useTranslations("AdminStatus.organizerApplication");
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<OrganizerApplicationStatus>(application.status);
  const [assignee, setAssignee] = useState(application.assignee);

  const decide = async (decision: ApplicationDecision, next: { status: OrganizerApplicationStatus; mine: boolean | null }) => {
    await decideOrganizerApplication(application.id, decision);
    setStatus(next.status);
    if (next.mine !== null) setAssignee(next.mine ? MOCK_CURRENT_ADMIN : null);
    await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(application.id) });
  };

  const statusTag = <AdminStatusTag tone={ORGANIZER_APPLICATION_TONE[status]} label={tStatus(status)} />;
  const isOpen = status === "SUBMITTED" || status === "REVIEWING";

  return (
    <AdminReviewLayout
      content={
        <>
          <AdminPageHeader title={application.legal_name} description={`Lần nộp ${application.submission_count}`} />
          <section className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
            <h2 className="text-admin-title-md text-admin-ink">Thông tin pháp lý</h2>
            <dl className="grid grid-cols-1 gap-x-admin-xl gap-y-admin-md text-admin-body-md md:grid-cols-[auto_minmax(0,1fr)]">
              <dt className="text-admin-ink-muted">Loại</dt>
              <dd>{application.org_type === "BUSINESS" ? "Doanh nghiệp" : "Cá nhân / Hộ kinh doanh"}</dd>
              <dt className="text-admin-ink-muted">Mã số thuế</dt>
              <dd className="group/row">
                <AdminCode value={application.tax_code} />
              </dd>
              <dt className="text-admin-ink-muted">Ngày nộp</dt>
              <dd>
                <AdminDateTime value={application.submitted_at} />
              </dd>
              <dt className="text-admin-ink-muted">Email liên hệ</dt>
              <dd className="break-all">{application.contact_email}</dd>
            </dl>
          </section>
          <section className="flex flex-col gap-admin-md">
            <h2 className="text-admin-title-md text-admin-ink">Giấy tờ</h2>
            <AdminDocumentViewer recordType="ORGANIZER_APPLICATION" recordId={application.id} />
          </section>
          <section className="flex flex-col gap-admin-md">
            <h2 className="text-admin-title-md text-admin-ink">So sánh thay đổi quan trọng (mẫu sự kiện)</h2>
            <AdminNotice tone="info" message="Phiên bản đang hiển thị vẫn bán bình thường trong lúc chờ duyệt." />
            <AdminChangeDiff caption="Thay đổi quan trọng của sự kiện" fields={EVENT_DIFF} />
          </section>
          <AdminAuditLog recordId={application.id} />
        </>
      }
      panel={
        isOpen ? (
          <AdminDecisionPanel
            key={`${status}-${assignee?.account_id ?? "none"}`}
            status={statusTag}
            assignee={assignee && { name: assignee.name, isMe: assignee.account_id === MOCK_CURRENT_ADMIN.account_id }}
            criteria={CRITERIA}
            supplementGroups={SUPPLEMENT_GROUPS}
            rejection={{
              title: `Từ chối hồ sơ ${application.legal_name}?`,
              consequences: [
                "Hồ sơ chuyển sang Từ chối và người nộp nhận email kèm lý do.",
                "Người nộp có thể đăng ký lại bằng hồ sơ mới.",
              ],
              reasons: REJECT_REASONS,
            }}
            onClaim={() => decide({ kind: "claim" }, { status: "REVIEWING", mine: true })}
            onRelease={() => decide({ kind: "release" }, { status: "SUBMITTED", mine: false })}
            onApprove={() => decide({ kind: "approve" }, { status: "APPROVED", mine: null })}
            onRequestInfo={({ fieldIds, note }) =>
              decide(
                { kind: "requestInfo", fields: fieldIds.map((field) => FIELD_LABEL.get(field) ?? field), note },
                { status: "NEEDS_INFO", mine: null },
              )
            }
            onReject={({ reasonId, note }) =>
              decide(
                {
                  kind: "reject",
                  reasonLabel: REJECT_REASONS.find((reason) => reason.id === reasonId)?.label ?? reasonId,
                  note,
                },
                { status: "REJECTED", mine: null },
              )
            }
          />
        ) : (
          <aside className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg xl:sticky xl:top-[calc(var(--spacing-admin-app-bar)+var(--spacing-admin-xl))]">
            <h2 className="text-admin-title-sm text-admin-ink">Quyết định</h2>
            <div className="self-start">{statusTag}</div>
            <p className="text-admin-body-md text-admin-ink-muted">Hồ sơ đã có kết quả, không còn thao tác nào.</p>
          </aside>
        )
      }
    />
  );
}
