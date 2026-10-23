"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES, adminOrganizationPath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useUser } from "@/hooks/use-admin-users";
import { Link } from "@/i18n/navigation";
import { ACCOUNT_TONE } from "@/lib/admin/status";
import type { UserDetailDto } from "@/types/admin";
import { userName } from "./user-cells";
import { AccountHistorySection, MembershipSection, ProfileSection, PurchasesSection } from "./user-detail-sections";
import { UserStatusDialogs, type UserAction } from "./user-status-dialogs";

/** Screen Chi tiết người dùng (TASK 14.2 and 14.3). */
export function UserDetailPage({ id }: { id: string }) {
  const t = useTranslations("AdminUserDetail");
  const query = useUser(id);

  if (query.isPending) {
    return (
      <AdminPage>
        <BackLink />
        <div role="status" className="flex flex-col gap-admin-md">
          <span className="sr-only">{t("loading")}</span>
          <span aria-hidden className="block h-admin-xl w-2/3 max-w-md rounded-admin-sm bg-admin-table-header" />
          <span aria-hidden className="block h-64 rounded-admin-md bg-admin-table-header" />
        </div>
      </AdminPage>
    );
  }

  if (query.isError || !query.data) {
    return (
      <AdminPage>
        <BackLink />
        <AdminNotice
          tone="danger"
          message={query.isError ? t("error") : t("notFound")}
          action={
            query.isError ? (
              <button
                type="button"
                onClick={() => void query.refetch()}
                className={adminButtonVariants({ variant: "secondary" })}
              >
                {t("retry")}
              </button>
            ) : undefined
          }
        />
      </AdminPage>
    );
  }

  return <UserDetail user={query.data} />;
}

function BackLink() {
  const t = useTranslations("AdminUserDetail");
  return (
    <Link
      href={ADMIN_ROUTES.users}
      className="inline-flex w-fit items-center gap-admin-xs text-admin-body-sm text-admin-ink-muted hover:text-admin-ink"
    >
      <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
      {t("backToList")}
    </Link>
  );
}

function UserDetail({ user }: { user: UserDetailDto }) {
  const t = useTranslations("AdminUserDetail");
  const tStatus = useTranslations("AdminStatus.account");
  const { formatDateTime } = useAdminFormatters();
  const [action, setAction] = useState<UserAction | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const isLocked = user.status === "INACTIVE";
  const lastLock = isLocked
    ? [...user.status_history].reverse().find((change) => change.action === "LOCK")
    : undefined;
  const representativeOf = user.membership?.is_representative ? user.membership : null;
  const name = userName(user);

  return (
    <AdminPage>
      <BackLink />

      <header className="flex flex-col gap-admin-md border-b border-admin-border pb-admin-lg lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-col gap-admin-xs">
          <h1 className="text-admin-title-lg break-words text-admin-ink">{name ?? user.email}</h1>
          {name && <p className="text-admin-body-md break-all text-admin-ink-muted">{user.email}</p>}
          <div>
            <AdminStatusTag tone={ACCOUNT_TONE[user.status]} label={tStatus(user.status)} />
          </div>
        </div>
        {user.is_platform_admin ? (
          <p className="max-w-sm text-admin-body-sm text-admin-ink-muted">{t("platformAdminNote")}</p>
        ) : (
          <div role="group" aria-label={t("actionsLabel")} className="flex flex-wrap gap-admin-sm">
            {isLocked ? (
              <button
                type="button"
                onClick={() => setAction("unlock")}
                className={adminButtonVariants({ variant: "secondary" })}
              >
                {t("unlock")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAction("lock")}
                className={adminButtonVariants({ variant: "danger-outline" })}
              >
                {t("lock")}
              </button>
            )}
          </div>
        )}
      </header>

      {doneMessage && (
        <AdminNotice
          tone="success"
          message={doneMessage}
          action={
            <button type="button" onClick={() => setDoneMessage(null)} className={adminButtonVariants({ variant: "ghost" })}>
              {t("done.dismiss")}
            </button>
          }
        />
      )}

      {lastLock && (
        <AdminNotice
          tone="danger"
          message={t(user.membership ? "lockedNotice" : "lockedNoticeNoMembership", {
            date: formatDateTime(lastLock.occurred_at),
          })}
        />
      )}

      {representativeOf && (
        <AdminNotice
          tone="warning"
          message={t(isLocked ? "lockedRepresentativeNotice" : "representativeNotice", {
            organization: representativeOf.organization_name,
          })}
          action={
            <Link
              href={adminOrganizationPath(representativeOf.organization_id)}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("openOrganization")}
            </Link>
          }
        />
      )}

      <div className="grid gap-admin-xl xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <div className="flex min-w-0 flex-col gap-admin-xl">
          <ProfileSection user={user} />
          <MembershipSection user={user} />
          <AccountHistorySection user={user} />
        </div>
        <div className="flex min-w-0 flex-col gap-admin-xl">
          <PurchasesSection user={user} />
        </div>
      </div>

      <AdminAuditLog recordId={user.id} />

      <UserStatusDialogs
        user={user}
        action={action}
        onClose={() => setAction(null)}
        onDone={(message) => {
          setDoneMessage(message);
          setAction(null);
        }}
      />
    </AdminPage>
  );
}
