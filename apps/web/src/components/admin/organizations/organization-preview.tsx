"use client";

import { useTranslations } from "next-intl";
import { AdminCode, AdminEmptyValue, AdminMoney } from "@/components/admin/ui/admin-cells";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useOrganization } from "@/hooks/use-admin-organizations";
import { ORGANIZATION_TONE } from "@/lib/admin/status";
import type { OrganizationRowDto } from "@/types/admin";
import { DetailField, DetailFields } from "@/components/admin/ui/admin-detail-section";

/**
 * Body of the quick-look drawer: list figures right away, then contact, members and the current
 * suspension reason once the full record has loaded.
 */
export function OrganizationPreview({ row }: { row: OrganizationRowDto }) {
  const t = useTranslations("AdminOrganizations");
  const tDrawer = useTranslations("AdminOrganizations.drawer");
  const tStatus = useTranslations("AdminStatus.organization");
  const { formatFeeRate, formatDateTime } = useAdminFormatters();
  const query = useOrganization(row.id);
  const detail = query.data;
  const lastSuspension =
    detail?.status === "SUSPENDED"
      ? [...detail.status_history].reverse().find((change) => change.action === "SUSPEND")
      : undefined;

  return (
    <div className="flex flex-col gap-admin-lg">
      {lastSuspension && (
        <AdminNotice
          tone="danger"
          message={tDrawer("suspendedSince", {
            date: formatDateTime(lastSuspension.occurred_at),
            reason: lastSuspension.reason,
          })}
        />
      )}
      <DetailFields>
        <DetailField label={tDrawer("status")}>
          <AdminStatusTag tone={ORGANIZATION_TONE[row.status]} label={tStatus(row.status)} />
        </DetailField>
        <DetailField label={tDrawer("displayName")}>{row.display_name}</DetailField>
        <DetailField label={tDrawer("orgType")}>{t(`orgType.${row.org_type}`)}</DetailField>
        <DetailField label={tDrawer("taxCode")}>
          {row.tax_code ? <AdminCode value={row.tax_code} /> : <AdminEmptyValue />}
        </DetailField>
        <DetailField label={tDrawer("representative")}>
          {row.representative ? (
            <>
              <span className="block">{row.representative.name}</span>
              <span className="block text-admin-body-sm text-admin-ink-muted">{row.representative.email}</span>
            </>
          ) : (
            <AdminEmptyValue />
          )}
        </DetailField>
        <DetailField label={tDrawer("onSaleEvents")}>
          {row.on_sale_event_count === null ? <AdminEmptyValue /> : row.on_sale_event_count}
        </DetailField>
        <DetailField label={tDrawer("feeRate")}>
          {row.fee_rate_bp !== null
            ? tDrawer("feeRateOwn", { rate: formatFeeRate(row.fee_rate_bp) })
            : detail?.default_fee_rate_bp != null
              ? tDrawer("feeRateDefault", { rate: formatFeeRate(detail.default_fee_rate_bp) })
              : t("defaultFeeRate")}
        </DetailField>
        <DetailField label={tDrawer("unpaidDebt")}>
          {row.unpaid_debt_amount === null ? <AdminEmptyValue /> : <AdminMoney amount={row.unpaid_debt_amount} />}
        </DetailField>
      </DetailFields>

      {query.isPending && (
        <p role="status" className="text-admin-body-md text-admin-ink-muted">
          {tDrawer("loading")}
        </p>
      )}
      {query.isError && (
        <AdminNotice
          tone="danger"
          message={tDrawer("error")}
          action={
            <button
              type="button"
              onClick={() => void query.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {tDrawer("retry")}
            </button>
          }
        />
      )}
      {detail && (
        <DetailFields>
          <DetailField label={tDrawer("contact")}>
            <span className="block">{detail.contact_email ?? <AdminEmptyValue />}</span>
            <span className="block text-admin-body-sm text-admin-ink-muted">{detail.contact_phone}</span>
          </DetailField>
          <DetailField label={tDrawer("members")}>
            {tDrawer("membersValue", { count: detail.members.length })}
          </DetailField>
        </DetailFields>
      )}
    </div>
  );
}
