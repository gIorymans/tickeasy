"use client";

import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminCode, AdminDateTime, AdminSlaDue } from "@/components/admin/ui/admin-cells";
import { AdminChangeDiff, type DiffField } from "@/components/admin/ui/admin-change-diff";
import {
  AdminDecisionPanel,
  AdminReviewLayout,
  type DecisionCriterion,
  type SupplementGroup,
} from "@/components/admin/ui/admin-decision-panel";
import type { ConfirmReasonOption } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminDocumentViewer } from "@/components/admin/ui/admin-document-viewer";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import {
  useDecideLegalChange,
  useLegalChange,
  useSystemParameters,
} from "@/hooks/use-admin-review";
import { LEGAL_CHANGE_TONE, LEGAL_CHANGE_TYPE_TONE } from "@/lib/admin/status";
import { MOCK_CURRENT_ADMIN } from "@/mocks/admin-review.mock";
import type { LegalChangeDetailDto } from "@/types/admin";

/**
 * Screen Duyệt thay đổi pháp lý và tài khoản nhận tiền (TASK 06).
 * Left column:
 *   - Read-only tax code note (business rule 3.5: Cannot change tax code).
 *   - Notice that previous info remains active during review.
 *   - Warning when organization has pending settlements (cannot mark as paid).
 *   - AdminChangeDiff side-by-side comparison with neon highlighter for changed fields.
 *   - OTP verification info & change reason.
 *   - New documents viewer (AdminDocumentViewer) with auto audit log entry.
 *   - Submission history & audit log.
 * Right column:
 *   - 360px sticky decision panel with 4 criteria checklist (business rule 3.2).
 *   - Actions: Claim, Release, Approve, Request info (14 days), Reject (reason catalog).
 *   - Read-only mode if claimed by another admin or already closed.
 */
