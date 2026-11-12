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
import {
  useDecideOrganizerApplication,
  useOrganizerApplication,
  useSystemParameters,
} from "@/hooks/use-admin-review";
import { ORGANIZER_APPLICATION_TONE } from "@/lib/admin/status";
import { MOCK_CURRENT_ADMIN } from "@/mocks/admin-review.mock";
import type { OrganizerApplicationDetailDto } from "@/types/admin";

const REJECT_REASONS: ConfirmReasonOption[] = [
  { id: "taxCodeInvalid", label: "Mã số thuế không tồn tại hoặc ngừng hoạt động" },
  { id: "forgedDocument", label: "Giấy tờ có dấu hiệu giả" },
  { id: "riskCriteria", label: "Liên quan tổ chức bị khóa vì gian lận hoặc công nợ chưa thu hồi" },
  { id: "impersonation", label: "Có dấu hiệu mạo danh" },
  { id: "other", label: "Lý do khác (không thể khắc phục)" },
];

/**
 * Screen Duyệt hồ sơ ban tổ chức (TASK 05).
 * Left column: Legal info, contact, payout account, display info, documents viewer, contract acceptance, submission history, audit log.
 * Right column: 360px sticky decision panel with criteria checklist, claim/release, approve, request info (14-day deadline), reject dialog.
 */
