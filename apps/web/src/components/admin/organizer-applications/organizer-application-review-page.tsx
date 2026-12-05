"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { AdminPage } from "@/components/admin/admin-page";
import { useRejectionReasonLabel, useSupplementFieldList } from "@/components/admin/ui/admin-application-labels";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminCode, AdminDateTime, AdminEmptyValue, AdminSlaDue } from "@/components/admin/ui/admin-cells";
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
import { useDecideOrganizerApplication, useOrganizerApplication } from "@/hooks/use-admin-review";
import { useCurrentPlatformStaff } from "@/hooks/use-admin-session";
import { DEFAULT_SLA_DUE_SOON_HOURS } from "@/lib/admin/sla";
import { isApiError } from "@/lib/api/api-error";
import { ORGANIZER_APPLICATION_TONE } from "@/lib/admin/status";
import type { OrganizerApplicationDecision } from "@/services/admin-organizer-application-service";
import type {
  OrganizerApplicationDetail,
  OrganizerApplicationRejectionReason,
  OrganizerApplicationSupplementField,
} from "@/types/admin";
import { useApplicationErrorMessage } from "./use-application-error-message";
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
 * fields: the applicant picks a bank from a list, which sets both its code and its name.
 */
type SupplementGroupId = "legal" | "documents" | "contact" | "payout" | "display";