export function LegalChangeReviewPage({ id: propId }: { id?: string } = {}) {
  const params = useParams<{ id: string }>();
  const id = propId ?? params?.id ?? "";
  const t = useTranslations("AdminLegalChangeReview");
  const changeQuery = useLegalChange(id);
  const parametersQuery = useSystemParameters();

  if (changeQuery.isPending) {
    return (
      <AdminPage>
        <p role="status" className="text-admin-body-md text-admin-ink-muted">
          {t("loading")}
        </p>
      </AdminPage>
    );
  }

  if (changeQuery.isError) {
    return (
      <AdminPage>
        <AdminNotice
          tone="danger"
          message={t("errorLoading")}
          action={
            <button
              type="button"
              onClick={() => void changeQuery.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              Thử lại
            </button>
          }
        />
      </AdminPage>
    );
  }

  if (!changeQuery.data) {
    return (
      <AdminPage>
        <AdminNotice
          tone="warning"
          message={t("errorNotFound")}
          action={
            <Link href={ADMIN_ROUTES.legalChanges} className={adminButtonVariants({ variant: "secondary" })}>
              {t("backToQueue")}
            </Link>
          }
        />
      </AdminPage>
    );
  }

  return (
    <LegalChangeReviewWorkspace
      key={changeQuery.data.id}
      legalChange={changeQuery.data}
      dueSoonHours={parametersQuery.data?.slaDueSoonHours ?? 24}
      lastUpdatedAt={changeQuery.dataUpdatedAt}
    />
  );
}

function LegalChangeReviewWorkspace({
  legalChange,
  dueSoonHours,
  lastUpdatedAt,
}: {
  legalChange: LegalChangeDetailDto;
  dueSoonHours: number;
  lastUpdatedAt: number;
}) {
  const t = useTranslations("AdminLegalChangeReview");
  const tStatus = useTranslations("AdminStatus.legalChange");
  const tTypes = useTranslations("AdminLegalChanges.types");
  const { formatDateTime } = useAdminFormatters();
  const decideMutation = useDecideLegalChange();

  const [notice, setNotice] = useState<{
    tone: "success" | "info" | "warning" | "danger";
    message: string;
  } | null>(null);

  const criteria: DecisionCriterion[] = [
    { id: "complete", label: t("criteria.complete") },
    { id: "matches", label: t("criteria.matches") },
    { id: "bank", label: t("criteria.bank") },
    { id: "risk", label: t("criteria.risk") },
  ];

  const supplementGroups: SupplementGroup[] = [
    {
      id: "legal",
      label: t("supplement.groups.legal"),
      fields: [
        { id: "legalName", label: t("supplement.fields.legalName") },
        { id: "representative", label: t("supplement.fields.representative") },
        { id: "address", label: t("supplement.fields.address") },
      ],
    },
    {
      id: "payout",
      label: t("supplement.groups.payout"),
      fields: [
        { id: "bankAccount", label: t("supplement.fields.bankAccount") },
        { id: "accountHolder", label: t("supplement.fields.accountHolder") },
      ],
    },
    {
      id: "documents",
      label: t("supplement.groups.documents"),
      fields: [
        { id: "documentLicense", label: t("supplement.fields.documentLicense") },
        { id: "documentId", label: t("supplement.fields.documentId") },
        { id: "documentBank", label: t("supplement.fields.documentBank") },
      ],
    },
  ];

  const fieldLabelMap = new Map(
    supplementGroups.flatMap((group) => group.fields).map((field) => [field.id, field.label]),
  );

  const rejectReasons: ConfirmReasonOption[] = [
    { id: "holderMismatch", label: t("rejection.reasons.holderMismatch") },
    { id: "invalidDocuments", label: t("rejection.reasons.invalidDocuments") },
    { id: "taxMismatch", label: t("rejection.reasons.taxMismatch") },
    { id: "riskImpersonation", label: t("rejection.reasons.riskImpersonation") },
    { id: "other", label: t("rejection.reasons.other") },
  ];

  const handleClaim = async () => {
    await decideMutation.mutateAsync({
      id: legalChange.id,
      decision: { kind: "claim" },
    });
    setNotice({ tone: "info", message: t("successClaimed") });
  };

  const handleRelease = async () => {
    await decideMutation.mutateAsync({
      id: legalChange.id,
      decision: { kind: "release" },
    });
    setNotice({ tone: "info", message: t("successReleased") });
  };

  const handleApprove = async () => {
    await decideMutation.mutateAsync({
      id: legalChange.id,
      decision: { kind: "approve" },
    });
    setNotice({ tone: "success", message: t("successApproved") });
  };

  const handleRequestInfo = async ({ fieldIds, note }: { fieldIds: string[]; note: string }) => {
    await decideMutation.mutateAsync({
      id: legalChange.id,
      decision: {
        kind: "requestInfo",
        fields: fieldIds.map((fid) => fieldLabelMap.get(fid) ?? fid),
        note,
      },
    });
    setNotice({ tone: "info", message: t("successRequestedInfo") });
  };

  const handleReject = async ({ reasonId, note }: { reasonId: string; note: string }) => {
    const reasonLabel = rejectReasons.find((item) => item.id === reasonId)?.label ?? reasonId;
    await decideMutation.mutateAsync({
      id: legalChange.id,
      decision: {
        kind: "reject",
        reasonLabel,
        note,
      },
    });
    setNotice({ tone: "warning", message: t("successRejected") });
  };

  const statusTag = (
    <AdminStatusTag
      tone={LEGAL_CHANGE_TONE[legalChange.status]}
      label={tStatus(legalChange.status)}
    />
  );

  const isOpen = legalChange.status === "SUBMITTED" || legalChange.status === "REVIEWING";
  const isMine = legalChange.assignee?.account_id === MOCK_CURRENT_ADMIN.account_id;

  // Comparison fields
  const diffFields: DiffField[] = [
    {
      id: "legalName",
      label: t("fields.legalName"),
      current: { kind: "text", value: legalChange.current_legal_name },
      proposed: { kind: "text", value: legalChange.proposed_legal_name },
    },
    {
      id: "contactAddress",
      label: t("fields.contactAddress"),
      current: { kind: "text", value: legalChange.current_contact_address },
      proposed: { kind: "text", value: legalChange.proposed_contact_address },
    },
    {
      id: "representativeName",
      label: t("fields.representativeName"),
      current: { kind: "text", value: legalChange.current_representative_name },
      proposed: { kind: "text", value: legalChange.proposed_representative_name },
    },
    {
      id: "representativeId",
      label: t("fields.representativeId"),
      current: { kind: "text", value: legalChange.current_representative_id_number ?? null },
      proposed: { kind: "text", value: legalChange.proposed_representative_id_number ?? null },
    },
    {
      id: "bankName",
      label: t("fields.bankName"),
      current: { kind: "text", value: legalChange.current_bank_name },
      proposed: { kind: "text", value: legalChange.proposed_bank_name },
    },
    {
      id: "bankAccountNumber",
      label: t("fields.bankAccountNumber"),
      current: { kind: "text", value: legalChange.current_bank_account_number },
      proposed: { kind: "text", value: legalChange.proposed_bank_account_number },
    },
    {
      id: "bankAccountHolder",
      label: t("fields.bankAccountHolder"),
      current: { kind: "text", value: legalChange.current_bank_account_holder },
      proposed: { kind: "text", value: legalChange.proposed_bank_account_holder },
    },
  ];

  return (
    <AdminPage>
      {/* Back navigation link */}
      <div>
        <Link
          href={ADMIN_ROUTES.legalChanges}
          className="inline-flex items-center gap-1.5 text-admin-body-sm text-admin-ink-muted transition-colors hover:text-admin-ink focus:outline-2 focus:outline-admin-info"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
          <span>{t("backToQueue")}</span>
        </Link>
      </div>

      {/* Main Review Layout */}
      <AdminReviewLayout
        content={
          <div className="flex flex-col gap-admin-xl">
            {/* Header */}
            <header className="flex flex-col gap-admin-sm">
              <div className="flex flex-wrap items-center gap-admin-sm">
                <h1 className="text-admin-title-lg text-admin-ink">{legalChange.legal_name}</h1>
                <div className="flex items-center gap-admin-xs">
                  {statusTag}
                  <AdminStatusTag
                    tone={LEGAL_CHANGE_TYPE_TONE[legalChange.change_type]}
                    label={tTypes(legalChange.change_type)}
                  />
                  {legalChange.submission_count > 1 && (
                    <span className="rounded-admin-sm bg-admin-warning-surface px-admin-xs py-0.5 text-admin-label-sm font-medium text-admin-warning">
                      {t("submissionRound", { count: legalChange.submission_count })}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-admin-lg gap-y-admin-xs text-admin-body-sm text-admin-ink-muted">
                <span>
                  {t("submittedAtPrefix")}: <AdminDateTime value={legalChange.submitted_at} />
                </span>
                {legalChange.sla_due_at && (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{t("slaDuePrefix")}:</span>
                    <AdminSlaDue
                      dueAt={legalChange.sla_due_at}
                      dueSoonHours={dueSoonHours}
                      nowMs={lastUpdatedAt}
                    />
                  </span>
                )}
              </div>
            </header>

            {/* Notification banner */}
            {notice && (
              <AdminNotice
                tone={notice.tone}
                message={notice.message}
                action={
                  <button
                    type="button"
                    onClick={() => setNotice(null)}
                    className="text-admin-body-sm text-admin-ink underline hover:no-underline"
                  >
                    Đóng
                  </button>
                }
              />
            )}

            {/* Read-only Tax Code Banner */}
            <div className="flex flex-col gap-admin-xs rounded-admin-md border border-admin-border bg-admin-surface-sunken p-admin-md">
              <div className="flex flex-wrap items-center gap-admin-sm">
                <span className="text-admin-label-sm text-admin-ink-muted">
                  {t("taxCodeReadOnly")}:
                </span>
                <AdminCode value={legalChange.tax_code} />
                <span className="rounded border border-admin-border bg-admin-surface px-admin-sm py-0.5 text-admin-label-xs font-semibold text-admin-ink-muted">
                  {t("taxCodeReadOnlyBadge")}
                </span>
              </div>
              <p className="text-admin-body-sm text-admin-ink-muted">
                {t("taxCodeReadOnlyNote")}
              </p>
            </div>

            {/* Pending Settlement Warning */}
            {legalChange.has_pending_settlement && (
              <AdminNotice
                tone="warning"
                message={t("warningPendingSettlement")}
              />
            )}

            {/* Info Notice: Previous info remains active */}
            <AdminNotice
              tone="info"
              message={t("noticeCurrentStillActive")}
            />

            {/* Side-by-side comparison (AdminChangeDiff) */}
            <section className="flex flex-col gap-admin-md">
              <div className="flex items-center justify-between border-b border-admin-border pb-admin-xs">
                <h2 className="text-admin-title-md font-semibold text-admin-ink">
                  {t("diffSectionTitle")}
                </h2>
              </div>
              <AdminChangeDiff
                fields={diffFields}
                caption={t("diffCaption")}
              />
            </section>

            {/* Reason & OTP Verification metadata */}
            <section className="flex flex-col gap-admin-sm rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h3 className="text-admin-title-sm font-semibold text-admin-ink">
                {t("reasonTitle")}
              </h3>
              <p className="rounded-admin-md bg-admin-surface-sunken p-admin-md text-admin-body-md text-admin-ink leading-relaxed">
                {legalChange.reason}
              </p>
              <div className="mt-1 flex items-center gap-admin-xs text-admin-body-sm text-admin-ink-muted">
                <CheckCircle2 className="size-4 text-admin-success shrink-0" aria-hidden />
                <span>
                  {t("otpVerified", {
                    channel: legalChange.otp_channel === "SMS" ? t("otpChannelSms") : t("otpChannelEmail"),
                    time: formatDateTime(legalChange.otp_verified_at),
                  })}
                </span>
              </div>
            </section>

            {/* New documents viewer */}
            <section className="flex flex-col gap-admin-md">
              <div className="border-b border-admin-border pb-admin-xs">
                <h2 className="text-admin-title-md font-semibold text-admin-ink">
                  {t("documentsSectionTitle")}
                </h2>
              </div>
              <AdminDocumentViewer recordType="ORGANIZATION_CHANGE_REQUEST" recordId={legalChange.id} />
            </section>

            {/* History of submissions / corrections */}
            {legalChange.submissions && legalChange.submissions.length > 0 && (
              <section className="flex flex-col gap-admin-md">
                <div className="border-b border-admin-border pb-admin-xs">
                  <h2 className="text-admin-title-md font-semibold text-admin-ink">
                    {t("historySectionTitle")}
                  </h2>
                </div>
                <div className="flex flex-col gap-admin-md">
                  {legalChange.submissions.map((sub) => (
                    <div
                      key={sub.round}
                      className="flex flex-col gap-admin-xs rounded-admin-md border border-admin-border bg-admin-surface p-admin-md text-admin-body-md"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-admin-xs">
                        <span className="font-semibold text-admin-ink">
                          {t("submissionRound", { count: sub.round })}
                        </span>
                        <span className="text-admin-body-sm text-admin-ink-muted">
                          <AdminDateTime value={sub.submitted_at} />
                        </span>
                      </div>

                      {sub.requested_fields && sub.requested_fields.length > 0 && (
                        <div className="mt-1 text-admin-body-sm text-admin-warning">
                          <span className="font-medium">Yêu cầu bổ sung: </span>
                          {sub.requested_fields.join(", ")}
                        </div>
                      )}

                      {sub.note && (
                        <div className="text-admin-body-sm text-admin-ink-muted">
                          <span className="font-medium text-admin-ink">Ghi chú: </span>
                          {sub.note}
                        </div>
                      )}

                      {sub.reviewed_by && (
                        <div className="text-[11px] text-admin-ink-muted">
                          Người yêu cầu: {sub.reviewed_by.name}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Audit log */}
            <section className="flex flex-col gap-admin-md">
              <div className="border-b border-admin-border pb-admin-xs">
                <h2 className="text-admin-title-md font-semibold text-admin-ink">
                  {t("auditLogSectionTitle")}
                </h2>
              </div>
              <AdminAuditLog recordId={legalChange.id} />
            </section>
          </div>
        }
        panel={
          isOpen ? (
            <AdminDecisionPanel
              key={`${legalChange.status}-${legalChange.assignee?.account_id ?? "none"}`}
              status={statusTag}
              assignee={
                legalChange.assignee && {
                  name: legalChange.assignee.name,
                  isMe: isMine,
                }
              }
              criteria={criteria}
              supplementGroups={supplementGroups}
              rejection={{
                title: t("rejection.title", { name: legalChange.legal_name }),
                consequences: [t("rejection.consequence1"), t("rejection.consequence2")],
                reasons: rejectReasons,
              }}
              onClaim={handleClaim}
              onRelease={handleRelease}
              onApprove={handleApprove}
              onRequestInfo={handleRequestInfo}
              onReject={handleReject}
            />
          ) : (
            <aside className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg xl:sticky xl:top-[calc(var(--spacing-admin-app-bar)+var(--spacing-admin-xl))]">
              <h2 className="text-admin-title-sm text-admin-ink">Quyết định</h2>
              <div className="self-start">{statusTag}</div>
              <p className="text-admin-body-md text-admin-ink-muted">
                Yêu cầu đã có kết quả ({tStatus(legalChange.status)}), không còn thao tác nào.
              </p>
            </aside>
          )
        }
      />
    </AdminPage>
  );
}
