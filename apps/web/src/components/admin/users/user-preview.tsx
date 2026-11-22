"use client";

import { useTranslations } from "next-intl";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime, AdminEmptyValue } from "@/components/admin/ui/admin-cells";
import { DetailField, DetailFields } from "@/components/admin/ui/admin-detail-section";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useUser } from "@/hooks/use-admin-users";
import { ACCOUNT_TONE } from "@/lib/admin/status";
import type { UserRowDto } from "@/types/admin";
import { UserOrganization, UserSignInMethods } from "./user-cells";

/** Body of the quick-look drawer: list fields right away, counts and lock reason once loaded. */
export function UserPreview({ row }: { row: UserRowDto }) {
  const t = useTranslations("AdminUsers.drawer");
  const tStatus = useTranslations("AdminStatus.account");
  const { formatCount, formatDateTime } = useAdminFormatters();
  const query = useUser(row.id);
  const detail = query.data;
  const lastLock =
    detail?.status === "LOCKED"
      ? [...detail.status_history].reverse().find((change) => change.action === "LOCK")
      : undefined;

  return (
    <div className="flex flex-col gap-admin-lg">
      {lastLock && (
        <AdminNotice
          tone="danger"
          message={t("lockedSince", { date: formatDateTime(lastLock.occurred_at), reason: lastLock.reason })}
        />
      )}
      <DetailFields>
        <DetailField label={t("status")}>
          <AdminStatusTag tone={ACCOUNT_TONE[row.status]} label={tStatus(row.status)} />
        </DetailField>
        <DetailField label={t("email")}>{row.email}</DetailField>
        <DetailField label={t("signIn")}>
          <UserSignInMethods user={row} />
        </DetailField>
        <DetailField label={t("organization")}>
          <UserOrganization user={row} />
        </DetailField>
        <DetailField label={t("createdAt")}>
          <AdminDateTime value={row.created_at} />
        </DetailField>
      </DetailFields>
      {query.isPending && (
        <p role="status" className="text-admin-body-md text-admin-ink-muted">
          {t("loading")}
        </p>
      )}
      {query.isError && (
        <AdminNotice
          tone="danger"
          message={t("error")}
          action={
            <button
              type="button"
              onClick={() => void query.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("retry")}
            </button>
          }
        />
      )}
      {detail && (
        <DetailFields>
          <DetailField label={t("phone")}>{detail.phone ?? <AdminEmptyValue />}</DetailField>
          <DetailField label={t("orders")}>
            {detail.order_count === null ? <AdminEmptyValue /> : formatCount(detail.order_count)}
          </DetailField>
          <DetailField label={t("validTickets")}>
            {detail.valid_ticket_count === null ? <AdminEmptyValue /> : formatCount(detail.valid_ticket_count)}
          </DetailField>
        </DetailFields>
      )}
    </div>
  );
}
