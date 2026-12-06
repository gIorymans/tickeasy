"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { useAuditLog } from "@/hooks/use-admin-review";
import type { AuditEntry } from "@/types/admin";
import { AdminDateTime } from "./admin-cells";
import { useRejectionReasonLabel, useSupplementFieldList } from "./admin-application-labels";
import { useDocumentLabel } from "./admin-document-label";
import { adminButtonVariants } from "./admin-button-variants";
import { AdminNotice } from "./admin-notice";

/**
 * `audit-entry` list at the end of every detail page: time, who acted ("Hệ thống" for automatic
 * actions such as the D+3 settlement or an expired application), what and why; newest first.
 * @param recordId record whose log is shown
 * @param subject kind of record, which names the review actions ("hồ sơ" or "yêu cầu thay đổi")
 */
export function AdminAuditLog({
  recordId,
  subject = "application",
  entries: providedEntries,
}: {
  recordId: string;
  subject?: "application" | "changeRequest";
  /** Entries the page already holds (events: from the catalog approval record); skips the Identity call. */
  entries?: AuditEntry[];
}) {
  const t = useTranslations("AdminUi.audit");
  const actions = subject === "changeRequest" ? "changeRequestActions" : "actions";
  const documentLabel = useDocumentLabel();
  const fieldList = useSupplementFieldList();
  const reasonLabel = useRejectionReasonLabel();
  const describeAction = (entry: AuditEntry): string => {
    switch (entry.action) {
      case "DOCUMENT_VIEWED": {
        if (entry.documentIds.length === 0) return t("actions.DOCUMENT_VIEWED");
        const documents = entry.documentIds.map(documentLabel);
        return t("actions.DOCUMENT_VIEWED_WITH", { documents: documents.join(", ") });
      }
      case "SUPPLEMENT_REQUESTED":
        return entry.supplementFields.length === 0
          ? t("actions.SUPPLEMENT_REQUESTED")
          : t("actions.SUPPLEMENT_REQUESTED_WITH", { fields: fieldList(entry.supplementFields) });
      case "REJECTED":
        return entry.rejectionReason === null
          ? t(`${actions}.REJECTED`)
          : t(`${actions}.REJECTED_WITH`, { reason: reasonLabel(entry.rejectionReason) });
      case "CLAIMED":
      case "RELEASED":
      case "APPROVED":
        return t(`${actions}.${entry.action}`);
      case "ASSIGNED":
      case "EXPIRED":
      case "ACCOUNT_LOCKED":
      case "ACCOUNT_UNLOCKED":
      case "ORGANIZATION_SUSPENDED":
      case "ORGANIZATION_REACTIVATED":
      case "REPRESENTATIVE_REASSIGNED":
      case "CONTENT_REMOVED":
        return t(`actions.${entry.action}`);
      default:
        // Actions added to Identity later still show, by their code.
        return entry.action;
    }
  };
  const titleId = useId();
  const fetched = useAuditLog(recordId, providedEntries === undefined);
  const query = providedEntries
    ? { isPending: false, isError: false, isSuccess: true, refetch: () => undefined, data: providedEntries }
    : fetched;
  // Identity already returns the log newest first.
  const entries = query.data ?? [];

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-admin-md">
      <h2 id={titleId} className="text-admin-title-md text-admin-ink">
        {t("title")}
      </h2>
      <div className="rounded-admin-md border border-admin-border bg-admin-surface">
        {query.isPending && (
          <div role="status" className="flex flex-col gap-admin-sm p-admin-md">
            <span className="sr-only">{t("loading")}</span>
            {Array.from({ length: 3 }, (_, index) => (
              <span key={index} aria-hidden className="block h-admin-xl rounded-admin-sm bg-admin-table-header" />
            ))}
          </div>
        )}
        {query.isError && (
          <div className="p-admin-md">
            <AdminNotice
              tone="danger"
              message={t("failed")}
              action={
                <button type="button" onClick={() => void query.refetch()} className={adminButtonVariants({ variant: "secondary" })}>
                  {t("retry")}
                </button>
              }
            />
          </div>
        )}
        {query.isSuccess && entries.length === 0 && (
          <p className="p-admin-md text-admin-body-md text-admin-ink-muted">{t("empty")}</p>
        )}
        {entries.length > 0 && (
          <ol>
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="grid gap-x-admin-lg gap-y-admin-xs border-b border-admin-border p-admin-md text-admin-body-sm last:border-b-0 md:grid-cols-[auto_minmax(0,var(--spacing-admin-sidebar))_minmax(0,1fr)]"
              >
                <span className="text-admin-ink-subtle">
                  <AdminDateTime value={entry.occurredAt} />
                </span>
                <span className="break-words text-admin-ink-muted">{entry.actorName ?? t("system")}</span>
                <div className="flex min-w-0 flex-col gap-admin-xs">
                  <span className="break-words text-admin-ink">{describeAction(entry)}</span>
                  {entry.note && <span className="break-words text-admin-ink-muted">{entry.note}</span>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
