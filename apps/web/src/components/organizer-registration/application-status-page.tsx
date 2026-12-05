"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { InlineError } from "@/components/feedback/inline-error";
import { Container } from "@/components/layout/container";
import { SkeletonBlock } from "@/components/organization/ui/skeleton-block";
import { StatusTag } from "@/components/organization/ui/status-tag";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";
import { ROUTES } from "@/config/routes";
import { QUERY_KEYS } from "@/hooks/query-keys";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useBanks, useOrganizerApplication, useStartNewApplication } from "@/hooks/use-organizer-application";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { APPLICATION_STATUS_TONE, daysUntil } from "@/lib/organizer/application-status";
import { canReapply, isApplicationInReview } from "@/lib/organizer/application-form";
import type { OrganizerApplication } from "@/types/organizer-application";

/** Status of the organizer application (rule 3.3): what happens next and what the applicant can do. */
export function ApplicationStatusPage() {
  const t = useTranslations("OrganizerRegistration");
  const router = useRouter();
  const application = useOrganizerApplication();

  // Nothing submitted yet: the form is the only useful page.
  useEffect(() => {
    if (application.isSuccess && application.data === null) router.replace(ROUTES.organizerRegistration);
  }, [application.isSuccess, application.data, router]);

  return (
    <Container className="py-2xl">
      <div className="flex max-w-reading-max flex-col gap-xl">
        <h1 className="text-headline-lg text-ink">{t("status.title")}</h1>
        {application.isError ? (
          <InlineError
            message={t("loadFailed")}
            action={
              <Button variant="secondary" size="compact" onClick={() => void application.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        ) : application.data ? (
          <ApplicationStatusDetails application={application.data} />
        ) : (
          <div role="status" aria-label={t("loading")} className="flex flex-col gap-md">
            <SkeletonBlock className="h-xl w-1/4" />
            <SkeletonBlock className="h-[160px] rounded-none" />
          </div>
        )}
      </div>
    </Container>
  );
}

function ApplicationStatusDetails({ application }: { application: OrganizerApplication }) {
  const t = useTranslations("OrganizerRegistration");
  const { describeDate, formatTableDateTime } = useOrgFormatters();
  const { status } = application;

  return (
    <>
      <section className="flex flex-col gap-md bg-surface p-lg md:p-xl">
        <div className="flex flex-wrap items-center gap-md">
          <StatusTag tone={APPLICATION_STATUS_TONE[status]}>{t(`status.state.${status}`)}</StatusTag>
          {application.submittedAt && (
            <p className="text-body-sm text-ink-subtle tabular-nums">
              {t("status.submittedAt", { time: formatTableDateTime(application.submittedAt) })}
            </p>
          )}
        </div>
        <p className="text-body-md text-ink">{t(`status.explain.${status}`)}</p>

        {isApplicationInReview(status) && application.reviewDueAt && (
          <p className="text-body-md text-ink tabular-nums">
            {t("status.reviewDue", { date: describeDate(application.reviewDueAt).shortDate })}
          </p>
        )}

        {status === "NEEDS_INFO" && <CorrectionRequests application={application} />}

        {status === "REJECTED" && application.rejection && (
          <dl className="flex flex-col gap-sm bg-danger-surface p-md text-body-sm text-ink">
            <div className="flex flex-col gap-xs">
              <dt className="text-label-md">{t("status.rejectionReason")}</dt>
              <dd>
                {application.rejection.reason
                  ? t(`status.rejectionReasons.${application.rejection.reason}`)
                  : t("status.rejectionReasonUnknown")}
              </dd>
            </div>
            {application.rejection.note && (
              <div className="flex flex-col gap-xs">
                <dt className="text-label-md">{t("status.adminNote")}</dt>
                <dd className="break-words whitespace-pre-line">{application.rejection.note}</dd>
              </div>
            )}
          </dl>
        )}

        <StatusAction application={application} />
      </section>

      <ApplicationSummary application={application} />
    </>
  );
}

function CorrectionRequests({ application }: { application: OrganizerApplication }) {
  const t = useTranslations("OrganizerRegistration");
  const { describeDate } = useOrgFormatters();
  const dueAt = application.correctionDueAt;
  // Identity keeps one note per supplement request; show it once instead of under every field.
  const notes = new Set(application.requestedCorrections.map((item) => item.note));
  const sharedNote = notes.size === 1 ? [...notes][0] : null;

  return (
    <div className="flex flex-col gap-md">
      {dueAt && (
        <p className="text-body-md text-ink tabular-nums">
          {t("status.correctionDue", {
            date: describeDate(dueAt).shortDate,
            days: Math.max(daysUntil(dueAt), 0),
          })}
        </p>
      )}
      <h2 className="text-headline-sm text-ink">
        {t("status.correctionTitle", { count: application.requestedCorrections.length })}
      </h2>
      {sharedNote && <p className="text-body-md break-words whitespace-pre-line text-ink">{sharedNote}</p>}
      <ul className="flex flex-col">
        {application.requestedCorrections.map((item) => (
          <li key={item.field} className="flex flex-col gap-xs border-b border-border py-md last:border-b-0">
            <p className="text-label-md text-ink">{t(`fields.${item.field}`)}</p>
            {!sharedNote && item.note && (
              <p className="text-body-sm break-words whitespace-pre-line text-ink">{item.note}</p>
            )}
          </li>
        ))}
      </ul>
      <p className="text-body-sm text-ink-subtle">{t("status.otherFieldsLocked")}</p>
    </div>
  );
}

/** The one next step for the status; none while the admin is working on it. */
function StatusAction({ application }: { application: OrganizerApplication }) {
  const t = useTranslations("OrganizerRegistration");
  const router = useRouter();
  const queryClient = useQueryClient();
  const apiMessage = useApiErrorMessage();
  const startNew = useStartNewApplication();

  switch (application.status) {
    case "DRAFT":
      return (
        <ButtonLink href={ROUTES.organizerRegistration} size="compact" className="self-start">
          {t("status.continueDraft")}
        </ButtonLink>
      );
    case "NEEDS_INFO":
      return (
        <ButtonLink href={ROUTES.organizerRegistration} size="compact" className="self-start">
          {t("status.startCorrection")}
        </ButtonLink>
      );
    case "APPROVED":
      return (
        <Button
          size="compact"
          className="self-start"
          // The membership was cached as "none" while applying; read it again before entering.
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.org }).then(() => router.push(ORG_ROUTES.root));
          }}
        >
          {t("status.openWorkspace")}
        </Button>
      );
    default:
      if (!canReapply(application.status)) return null;
      return (
        <div className="flex flex-col items-start gap-sm">
          <Button
            size="compact"
            disabled={startNew.isPending}
            onClick={() => startNew.mutate(undefined, { onSuccess: () => router.push(ROUTES.organizerRegistration) })}
          >
            {startNew.isPending ? t("reapply.pending") : t("reapply.action")}
          </Button>
          {startNew.isError && (
            <p role="alert" className="text-body-sm text-danger">
              {apiMessage(startNew.error) ?? t("reapply.failed")}
            </p>
          )}
        </div>
      );
  }
}

