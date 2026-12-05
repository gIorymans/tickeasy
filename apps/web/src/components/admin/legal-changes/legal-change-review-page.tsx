"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { AdminPage } from "@/components/admin/admin-page";
import { useRejectionReasonLabel, useSupplementFieldList } from "@/components/admin/ui/admin-application-labels";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminCode, AdminDateTime, AdminEmptyValue, AdminSlaDue } from "@/components/admin/ui/admin-cells";
import { AdminChangeDiff, type DiffField } from "@/components/admin/ui/admin-change-diff";
import type { ConfirmReasonOption } from "@/components/admin/ui/admin-confirm-dialog";
import {
  AdminDecisionPanel,
  AdminReviewLayout,
  type DecisionCriterion,
  type SupplementGroup,
} from "@/components/admin/ui/admin-decision-panel";
import { AdminDocumentViewer } from "@/components/admin/ui/admin-document-viewer";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useDecideLegalChange, useLegalChange } from "@/hooks/use-admin-review";
import { useCurrentPlatformStaff } from "@/hooks/use-admin-session";
import { DEFAULT_SLA_DUE_SOON_HOURS } from "@/lib/admin/sla";
import { LEGAL_CHANGE_TONE, LEGAL_CHANGE_TYPE_TONE } from "@/lib/admin/status";
import { isApiError } from "@/lib/api/api-error";
import type { LegalChangeDecision } from "@/services/admin-legal-change-service";
import type {
  LegalChangeDetail,
  LegalChangeSupplementField,
  LegalSnapshotDto,
  OrganizerApplicationRejectionReason,
} from "@/types/admin";
import { LEGAL_CHANGE_STALE_STATE_CODES, useLegalChangeErrorMessage } from "./use-legal-change-error-message";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

const REJECTION_REASONS: readonly OrganizerApplicationRejectionReason[] = [
  "TAX_CODE_INVALID",
  "FORGED_DOCUMENT",
  "RISK_CRITERIA",
  "IMPERSONATION",
  "OTHER",
];

/**
 * Supplement choices of the decision panel, by group. Each choice unlocks one or more Identity
 * fields: the representative picks a bank from a list, which sets both its code and its name.
 */
type SupplementGroupId = "legal" | "representative" | "documents" | "payout" | "explanation";

const SUPPLEMENT_CHOICES: {
  group: SupplementGroupId;
  choices: { id: string; fields: LegalChangeSupplementField[] }[];
}[] = [
  {
    group: "legal",
    choices: [
      { id: "legalName", fields: ["legalName"] },
      { id: "address", fields: ["address"] },
      { id: "cityCode", fields: ["cityCode"] },
    ],
  },
  {
    group: "representative",
    choices: [
      { id: "legalRepresentativeName", fields: ["legalRepresentativeName"] },
      { id: "idCardNumber", fields: ["idCardNumber"] },
    ],
  },
  {
    group: "documents",
    choices: [
      { id: "idCardFrontKey", fields: ["idCardFrontKey"] },
      { id: "idCardBackKey", fields: ["idCardBackKey"] },
      { id: "businessLicenseKey", fields: ["businessLicenseKey"] },
      { id: "supportingDocumentKeys", fields: ["supportingDocumentKeys"] },
    ],
  },
  {
    group: "payout",
    choices: [
      { id: "bank", fields: ["bankCode", "bankName"] },
      { id: "bankAccountNo", fields: ["bankAccountNo"] },
      { id: "bankAccountHolder", fields: ["bankAccountHolder"] },
    ],
  },
  {
    group: "explanation",
    choices: [{ id: "reason", fields: ["reason"] }],
  },
];

const FIELDS_BY_CHOICE = new Map(
  SUPPLEMENT_CHOICES.flatMap((group) => group.choices).map((choice) => [choice.id, choice.fields]),
);

/** Rows of the comparison, each tied to the Identity fields that make it count as changed. */
type DiffRowId = Exclude<keyof LegalSnapshotDto, "taxCode" | "bankCode">;

const DIFF_ROWS: { id: DiffRowId; fields: string[] }[] = [
  { id: "legalName", fields: ["legalName"] },
  { id: "address", fields: ["address"] },
  { id: "cityCode", fields: ["cityCode"] },
  { id: "legalRepresentativeName", fields: ["legalRepresentativeName"] },
  { id: "idCardNumber", fields: ["idCardNumber"] },
  { id: "bankName", fields: ["bankCode", "bankName"] },
  { id: "bankAccountNo", fields: ["bankAccountNo"] },
  { id: "bankAccountHolder", fields: ["bankAccountHolder"] },
];

