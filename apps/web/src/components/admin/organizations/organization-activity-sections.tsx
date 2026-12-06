"use client";

import { useTranslations } from "next-intl";
import { AdminDateTime, AdminMoney } from "@/components/admin/ui/admin-cells";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { adminDebtPath, adminSettlementPath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { Link } from "@/i18n/navigation";
import { DEBT_TONE, ORGANIZATION_EVENT_TONE, SETTLEMENT_TONE } from "@/lib/admin/status";
import { formatDisplayCode } from "@/lib/format/display-code";
import type {
  DebtRowDto,
  OrganizationDetailDto,
  OrganizationEventDto,
  OrganizationMemberDto,
  OrganizationStatusChangeDto,
  SettlementRowDto,
} from "@/types/admin";
import { DetailSection, DetailTable } from "@/components/admin/ui/admin-detail-section";

type OrganizationProp = { organization: OrganizationDetailDto };

const LINK_CLASS = "text-admin-ink underline-offset-4 hover:underline";

/** Shown instead of a table whose data belongs to a service Identity cannot read yet. */
function UnavailableNote({ message }: { message: string }) {
  return <p className="px-admin-lg py-admin-md text-admin-body-md text-admin-ink-muted">{message}</p>;
}

export function MembersSection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.members");
  const { formatCount } = useAdminFormatters();
  return (
    <DetailSection title={t("title")} meta={formatCount(organization.members.length)} flush>
      <DetailTable<OrganizationMemberDto>
        caption={t("caption")}
        rows={organization.members}
        getRowKey={(row) => row.account_id}
        emptyMessage={t("caption")}
        columns={[
          {
            id: "name",
            header: t("name"),
            cell: (row) => (
              <span className="flex flex-wrap items-center gap-admin-sm">
                <span className="break-words">{row.name}</span>
                {row.is_representative && <AdminStatusTag tone="info" label={t("representative")} />}
              </span>
            ),
          },
          { id: "email", header: t("email"), cell: (row) => row.email },
          { id: "role", header: t("role"), cell: (row) => t(`roles.${row.role}`) },
          { id: "joinedAt", header: t("joinedAt"), align: "end", cell: (row) => <AdminDateTime value={row.joined_at} /> },
        ]}
      />
    </DetailSection>
  );
}

export function EventsSection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.events");
  const tState = useTranslations("AdminStatus.organizationEvent");
  return (
    <DetailSection
      title={t("title")}
      meta={organization.on_sale_event_count === null ? undefined : t("onSaleCount", { count: organization.on_sale_event_count })}
      flush
    >
      {organization.events === null ? (
        <UnavailableNote message={t("unavailable")} />
      ) : (
      <DetailTable<OrganizationEventDto>
        caption={t("caption")}
        rows={organization.events}
        getRowKey={(row) => row.id}
        emptyMessage={t("empty")}
        columns={[
          { id: "name", header: t("name"), cell: (row) => <span className="break-words">{row.name}</span> },
          {
            id: "nextShow",
            header: t("nextShow"),
            align: "end",
            cell: (row) => <AdminDateTime value={row.next_show_at} />,
          },
          {
            id: "state",
            header: t("state"),
            cell: (row) => (
              <span className="inline-flex flex-col items-end gap-admin-xs md:items-start">
                <AdminStatusTag tone={ORGANIZATION_EVENT_TONE[row.state]} label={tState(row.state)} />
                {row.paused_by_suspension && (
                  <span className="text-admin-body-sm text-admin-ink-muted">{t("pausedBySuspension")}</span>
                )}
              </span>
            ),
          },
        ]}
      />
      )}
    </DetailSection>
  );
}

export function SettlementsSection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.settlements");
  const tStatus = useTranslations("AdminStatus.settlement");
  return (
    <DetailSection title={t("title")} flush>
      {organization.settlements === null ? (
        <UnavailableNote message={t("unavailable")} />
      ) : (
      <DetailTable<SettlementRowDto>
        caption={t("caption")}
        rows={organization.settlements}
        getRowKey={(row) => row.id}
        emptyMessage={t("empty")}
        columns={[
          {
            id: "number",
            header: t("number"),
            cell: (row) => (
              <Link href={adminSettlementPath(row.id)} className={`font-admin-mono ${LINK_CLASS}`}>
                {formatDisplayCode("settlement", row.id, row.settlement_number)}
              </Link>
            ),
          },
          { id: "event", header: t("event"), cell: (row) => <span className="break-words">{row.event_name}</span> },
          { id: "netRevenue", header: t("netRevenue"), align: "end", cell: (row) => <AdminMoney amount={row.net_revenue} /> },
          {
            id: "status",
            header: t("status"),
            cell: (row) => <AdminStatusTag tone={SETTLEMENT_TONE[row.status]} label={tStatus(row.status)} />,
          },
        ]}
      />
      )}
    </DetailSection>
  );
}

export function DebtsSection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.debts");
  const tStatus = useTranslations("AdminStatus.debt");
  const { formatMoney } = useAdminFormatters();
  return (
    <DetailSection
      title={t("title")}
      meta={
        organization.unpaid_debt_amount !== null && organization.unpaid_debt_amount > 0
          ? t("unpaidTotal", { amount: formatMoney(organization.unpaid_debt_amount) })
          : undefined
      }
      flush
    >
      {organization.debts === null ? (
        <UnavailableNote message={t("unavailable")} />
      ) : (
      <DetailTable<DebtRowDto>
        caption={t("caption")}
        rows={organization.debts}
        getRowKey={(row) => row.id}
        emptyMessage={t("empty")}
        columns={[
          {
            id: "code",
            header: t("code"),
            cell: (row) => (
              <Link href={adminDebtPath(row.id)} className={`font-admin-mono ${LINK_CLASS}`}>
                {formatDisplayCode("debt", row.id, row.debt_code)}
              </Link>
            ),
          },
          { id: "event", header: t("event"), cell: (row) => <span className="break-words">{row.event_name}</span> },
          { id: "remaining", header: t("remaining"), align: "end", cell: (row) => <AdminMoney amount={row.remaining_amount} /> },
          {
            id: "status",
            header: t("status"),
            cell: (row) => <AdminStatusTag tone={DEBT_TONE[row.status]} label={tStatus(row.status)} />,
          },
        ]}
      />
      )}
    </DetailSection>
  );
}

/** Every suspension and reactivation with its mandatory reason, newest first. */
export function StatusHistorySection({ organization }: OrganizationProp) {
  const t = useTranslations("AdminOrganizationDetail.history");
  const rows = [...organization.status_history].reverse();
  return (
    <DetailSection title={t("title")} flush>
      <DetailTable<OrganizationStatusChangeDto>
        caption={t("caption")}
        rows={rows}
        getRowKey={(row) => row.id}
        emptyMessage={t("empty")}
        columns={[
          {
            id: "action",
            header: t("action"),
            cell: (row) => (
              <AdminStatusTag tone={row.action === "SUSPEND" ? "danger" : "success"} label={t(row.action)} />
            ),
          },
          { id: "time", header: t("time"), cell: (row) => <AdminDateTime value={row.occurred_at} /> },
          { id: "actor", header: t("actor"), cell: (row) => row.actor.name },
          {
            id: "reason",
            header: t("reason"),
            cell: (row) => <span className="block max-w-[48ch] whitespace-normal break-words text-left">{row.reason}</span>,
          },
        ]}
      />
    </DetailSection>
  );
}