const SUPPLEMENT_CHOICES: {
  group: SupplementGroupId;
  choices: { id: string; fields: OrganizerApplicationSupplementField[] }[];
}[] = [
  {
    group: "legal",
    choices: [
      { id: "legalName", fields: ["legalName"] },
      { id: "taxCode", fields: ["taxCode"] },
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
    ],
  },
  {
    group: "contact",
    choices: [
      { id: "address", fields: ["address"] },
      { id: "contactEmail", fields: ["contactEmail"] },
      { id: "contactPhone", fields: ["contactPhone"] },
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
    group: "display",
    choices: [
      { id: "displayName", fields: ["displayName"] },
      { id: "logoKey", fields: ["logoKey"] },
      { id: "description", fields: ["description"] },
    ],
  },
];

/** Refusals meaning someone else changed the record; the screen shows its new state right after. */
const STALE_STATE_CODES = new Set([
  "ADMIN_ORG_APP_ALREADY_CLAIMED",
  "ADMIN_ORG_APP_CLAIM_REQUIRED",
  "ADMIN_ORG_APP_INVALID_STATE",
  "ADMIN_ORG_APP_CONCURRENT_UPDATE",
]);

const FIELDS_BY_CHOICE = new Map(
  SUPPLEMENT_CHOICES.flatMap((group) => group.choices).map((choice) => [choice.id, choice.fields]),
);

/**
 * Screen Duyệt hồ sơ ban tổ chức (TASK 05), backed by Identity
 * `GET /api/v1/admin/organizer-applications/{id}` and its review actions.
 * Left column: legal, applicant, contact, payout, display, documents, contract, latest decision,
 * audit log. Right column: sticky decision panel (claim/release, approve, supplement, reject).
 */
export function OrganizerApplicationReviewPage({ id: propId }: { id?: string } = {}) {
  const describeLoadError = useAdminErrorMessage();
  const params = useParams<{ id: string }>();
  const id = propId ?? params?.id ?? "";
  const t = useTranslations("AdminOrganizerApplicationReview");
  const applicationQuery = useOrganizerApplication(id);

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
          message={describeLoadError(applicationQuery.error, t("errorLoading"))}
          action={
            <button
              type="button"
              onClick={() => void applicationQuery.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("retry")}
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
      lastUpdatedAt={applicationQuery.dataUpdatedAt}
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

/** An identifier shown in code style. */
function MaskedValue({ value }: { value: string | null }) {
  return value ? <span className="font-mono text-admin-ink">{value}</span> : <AdminEmptyValue />;
}

/** Text value or the shared empty marker, so missing data never collapses a row. */
function Value({ value }: { value: string | null | undefined }) {
  return value ? <>{value}</> : <AdminEmptyValue />;
}

function ApplicationReviewWorkspace({
  application,
  lastUpdatedAt,
}: {
  application: OrganizerApplicationDetail;
  lastUpdatedAt: number;
}) {
  const t = useTranslations("AdminOrganizerApplicationReview");
  const tStatus = useTranslations("AdminStatus.organizerApplication");
  const tFields = useTranslations("AdminApplicationLabels.supplementFields");
  const fieldList = useSupplementFieldList();
  const reasonLabel = useRejectionReasonLabel();
  const errorMessage = useApplicationErrorMessage();
  const currentAdminId = useCurrentPlatformStaff()?.accountId ?? null;
  const decideMutation = useDecideOrganizerApplication();

  const [notice, setNotice] = useState<{
    tone: "success" | "info" | "warning" | "danger";
    message: string;
  } | null>(null);

  const isBusiness = application.orgType === "BUSINESS";

  const criteria: DecisionCriterion[] = [
    { id: "complete", label: t("criteria.complete") },
    { id: "matches", label: t("criteria.matches") },
    { id: "bank", label: t("criteria.bank") },
    { id: "risk", label: t("criteria.risk") },
  ];

  const supplementGroups: SupplementGroup[] = SUPPLEMENT_CHOICES.map(({ group, choices }) => ({
    id: group,
    label: t(`supplementGroups.${group}`),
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
  const decide = async (decision: OrganizerApplicationDecision) => {
    try {
      await decideMutation.mutateAsync({ id: application.id, decision });
      setNotice(null);
    } catch (error) {
      const message = errorMessage(error);
      // Other refusals show in the panel; an earlier success notice would contradict them.
      setNotice(isApiError(error) && STALE_STATE_CODES.has(error.code) ? { tone: "danger", message } : null);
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
    <AdminStatusTag tone={ORGANIZER_APPLICATION_TONE[application.status]} label={tStatus(application.status)} />
  );

  const isOpen = application.status === "SUBMITTED" || application.status === "REVIEWING";
  const isMine = currentAdminId !== null && application.assignee?.accountId === currentAdminId;
  const hasLatestDecision = application.lastReviewer !== null && application.lastReviewedAt !== null;
  const applicant = application.applicant;

  return (
    <AdminPage>
      <div>
        <Link
          href="/admin/organizer-applications"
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
                <h1 className="min-w-0 break-words text-admin-title-lg text-admin-ink">{application.legalName}</h1>
                <div className="flex items-center gap-admin-xs">
                  {statusTag}
                  {application.isResubmission && (
                    <span className="rounded-admin-sm bg-admin-warning-surface px-admin-xs py-0.5 text-admin-label-sm font-medium text-admin-warning">
                      {t("resubmitted")}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-admin-lg gap-y-admin-xs text-admin-body-sm text-admin-ink-muted">
                <span>
                  {t("submittedAtPrefix")}: <AdminDateTime value={application.submittedAt} />
                </span>
                {application.slaDueAt && (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{t("slaDuePrefix")}:</span>
                    <AdminSlaDue
                      dueAt={application.slaDueAt}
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

            <DetailSection title={t("sections.legal")}>
              <DetailList>
                <dt className="text-admin-ink-muted">{t("fields.legalName")}</dt>
                <dd className="break-words font-medium text-admin-ink">{application.legalName}</dd>

                <dt className="text-admin-ink-muted">{t("fields.orgType")}</dt>
                <dd className="text-admin-ink">
                  {isBusiness ? t("fields.orgTypeBusiness") : t("fields.orgTypeIndividual")}
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.taxCode")}</dt>
                <dd className="group/row text-admin-ink">
                  <AdminCode value={application.taxCode} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.representative")}</dt>
                <dd className="text-admin-ink">
                  <Value value={application.legalRepresentativeName} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.representativeId")}</dt>
                <dd className="text-admin-ink">
                  <MaskedValue value={application.idCardNumber} />
                </dd>
              </DetailList>
            </DetailSection>

            {applicant && (
              <DetailSection title={t("applicant.title")}>
                <DetailList>
                  <dt className="text-admin-ink-muted">{t("applicant.email")}</dt>
                  <dd className="break-all text-admin-ink">{applicant.email}</dd>

                  <dt className="text-admin-ink-muted">{t("applicant.name")}</dt>
                  <dd className="text-admin-ink">
                    <Value value={applicant.fullName ?? applicant.displayName} />
                  </dd>

                  <dt className="text-admin-ink-muted">{t("applicant.phone")}</dt>
                  <dd className="font-mono text-admin-ink">
                    <Value value={applicant.phone} />
                  </dd>
                </DetailList>
              </DetailSection>
            )}

            <DetailSection title={t("sections.contact")}>
              <DetailList>
                <dt className="text-admin-ink-muted">{t("fields.address")}</dt>
                <dd className="break-words text-admin-ink">
                  <Value value={application.address} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.email")}</dt>
                <dd className="break-all text-admin-ink">
                  {application.contactEmail ? (
                    <a href={`mailto:${application.contactEmail}`} className="text-admin-info hover:underline">
                      {application.contactEmail}
                    </a>
                  ) : (
                    <AdminEmptyValue />
                  )}
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.phone")}</dt>
                <dd className="font-mono text-admin-ink">
                  <Value value={application.contactPhone} />
                </dd>
              </DetailList>
            </DetailSection>

            <DetailSection title={t("sections.payout")}>
              <DetailList>
                <dt className="text-admin-ink-muted">{t("fields.bank")}</dt>
                <dd className="text-admin-ink">
                  <Value value={application.bankName} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.accountNumber")}</dt>
                <dd className="text-admin-ink">
                  <MaskedValue value={application.bankAccountNo} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.accountHolder")}</dt>
                <dd className="break-words font-semibold text-admin-ink">
                  <Value value={application.bankAccountHolder} />
                </dd>
              </DetailList>
              <p className="border-t border-admin-border pt-admin-sm text-admin-body-sm text-admin-ink-muted">
                {t("fields.payoutRuleNote")}
              </p>
            </DetailSection>

            <DetailSection title={t("sections.display")}>
              <div className="flex flex-col gap-admin-lg sm:flex-row sm:items-start">
                <div className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-admin-sm border border-admin-border-strong bg-admin-surface-sunken text-admin-title-md font-semibold text-admin-ink-muted">
                  {application.logoUrl ? (
                    <Image
                      src={application.logoUrl}
                      alt={t("fields.logoAlt", { name: application.displayName ?? application.legalName })}
                      fill
                      sizes="80px"
                      unoptimized
                      className="object-cover"
                    />
                  ) : (
                    (application.displayName ?? application.legalName).charAt(0).toUpperCase()
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-admin-xs">
                  <p className="break-words text-admin-title-sm text-admin-ink">
                    <Value value={application.displayName} />
                  </p>
                  {application.description && (
                    <p className="whitespace-pre-line break-words text-admin-body-md leading-relaxed text-admin-ink">
                      {application.description}
                    </p>
                  )}
                </div>
              </div>
            </DetailSection>

            <section className="flex flex-col gap-admin-md">
              <h2 className="text-admin-title-md text-admin-ink">{t("sections.documents")}</h2>
              <AdminDocumentViewer recordType="ORGANIZER_APPLICATION" recordId={application.id} />
            </section>

            <DetailSection title={t("sections.contract")}>
              <DetailList>
                <dt className="text-admin-ink-muted">{t("fields.contractVersion")}</dt>
                <dd className="font-mono text-admin-ink">
                  <Value value={application.contractVersion} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.contractAcceptedAt")}</dt>
                <dd className="text-admin-ink">
                  <AdminDateTime value={application.contractAcceptedAt} />
                </dd>

                <dt className="text-admin-ink-muted">{t("fields.contractAcceptedBy")}</dt>
                <dd className="break-all text-admin-ink">
                  <Value value={applicant?.email} />
                </dd>
              </DetailList>
              <p className="border-t border-admin-border pt-admin-sm text-admin-body-sm text-admin-ink-subtle">
                {t("fields.contractNote")}
              </p>
            </DetailSection>

            {hasLatestDecision && (
              <DetailSection title={t("latestDecision.title")}>
                <DetailList>
                  <dt className="text-admin-ink-muted">{t("latestDecision.reviewer")}</dt>
                  <dd className="text-admin-ink">{application.lastReviewer?.name}</dd>

                  <dt className="text-admin-ink-muted">{t("latestDecision.reviewedAt")}</dt>
                  <dd className="text-admin-ink">
                    <AdminDateTime value={application.lastReviewedAt} />
                  </dd>

                  {application.rejectionReason && (
                    <>
                      <dt className="text-admin-ink-muted">{t("latestDecision.rejectionReason")}</dt>
                      <dd className="text-admin-ink">{reasonLabel(application.rejectionReason)}</dd>
                    </>
                  )}

                  {application.supplementFields.length > 0 && (
                    <>
                      <dt className="text-admin-ink-muted">{t("latestDecision.requestedFields")}</dt>
                      <dd className="text-admin-ink">{fieldList(application.supplementFields)}</dd>
                    </>
                  )}

                  {application.supplementDeadlineAt && (
                    <>
                      <dt className="text-admin-ink-muted">{t("latestDecision.deadline")}</dt>
                      <dd className="text-admin-ink">
                        <AdminDateTime value={application.supplementDeadlineAt} />
                      </dd>
                    </>
                  )}

                  {application.verificationNote && (
                    <>
                      <dt className="text-admin-ink-muted">{t("latestDecision.note")}</dt>
                      <dd className="whitespace-pre-line break-words text-admin-ink">
                        {application.verificationNote}
                      </dd>
                    </>
                  )}
                </DetailList>
              </DetailSection>
            )}

            <AdminAuditLog recordId={application.id} />
          </div>
        }
        panel={
          isOpen ? (
            <AdminDecisionPanel
              key={`${application.status}-${application.assignee?.accountId ?? "none"}`}
              status={statusTag}
              assignee={application.assignee && { name: application.assignee.name, isMe: isMine }}
              criteria={criteria}
              supplementGroups={supplementGroups}
              rejection={{
                title: t("rejection.title", { name: application.legalName }),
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
                {application.status === "NEEDS_INFO"
                  ? t("closedPanel.waitingSupplement")
                  : t("closedPanel.message", { status: tStatus(application.status) })}
              </p>
            </aside>
          )
        }
      />
    </AdminPage>
  );
}
