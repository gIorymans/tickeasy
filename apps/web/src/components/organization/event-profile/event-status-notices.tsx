"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button-link";
import { orgEventPath } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { cn } from "@/lib/cn";
import type { OrgEvent } from "@/types/organization";
import { useReviewCopy } from "../event-creator/review-copy";
import { useOrgWorkspace } from "../org-workspace-context";
import { RefundRequestsSection } from "../event-operations/refund-requests-section";

/**
 * Status notices under the event header: a change waiting for review (`notice-review-pending`),
 * a rejection with the admin note verbatim (`notice-review-rejected`) and paused sales with who
 * paused and when (`notice-sale-paused`). Light blocks without a thick left border.
 */
export function EventStatusNotices({ event }: { event: OrgEvent }) {
  const t = useTranslations("EventProfile.notice");
  const review = useReviewCopy();
  const { can } = useOrgWorkspace();
  const { describeDate, formatTime, formatTableDateTime } = useOrgFormatters();
  const notices: ReactNode[] = [];
  if (event.state === "PENDING_APPROVAL") notices.push(<Notice key="initial-pending" tone="pending" title={review.pendingTitle}><p>{review.pendingBody}</p></Notice>);

  if (event.state === "REJECTED" && event.rejectionNote) {
    notices.push(
      <Notice key="rejected" tone="rejected" title={t("rejectedTitle")}>
        <AdminNote label={t("adminNote")} note={event.rejectionNote} />
      </Notice>,
    );
  }

  const change = event.changeRequest;
  if (change?.status === "PENDING") {
    notices.push(
      <Notice
        key="change-pending"
        tone="pending"
        title={t("changePendingTitle", { dateTime: formatTableDateTime(change.submittedAt) })}
      >
        <p>{t("changePendingBody")}</p>
        <p>{t("changeReason", { reason: change.reason })}</p>
      </Notice>,
    );
  }
  if (change?.status === "REJECTED") {
    notices.push(
      <Notice
        key="change-rejected"
        tone="rejected"
        title={t("changeRejectedTitle", { dateTime: formatTableDateTime(change.submittedAt) })}
      >
        <p>{t("changeRejectedBody")}</p>
        {change.reviewNote && <AdminNote label={t("adminNote")} note={change.reviewNote} />}
      </Notice>,
    );
  }

  if (event.state === "SALE_PAUSED" && event.pausedAt) {
    const values = { time: formatTime(event.pausedAt), date: describeDate(event.pausedAt).shortDate };
    notices.push(
      <Notice
        key="paused"
        tone="paused"
        title={
          event.pausedByName
            ? t("pausedTitle", { ...values, name: event.pausedByName })
            : t("pausedBySuspensionTitle", values)
        }
      >
        <p>{t("pausedBody")}</p>
      </Notice>,
    );
  }

  const removal = event.contentRemoval;
  if (removal) {
    const values = { time: formatTime(removal.removedAt), date: describeDate(removal.removedAt).shortDate };
    const fields = removal.fields.map((field) => (isContentField(field) ? t(`contentFields.${field}`) : field)).join(", ");
    notices.push(
      <Notice key="content-removed" tone="rejected" title={t("contentRemovedTitle", values)}>
        <p>{t("contentRemovedBody", { fields })}</p>
        <AdminNote label={t("adminNote")} note={removal.reason} />
        <p className="text-ink-muted">{t("contentRemovedHint")}</p>
        <ButtonLink href={orgEventPath(event.id, "info")} variant="secondary" size="compact" className="self-start">
          {t("contentRemovedAction")}
        </ButtonLink>
      </Notice>,
    );
  }

  // Refund requests exist only once the event was approved; the section hides itself when empty.
  const showRefunds = can("cancelEvents") && !["DRAFT", "PENDING_APPROVAL", "REJECTED"].includes(event.state);
  if (notices.length === 0 && !showRefunds) return null;
  return <Container width="workspace" className="flex flex-col gap-sm pt-lg">{notices}{showRefunds && <RefundRequestsSection eventId={event.id} />}</Container>;
}

const CONTENT_FIELDS = ["bannerUrl", "description", "rules", "faqs"] as const;
const isContentField = (field: string): field is (typeof CONTENT_FIELDS)[number] =>
  (CONTENT_FIELDS as readonly string[]).includes(field);

const NOTICE_TONE_CLASS = {
  pending: "bg-info-surface",
  rejected: "bg-danger-surface",
  paused: "bg-warning-surface",
} as const;

function Notice({
  tone,
  title,
  children,
}: {
  tone: keyof typeof NOTICE_TONE_CLASS;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-xs p-lg text-body-sm text-ink", NOTICE_TONE_CLASS[tone])}>
      <p className="text-label-lg">{title}</p>
      {children}
    </div>
  );
}

/** Admin note shown exactly as written, line breaks included. */
function AdminNote({ label, note }: { label: string; note: string }) {
  return (
    <div className="flex flex-col gap-xs">
      <p className="text-label-md">{label}</p>
      <p className="whitespace-pre-line break-words">{note}</p>
    </div>
  );
}
