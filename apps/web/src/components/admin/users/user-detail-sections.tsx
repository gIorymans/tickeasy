"use client";

import { useTranslations } from "next-intl";
import { AdminDateTime, AdminEmptyValue } from "@/components/admin/ui/admin-cells";
import { DetailField, DetailFields, DetailSection, DetailTable } from "@/components/admin/ui/admin-detail-section";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { adminOrganizationPath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { Link } from "@/i18n/navigation";
import type { AccountStatusChangeDto, UserDetailDto } from "@/types/admin";
import { UserSignInMethods } from "./user-cells";

type UserProp = { user: UserDetailDto };

export function ProfileSection({ user }: UserProp) {
  const t = useTranslations("AdminUserDetail.profile");
  return (
    <DetailSection title={t("title")}>
      <DetailFields>
        <DetailField label={t("displayName")}>{user.display_name ?? <AdminEmptyValue />}</DetailField>
        <DetailField label={t("fullName")}>{user.full_name ?? <AdminEmptyValue />}</DetailField>
        <DetailField label={t("email")}>{user.email}</DetailField>
        <DetailField label={t("phone")}>{user.phone ?? <AdminEmptyValue />}</DetailField>
        <DetailField label={t("signIn")}>
          <UserSignInMethods user={user} />
        </DetailField>
        <DetailField label={t("createdAt")}>
          <AdminDateTime value={user.created_at} />
        </DetailField>
        <DetailField label={t("termsAcceptedAt")}>
          <AdminDateTime value={user.terms_accepted_at} />
        </DetailField>
      </DetailFields>
    </DetailSection>
  );
}

/** The account's one organization membership and whether it is in force (rule 2.3, 4.1). */
export function MembershipSection({ user }: UserProp) {
  const t = useTranslations("AdminUserDetail.membership");
  const tRole = useTranslations("AdminOrganizationDetail.members.roles");
  const membership = user.membership;
  return (
    <DetailSection title={t("title")}>
      {membership ? (
        <DetailFields>
          <DetailField label={t("organization")}>
            <Link
              href={adminOrganizationPath(membership.organization_id)}
              className="text-admin-ink underline underline-offset-4 hover:no-underline"
            >
              {membership.organization_name}
            </Link>
            {membership.organization_status === "SUSPENDED" && (
              <span className="mt-admin-xs block">
                <AdminStatusTag tone="danger" label={t("organizationSuspended")} />
              </span>
            )}
          </DetailField>
          <DetailField label={t("role")}>
            {tRole(membership.role)}
            {membership.is_representative && (
              <span className="ml-admin-sm">
                <AdminStatusTag tone="info" label={t("representativeYes")} />
              </span>
            )}
          </DetailField>
          <DetailField label={t("joinedAt")}>
            <AdminDateTime value={membership.joined_at} />
          </DetailField>
          <DetailField label={t("state")}>
            {membership.is_active ? (
              <AdminStatusTag tone="success" label={t("active")} />
            ) : (
              <AdminStatusTag tone="danger" label={t("inactive")} />
            )}
          </DetailField>
        </DetailFields>
      ) : (
        <p className="text-admin-body-md text-admin-ink-muted">{t("none")}</p>
      )}
    </DetailSection>
  );
}

/** Order and valid ticket counts only; orders and tickets are never edited here. */
export function PurchasesSection({ user }: UserProp) {
  const t = useTranslations("AdminUserDetail.purchases");
  const { formatCount } = useAdminFormatters();
  return (
    <DetailSection title={t("title")}>
      <div className="flex flex-col gap-admin-md">
        <DetailFields>
          <DetailField label={t("orders")}>
            {user.order_count === null ? <AdminEmptyValue /> : <span className="text-admin-number-md">{formatCount(user.order_count)}</span>}
          </DetailField>
          <DetailField label={t("validTickets")}>
            {user.valid_ticket_count === null ? (
              <AdminEmptyValue />
            ) : (
              <span className="text-admin-number-md">{formatCount(user.valid_ticket_count)}</span>
            )}
          </DetailField>
        </DetailFields>
        <p className="text-admin-body-sm text-admin-ink-muted">
          {user.order_count === null && user.valid_ticket_count === null ? t("unavailable") : t("readOnly")}
        </p>
      </div>
    </DetailSection>
  );
}

export function AccountHistorySection({ user }: UserProp) {
  const t = useTranslations("AdminUserDetail.history");
  return (
    <DetailSection title={t("title")} flush>
      <DetailTable<AccountStatusChangeDto>
        caption={t("caption")}
        rows={[...user.status_history].reverse()}
        getRowKey={(row) => row.id}
        emptyMessage={t("empty")}
        columns={[
          {
            id: "action",
            header: t("action"),
            cell: (row) => <AdminStatusTag tone={row.action === "LOCK" ? "danger" : "success"} label={t(row.action)} />,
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