export function OrganizerApplicationReviewPage({ id: propId }: { id?: string } = {}) {
  const params = useParams<{ id: string }>();
  const id = propId ?? params?.id ?? "";
  const t = useTranslations("AdminOrganizerApplicationReview");
  const applicationQuery = useOrganizerApplication(id);
  const parametersQuery = useSystemParameters();

  if (applicationQuery.isPending) {
    return (
      <AdminPage>
        <p role="status" className="text-admin-body-md text-admin-ink-muted">
          {t("loading")}
        </p>
      </AdminPage>
    );
  }

  if (applicationQuery.isError) {
    return (
      <AdminPage>
        <AdminNotice
          tone="danger"
          message={t("errorLoading")}
          action={
            <button
              type="button"
              onClick={() => void applicationQuery.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              Thử lại
            </button>
          }
        />
      </AdminPage>
    );
  }

  if (!applicationQuery.data) {
    return (
      <AdminPage>
        <AdminNotice
          tone="warning"
          message={t("errorNotFound")}
          action={
            <Link href="/admin/organizer-applications" className={adminButtonVariants({ variant: "secondary" })}>
              {t("backToQueue")}
            </Link>
          }
        />
      </AdminPage>
    );
  }

  return (
    <ApplicationReviewWorkspace
      key={applicationQuery.data.id}
      application={applicationQuery.data}
      dueSoonHours={parametersQuery.data?.slaDueSoonHours ?? 24}
      lastUpdatedAt={applicationQuery.dataUpdatedAt}
    />
  );
}

function ApplicationReviewWorkspace({
  application,
  dueSoonHours,
  lastUpdatedAt,
}: {
  application: OrganizerApplicationDetailDto;
  dueSoonHours: number;
  lastUpdatedAt: number;
}) {
  const t = useTranslations("AdminOrganizerApplicationReview");
  const tStatus = useTranslations("AdminStatus.organizerApplication");
  const decideMutation = useDecideOrganizerApplication();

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

  const isBusiness = application.org_type === "BUSINESS";

  const supplementGroups: SupplementGroup[] = [
    {
      id: "legal",
      label: "Pháp lý",
      fields: [
        { id: "legalName", label: t("fields.legalName") },
        { id: "taxCode", label: t("fields.taxCode") },
        { id: "representative", label: t("fields.representative") },
      ],
    },
    {
      id: "documents",
      label: "Giấy tờ",
      fields: [
        { id: "idFront", label: "CCCD mặt trước" },
        { id: "idBack", label: "CCCD mặt sau" },
        {
          id: "registration",
          label: isBusiness ? "Giấy chứng nhận đăng ký doanh nghiệp" : "Đăng ký hộ kinh doanh",
        },
      ],
    },
    {
      id: "contact",
      label: "Liên hệ",
      fields: [
        { id: "contactAddress", label: t("fields.address") },
        { id: "contactPhone", label: t("fields.phone") },
      ],
    },
    {
      id: "payout",
      label: "Nhận tiền",
      fields: [
        { id: "bank", label: t("fields.bank") },
        { id: "accountNo", label: t("fields.accountNumber") },
        { id: "holder", label: t("fields.accountHolder") },
      ],
    },
    {
      id: "display",
      label: "Hiển thị",
      fields: [
        { id: "displayName", label: t("fields.displayName") },
        { id: "logo", label: t("fields.logo") },
        { id: "description", label: t("fields.description") },
      ],
    },
  ];

  const fieldLabelMap = new Map(
    supplementGroups.flatMap((group) => group.fields).map((field) => [field.id, field.label]),
  );

  const handleClaim = async () => {
    await decideMutation.mutateAsync({
      id: application.id,
      decision: { kind: "claim" },
    });
    setNotice({ tone: "info", message: t("successClaimed") });
  };

  const handleRelease = async () => {
    await decideMutation.mutateAsync({
      id: application.id,
      decision: { kind: "release" },
    });
    setNotice({ tone: "info", message: t("successReleased") });
  };

  const handleApprove = async () => {
    await decideMutation.mutateAsync({
      id: application.id,
      decision: { kind: "approve" },
    });
    setNotice({ tone: "success", message: t("successApproved") });
  };

  const handleRequestInfo = async ({ fieldIds, note }: { fieldIds: string[]; note: string }) => {
    await decideMutation.mutateAsync({
      id: application.id,
      decision: {
        kind: "requestInfo",
        fields: fieldIds.map((fid) => fieldLabelMap.get(fid) ?? fid),
        note,
      },
    });
    setNotice({ tone: "info", message: t("successRequestedInfo") });
  };

  const handleReject = async ({ reasonId, note }: { reasonId: string; note: string }) => {
    const reasonLabel = REJECT_REASONS.find((item) => item.id === reasonId)?.label ?? reasonId;
    await decideMutation.mutateAsync({
      id: application.id,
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
      tone={ORGANIZER_APPLICATION_TONE[application.status]}
      label={tStatus(application.status)}
    />
  );

  const isOpen = application.status === "SUBMITTED" || application.status === "REVIEWING";
  const isMine = application.assignee?.account_id === MOCK_CURRENT_ADMIN.account_id;

  return (
    <AdminPage>
      {/* Back navigation link */}
      <div>
        <Link
          href="/admin/organizer-applications"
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
                <h1 className="text-admin-title-lg text-admin-ink">{application.legal_name}</h1>
                <div className="flex items-center gap-admin-xs">
                  {statusTag}
                  {application.submission_count > 1 && (
                    <span className="rounded-admin-sm bg-admin-warning-surface px-admin-xs py-0.5 text-admin-label-sm font-medium text-admin-warning">
                      {t("submissionRound", { count: application.submission_count })}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-admin-lg gap-y-admin-xs text-admin-body-sm text-admin-ink-muted">
                <span>
                  {t("submittedAtPrefix")}: <AdminDateTime value={application.submitted_at} />
                </span>
                {application.sla_due_at && (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{t("slaDuePrefix")}:</span>
                    <AdminSlaDue
                      dueAt={application.sla_due_at}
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

            {/* 1. Legal Information Section */}
            <section className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="text-admin-title-md text-admin-ink">{t("sections.legal")}</h2>
              <dl className="grid grid-cols-1 gap-x-admin-xl gap-y-admin-md text-admin-body-md md:grid-cols-[200px_minmax(0,1fr)]">
                <dt className="text-admin-ink-muted">{t("fields.legalName")}</dt>
                <dd className="font-medium text-admin-ink">{application.legal_name}</dd>

                <dt className="text-admin-ink-muted">{t("fields.orgType")}</dt>
                <dd className="text-admin-ink">
                  {isBusiness ? t("fields.orgTypeBusiness") : t("fields.orgTypeIndividual")}
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.taxCode")}</dt>
                <dd className="group/row text-admin-ink">
                  <AdminCode value={application.tax_code} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.representative")}</dt>
                <dd className="text-admin-ink">{application.representative_name}</dd>

                <dt className="text-admin-ink-muted">{t("fields.representativeId")}</dt>
                <dd className="group/row text-admin-ink">
                  <AdminCode value={application.representative_id_number ?? null} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.contractAcceptedAt")}</dt>
                <dd className="text-admin-ink">
                  <AdminDateTime value={application.submitted_at} />
                </dd>
              </dl>
            </section>

            {/* 2. Contact Information Section */}
            <section className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="text-admin-title-md text-admin-ink">{t("sections.contact")}</h2>
              <dl className="grid grid-cols-1 gap-x-admin-xl gap-y-admin-md text-admin-body-md md:grid-cols-[200px_minmax(0,1fr)]">
                <dt className="text-admin-ink-muted">{t("fields.address")}</dt>
                <dd className="text-admin-ink">{application.contact_address}</dd>

                <dt className="text-admin-ink-muted">{t("fields.email")}</dt>
                <dd className="break-all text-admin-ink">
                  <a href={`mailto:${application.contact_email}`} className="text-admin-info hover:underline">
                    {application.contact_email}
                  </a>
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.phone")}</dt>
                <dd className="flex flex-wrap items-center gap-admin-sm text-admin-ink">
                  <span className="font-mono">{application.contact_phone}</span>
                  {application.contact_phone_verified && (
                    <span className="inline-flex items-center gap-1 rounded-admin-sm bg-admin-success-surface px-admin-xs py-0.5 text-admin-label-sm font-medium text-admin-success">
                      <CheckCircle2 aria-hidden size={12} strokeWidth={2} />
                      {t("fields.phoneVerified")}
                    </span>
                  )}
                </dd>
              </dl>
            </section>

            {/* 3. Payout Account Section */}
            <section className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="text-admin-title-md text-admin-ink">{t("sections.payout")}</h2>
              <dl className="grid grid-cols-1 gap-x-admin-xl gap-y-admin-md text-admin-body-md md:grid-cols-[200px_minmax(0,1fr)]">
                <dt className="text-admin-ink-muted">{t("fields.bank")}</dt>
                <dd className="text-admin-ink">{application.bank_name}</dd>

                <dt className="text-admin-ink-muted">{t("fields.accountNumber")}</dt>
                <dd className="group/row text-admin-ink">
                  <AdminCode value={application.bank_account_number} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.accountHolder")}</dt>
                <dd className="font-semibold text-admin-ink">{application.bank_account_holder}</dd>
              </dl>
              <p className="border-t border-admin-border pt-admin-sm text-admin-body-sm text-admin-ink-muted">
                {t("fields.payoutRuleNote")}
              </p>
            </section>

            {/* 4. Display Information Section */}
            <section className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="text-admin-title-md text-admin-ink">{t("sections.display")}</h2>
              <div className="flex flex-col gap-admin-lg sm:flex-row sm:items-start">
                {/* Logo or placeholder box */}
                <div className="flex size-20 shrink-0 items-center justify-center rounded-admin-sm border border-admin-border-strong bg-admin-surface-sunken text-admin-title-md font-semibold text-admin-ink-muted">
                  {application.display_name.charAt(0).toUpperCase()}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-admin-xs">
                  <p className="text-admin-title-sm text-admin-ink">{application.display_name}</p>
                  <p className="whitespace-pre-line text-admin-body-md leading-relaxed text-admin-ink">
                    {application.description}
                  </p>
                </div>
              </div>
            </section>

            {/* 5. Legal Documents Section */}
            <section className="flex flex-col gap-admin-md">
              <h2 className="text-admin-title-md text-admin-ink">{t("sections.documents")}</h2>
              <AdminDocumentViewer recordType="ORGANIZER_APPLICATION" recordId={application.id} />
            </section>

            {/* 6. BTC Service Contract Acceptance Section */}
            <section className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="text-admin-title-md text-admin-ink">{t("sections.contract")}</h2>
              <dl className="grid grid-cols-1 gap-x-admin-xl gap-y-admin-md text-admin-body-md md:grid-cols-[200px_minmax(0,1fr)]">
                <dt className="text-admin-ink-muted">{t("fields.contractVersion")}</dt>
                <dd className="font-mono text-admin-ink">{application.contract_terms_version}</dd>

                <dt className="text-admin-ink-muted">{t("fields.contractAcceptedAt")}</dt>
                <dd className="text-admin-ink">
                  <AdminDateTime value={application.contract_accepted_at} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.contractAcceptedBy")}</dt>
                <dd className="break-all text-admin-ink">{application.contract_accepted_by}</dd>
              </dl>
              <p className="border-t border-admin-border pt-admin-sm text-admin-body-sm text-admin-ink-subtle">
                {t("fields.contractNote")}
              </p>
            </section>

            {/* 7. Submissions & Revisions History */}
            {application.submissions && application.submissions.length > 0 && (
              <section className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
                <h2 className="text-admin-title-md text-admin-ink">{t("sections.history")}</h2>
                <div className="flex flex-col divide-y divide-admin-border">
                  {application.submissions.map((sub) => (
                    <div key={sub.round} className="flex flex-col gap-admin-sm py-admin-md first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-admin-sm">
                        <div className="flex items-center gap-admin-sm">
                          <span className="text-admin-label-md text-admin-ink">
                            {t("history.roundTitle", { round: sub.round })}
                          </span>
                          <span className="rounded-admin-sm bg-admin-surface-sunken px-admin-xs py-0.5 text-admin-label-sm text-admin-ink-muted">
                            {sub.round === 1 ? t("history.firstSubmission") : t("history.resubmitted")}
                          </span>
                        </div>
                        <span className="text-admin-body-sm text-admin-ink-subtle">
                          <AdminDateTime value={sub.submitted_at} />
                        </span>
                      </div>

                      {sub.requested_fields && sub.requested_fields.length > 0 && (
                        <div className="mt-admin-xs flex flex-col gap-admin-xs rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-sm text-admin-body-sm">
                          <p className="text-admin-ink">
                            <span className="font-medium text-admin-ink-muted">
                              {t("history.requestedFields")}:{" "}
                            </span>
                            {sub.requested_fields.join(", ")}
                          </p>
                          {sub.note && (
                            <p className="text-admin-ink">
                              <span className="font-medium text-admin-ink-muted">
                                {t("history.adminNote")}:{" "}
                              </span>
                              {sub.note}
                            </p>
                          )}
                          {sub.reviewed_by && (
                            <p className="text-admin-ink-subtle">
                              <span>{t("history.reviewedBy")}: </span>
                              {sub.reviewed_by.name}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 8. Audit Log Section (Always at the bottom of detail page) */}
            <AdminAuditLog recordId={application.id} />
          </div>
        }
        panel={
          isOpen ? (
            <AdminDecisionPanel
              key={`${application.status}-${application.assignee?.account_id ?? "none"}`}
              status={statusTag}
              assignee={
                application.assignee && {
                  name: application.assignee.name,
                  isMe: isMine,
                }
              }
              criteria={criteria}
              supplementGroups={supplementGroups}
              rejection={{
                title: t("rejection.title", { name: application.legal_name }),
                consequences: [t("rejection.consequence1"), t("rejection.consequence2")],
                reasons: REJECT_REASONS,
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
                Hồ sơ đã có kết quả ({tStatus(application.status)}), không còn thao tác nào.
              </p>
            </aside>
          )
        }
      />
    </AdminPage>
  );
}