/** Documents carried by the request whose new version is not shown in the comparison. */
const DOCUMENT_FIELDS = ["idCardFrontKey", "idCardBackKey", "businessLicenseKey"];

/**
 * Screen Duyệt thay đổi pháp lý và tài khoản nhận tiền (TASK 06), backed by Identity
 * `GET /api/v1/admin/organization-change-requests/{id}` and its review actions.
 * Left column: read-only tax code, data in effect next to the proposal, requester, reason, new
 * documents, latest decision, audit log. Right column: sticky decision panel.
 */
export function LegalChangeReviewPage({ id: propId }: { id?: string } = {}) {
  const describeLoadError = useAdminErrorMessage();
  const params = useParams<{ id: string }>();
  const id = propId ?? params?.id ?? "";
  const t = useTranslations("AdminLegalChangeReview");
  const changeQuery = useLegalChange(id);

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
          message={describeLoadError(changeQuery.error, t("errorLoading"))}
          action={
            <button
              type="button"
              onClick={() => void changeQuery.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("retry")}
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
      lastUpdatedAt={changeQuery.dataUpdatedAt}
    />
  );
}

function DetailList({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-1 gap-x-admin-xl gap-y-admin-md text-admin-body-md md:grid-cols-[200px_minmax(0,1fr)]">
      {children}
    </dl>
  );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
      <h2 className="text-admin-title-md text-admin-ink">{title}</h2>
      {children}
    </section>
  );
}

/** Text value or the shared empty marker, so missing data never collapses a row. */
function Value({ value }: { value: string | null | undefined }) {
  return value ? <>{value}</> : <AdminEmptyValue />;
}