interface SummaryRow {
  label: string;
  value: string;
  /** Tax code, ID and account numbers: shown in code style. */
  isCode?: boolean;
  /** Free text that may span several lines. */
  isLong?: boolean;
}

/**
 * Everything the applicant submitted, read-only and grouped like the steps of the form, so they can
 * check what the admin is reviewing. The ID card and bank account numbers stay masked, and documents
 * are listed by name: the gateway gives the applicant no way to read an uploaded file back.
 */
function ApplicationSummary({ application }: { application: OrganizerApplication }) {
  const t = useTranslations("OrganizerRegistration");
  const banks = useBanks();
  const { form } = application;
  const bankName = banks.data?.find((bank) => bank.code === form.bankCode)?.name ?? form.bankCode;
  const certificate = form.orgType === "BUSINESS" ? form.businessLicense : form.householdLicense;
  const certificateLabel = form.orgType === "BUSINESS" ? t("fields.businessLicense") : t("fields.householdLicense");

  const groups: { title: string; rows: SummaryRow[] }[] = [
    {
      title: t("steps.legal"),
      rows: [
        { label: t("fields.orgType"), value: t(`orgType.${form.orgType}.label`) },
        { label: t("fields.legalName"), value: form.legalName },
        { label: t("fields.taxCode"), value: form.taxCode, isCode: true },
        { label: certificateLabel, value: certificate?.fileName ?? "" },
      ],
    },
    {
      title: t("steps.representative"),
      rows: [
        { label: t("fields.representativeName"), value: form.representativeName },
        { label: t("fields.representativeIdNumber"), value: form.representativeIdNumber, isCode: true },
        { label: t("fields.idCardFront"), value: form.idCardFront?.fileName ?? "" },
        { label: t("fields.idCardBack"), value: form.idCardBack?.fileName ?? "" },
        { label: t("fields.address"), value: form.address },
        { label: t("fields.cityCode"), value: form.cityCode },
        { label: t("fields.contactEmail"), value: form.contactEmail },
        { label: t("fields.phone"), value: form.phone, isCode: true },
      ],
    },
    {
      title: t("steps.payout"),
      rows: [
        { label: t("fields.bankCode"), value: bankName },
        { label: t("fields.bankAccountNumber"), value: form.bankAccountNumber, isCode: true },
        { label: t("fields.bankAccountHolder"), value: form.bankAccountHolder },
      ],
    },
    {
      title: t("steps.display"),
      rows: [
        { label: t("fields.displayName"), value: form.displayName },
        { label: t("fields.logo"), value: form.logo?.fileName ?? "" },
        { label: t("fields.description"), value: form.description, isLong: true },
      ],
    },
    {
      title: t("steps.contract"),
      rows: [
        {
          label: t("fields.acceptedContractVersion"),
          value: form.acceptedContractVersion ? t("status.contractAccepted", { version: form.acceptedContractVersion }) : "",
        },
      ],
    },
  ];

  return (
    <section className="flex flex-col gap-lg bg-surface p-lg md:p-xl">
      <div className="flex flex-col gap-xs">
        <h2 className="text-headline-sm text-ink">{t("status.summaryTitle")}</h2>
        <p className="text-body-sm text-ink-subtle">{t("status.summaryReadOnly")}</p>
      </div>
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-xs">
          <h3 className="text-label-lg text-ink">{group.title}</h3>
          <dl className="flex flex-col">
            {group.rows.map((row) => (
              <div
                key={row.label}
                className="flex flex-col gap-xs border-b border-border py-sm last:border-b-0 md:flex-row md:gap-lg"
              >
                <dt className="text-body-sm text-ink-muted md:w-[200px] md:shrink-0">{row.label}</dt>
                <dd
                  className={cn(
                    "min-w-0",
                    row.isCode ? "font-mono text-code-md break-all text-ink" : "text-body-md break-words text-ink",
                    row.isLong && "whitespace-pre-line",
                    !row.value && "text-ink-subtle",
                  )}
                >
                  {row.value || t("status.notProvided")}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}
