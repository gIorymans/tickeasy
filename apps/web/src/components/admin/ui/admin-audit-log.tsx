"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { useAuditLog } from "@/hooks/use-admin-review";
import { AdminDateTime } from "./admin-cells";
import { adminButtonVariants } from "./admin-button-variants";
import { AdminNotice } from "./admin-notice";

/**
 * `audit-entry` list at the end of every detail page: time, who acted ("Hệ thống" for automatic
 * actions such as the D+3 settlement or an expired application), what and why; newest first.
 * @param recordId record whose log is shown
 */
export function AdminAuditLog({ recordId }: { recordId: string }) {
  const t = useTranslations("AdminUi.audit");
  const titleId = useId();
  const query = useAuditLog(recordId);
  const entries = query.data
    ? [...query.data].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    : [];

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
                  <AdminDateTime value={entry.occurred_at} />
                </span>
                <span className="break-words text-admin-ink-muted">{entry.actor?.name ?? t("system")}</span>
                <div className="flex min-w-0 flex-col gap-admin-xs">
                  <span className="break-words text-admin-ink">{entry.action}</span>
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