function LegalChangeReviewWorkspace({
  legalChange,
  lastUpdatedAt,
}: {
  legalChange: LegalChangeDetail;
  lastUpdatedAt: number;
}) {
  const t = useTranslations("AdminLegalChangeReview");
  const tStatus = useTranslations("AdminStatus.legalChange");
  const tTypes = useTranslations("AdminLegalChanges.types");
  const tFields = useTranslations("AdminApplicationLabels.supplementFields");
  const fieldList = useSupplementFieldList();
  const reasonLabel = useRejectionReasonLabel();
  const errorMessage = useLegalChangeErrorMessage();
  const currentAdminId = useCurrentPlatformStaff()?.accountId ?? null;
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

  const supplementGroups: SupplementGroup[] = SUPPLEMENT_CHOICES.map(({ group, choices }) => ({
    id: group,
    label: t(`supplement.groups.${group}`),
    fields: choices.map((choice) => ({ id: choice.id, label: tFields(choice.fields[0]) })),
  }));

  const rejectionReasons: ConfirmReasonOption[] = REJECTION_REASONS.map((reason) => ({
    id: reason,
    label: reasonLabel(reason),
  }));

  /**
   * Sends a decision; a refusal is rethrown with a message the decision panel can show. When the
   * record changed under the admin, the refreshed data remounts the panel and its message would be
   * lost, so the reason also stays on the page.
   */
  const decide = async (decision: LegalChangeDecision) => {
    try {
      await decideMutation.mutateAsync({ id: legalChange.id, decision });
      setNotice(null);
    } catch (error) {
      const message = errorMessage(error);
      setNotice(
        isApiError(error) && LEGAL_CHANGE_STALE_STATE_CODES.has(error.code) ? { tone: "danger", message } : null,
      );
      throw new Error(message);
    }
  };

  const handleClaim = async () => {
    await decide({ kind: "claim" });
    setNotice({ tone: "info", message: t("successClaimed") });
  };

  const handleRelease = async () => {
    await decide({ kind: "release" });
    setNotice({ tone: "info", message: t("successReleased") });
  };

  const handleApprove = async () => {
    await decide({ kind: "approve" });
    setNotice({ tone: "success", message: t("successApproved") });
  };

  const handleRequestInfo = async ({ fieldIds, note }: { fieldIds: string[]; note: string }) => {
    const fields = [...new Set(fieldIds.flatMap((choiceId) => FIELDS_BY_CHOICE.get(choiceId) ?? []))];
    await decide({ kind: "requestInfo", fields, note: note.trim() });
    setNotice({ tone: "info", message: t("successRequestedInfo") });
  };

  const handleReject = async ({ reasonId, note }: { reasonId: string; note: string }) => {
    const reason = REJECTION_REASONS.find((item) => item === reasonId);
    if (!reason) throw new Error(errorMessage(null));
    await decide({ kind: "reject", reason, note: note.trim() });
    setNotice({ tone: "warning", message: t("successRejected") });
  };

  const statusTag = (
    <AdminStatusTag tone={LEGAL_CHANGE_TONE[legalChange.status]} label={tStatus(legalChange.status)} />
  );

  const isOpen = legalChange.status === "SUBMITTED" || legalChange.status === "REVIEWING";
  const isMine = currentAdminId !== null && legalChange.assignee?.accountId === currentAdminId;
  const requester = legalChange.requesterAccount;
  const organizationClosed = legalChange.organization.status === "CLOSED";
  const changed = new Set(legalChange.changedFields);
  const newDocuments = DOCUMENT_FIELDS.filter((field) => changed.has(field)) as LegalChangeSupplementField[];
  const hasLatestDecision = legalChange.lastReviewer !== null && legalChange.reviewedAt !== null;

  const diffFields: DiffField[] = DIFF_ROWS.map((row) => ({
    id: row.id,
    label: t(`fields.${row.id}`),
    current: { kind: "text", value: legalChange.current[row.id] },
    proposed: { kind: "text", value: legalChange.proposed[row.id] },
    changed: row.fields.some((field) => changed.has(field)),
  }));

  return (
    <AdminPage>
      <div>
        <Link
          href={ADMIN_ROUTES.legalChanges}
          className="inline-flex items-center gap-1.5 text-admin-body-sm text-admin-ink-muted transition-colors hover:text-admin-ink focus:outline-2 focus:outline-admin-info"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
          <span>{t("backToQueue")}</span>
        </Link>
      </div>

      <AdminReviewLayout
        content={
          <div className="flex flex-col gap-admin-xl">
            <header className="flex flex-col gap-admin-sm">
              <div className="flex flex-wrap items-center gap-admin-sm">
                <h1 className="min-w-0 break-words text-admin-title-lg text-admin-ink">{legalChange.legalName}</h1>
                <div className="flex items-center gap-admin-xs">
                  {statusTag}
                  <AdminStatusTag
                    tone={LEGAL_CHANGE_TYPE_TONE[legalChange.changeType]}
                    label={tTypes(legalChange.changeType)}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-admin-lg gap-y-admin-xs text-admin-body-sm text-admin-ink-muted">
                <span>
                  {t("submittedAtPrefix")}: <AdminDateTime value={legalChange.submittedAt} />
                </span>
                {legalChange.slaDueAt && (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{t("slaDuePrefix")}:</span>
                    <AdminSlaDue
                      dueAt={legalChange.slaDueAt}
                      dueSoonHours={DEFAULT_SLA_DUE_SOON_HOURS}
                      nowMs={lastUpdatedAt}
                    />
                  </span>
                )}
              </div>
            </header>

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
                    {t("dismiss")}
                  </button>
                }
              />
            )}

            {isOpen && requester && !requester.representative && (
              <AdminNotice tone="warning" message={t("warningNotRepresentative")} />
            )}
            {isOpen && organizationClosed && <AdminNotice tone="warning" message={t("warningOrganizationClosed")} />}

            <div className="flex flex-col gap-admin-xs rounded-admin-md border border-admin-border bg-admin-surface-sunken p-admin-md">
              <div className="flex flex-wrap items-center gap-admin-sm">
                <span className="text-admin-label-sm text-admin-ink-muted">{t("taxCodeReadOnly")}:</span>
                <span className="group/row">
                  <AdminCode value={legalChange.taxCode} />
                </span>
                <span className="rounded border border-admin-border bg-admin-surface px-admin-sm py-0.5 text-admin-label-xs font-semibold text-admin-ink-muted">
                  {t("taxCodeReadOnlyBadge")}
                </span>
              </div>
              <p className="text-admin-body-sm text-admin-ink-muted">{t("taxCodeReadOnlyNote")}</p>
            </div>

            {isOpen && <AdminNotice tone="info" message={t("noticeCurrentStillActive")} />}

            <section className="flex flex-col gap-admin-md">
              <h2 className="text-admin-title-md text-admin-ink">{t("diffSectionTitle")}</h2>
              <AdminChangeDiff fields={diffFields} caption={t("diffCaption")} />
              {newDocuments.length > 0 && (
                <p className="text-admin-body-sm text-admin-ink-muted">
                  {t("newDocumentsNote", { documents: fieldList(newDocuments) })}
                </p>
              )}
            </section>

            {requester && (
              <DetailSection title={t("requester.title")}>
                <DetailList>
                  <dt className="text-admin-ink-muted">{t("requester.name")}</dt>
                  <dd className="text-admin-ink">
                    <Value value={requester.fullName ?? requester.displayName} />
                  </dd>

                  <dt className="text-admin-ink-muted">{t("requester.email")}</dt>
                  <dd className="break-all text-admin-ink">{requester.email}</dd>

                  <dt className="text-admin-ink-muted">{t("requester.phone")}</dt>
                  <dd className="font-mono text-admin-ink">
                    <Value value={requester.phone} />
                  </dd>

                  <dt className="text-admin-ink-muted">{t("requester.role")}</dt>
                  <dd className="text-admin-ink">
                    {requester.representative ? t("requester.isRepresentative") : t("requester.notRepresentative")}
                  </dd>
                </DetailList>
              </DetailSection>
            )}

            <DetailSection title={t("reasonTitle")}>
              {legalChange.reason ? (
                <p className="whitespace-pre-line break-words rounded-admin-md bg-admin-surface-sunken p-admin-md text-admin-body-md leading-relaxed text-admin-ink">
                  {legalChange.reason}
                </p>
              ) : (
                <p className="text-admin-body-md text-admin-ink-muted">{t("reasonEmpty")}</p>
              )}
            </DetailSection>

            <section className="flex flex-col gap-admin-md">
              <h2 className="text-admin-title-md text-admin-ink">{t("documentsSectionTitle")}</h2>
              {legalChange.documentTypes.length > 0 ? (
                <AdminDocumentViewer recordType="ORGANIZATION_CHANGE_REQUEST" recordId={legalChange.id} />
              ) : (
                <p className="text-admin-body-md text-admin-ink-muted">{t("documentsEmpty")}</p>
              )}
            </section>

            {hasLatestDecision && (
              <DetailSection title={t("latestDecision.title")}>
                <DetailList>
                  <dt className="text-admin-ink-muted">{t("latestDecision.reviewer")}</dt>
                  <dd className="text-admin-ink">{legalChange.lastReviewer?.name}</dd>

                  <dt className="text-admin-ink-muted">{t("latestDecision.reviewedAt")}</dt>
                  <dd className="text-admin-ink">
                    <AdminDateTime value={legalChange.reviewedAt} />
                  </dd>

                  {legalChange.rejectionReason && (
                    <>
                      <dt className="text-admin-ink-muted">{t("latestDecision.rejectionReason")}</dt>
                      <dd className="text-admin-ink">{reasonLabel(legalChange.rejectionReason)}</dd>
                    </>
                  )}

                  {legalChange.supplementFields.length > 0 && (
                    <>
                      <dt className="text-admin-ink-muted">{t("latestDecision.requestedFields")}</dt>
                      <dd className="text-admin-ink">{fieldList(legalChange.supplementFields)}</dd>
                    </>
                  )}

                  {legalChange.supplementDeadlineAt && (
                    <>
                      <dt className="text-admin-ink-muted">{t("latestDecision.deadline")}</dt>
                      <dd className="text-admin-ink">
                        <AdminDateTime value={legalChange.supplementDeadlineAt} />
                      </dd>
                    </>
                  )}

                  {legalChange.note && (
                    <>
                      <dt className="text-admin-ink-muted">{t("latestDecision.note")}</dt>
                      <dd className="whitespace-pre-line break-words text-admin-ink">{legalChange.note}</dd>
                    </>
                  )}
                </DetailList>
              </DetailSection>
            )}

            <AdminAuditLog recordId={legalChange.id} subject="changeRequest" />
          </div>
        }
        panel={
          isOpen ? (
            <AdminDecisionPanel
              key={`${legalChange.status}-${legalChange.assignee?.accountId ?? "none"}`}
              status={statusTag}
              assignee={legalChange.assignee && { name: legalChange.assignee.name, isMe: isMine }}
              criteria={criteria}
              supplementGroups={supplementGroups}
              rejection={{
                title: t("rejection.title", { name: legalChange.legalName }),
                consequences: [t("rejection.consequence1"), t("rejection.consequence2")],
                reasons: rejectionReasons,
              }}
              onClaim={handleClaim}
              onRelease={handleRelease}
              onApprove={handleApprove}
              onRequestInfo={handleRequestInfo}
              onReject={handleReject}
            />
          ) : (
            <aside className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg xl:sticky xl:top-[calc(var(--spacing-admin-app-bar)+var(--spacing-admin-xl))]">
              <h2 className="text-admin-title-sm text-admin-ink">{t("closedPanel.title")}</h2>
              <div className="self-start">{statusTag}</div>
              <p className="text-admin-body-md text-admin-ink-muted">
                {legalChange.status === "NEEDS_INFO"
                  ? t("closedPanel.waitingSupplement")
                  : t("closedPanel.message", { status: tStatus(legalChange.status) })}
              </p>
            </aside>
          )
        }
      />
    </AdminPage>
  );
}
