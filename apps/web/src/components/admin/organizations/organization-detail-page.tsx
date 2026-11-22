"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminCode } from "@/components/admin/ui/admin-cells";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useOrganization } from "@/hooks/use-admin-organizations";
import { Link } from "@/i18n/navigation";
import { ORGANIZATION_TONE } from "@/lib/admin/status";
import type { OrganizationDetailDto } from "@/types/admin";
import {
  OrganizationActionDialogs,
  removableDisplayFields,
  representativeCandidates,
  type OrganizationAction,
} from "./organization-action-dialogs";
import {
  DebtsSection,
  EventsSection,
  MembersSection,
  SettlementsSection,
  StatusHistorySection,
} from "./organization-activity-sections";
import { OrganizationLogo } from "./organization-logo";
import { ContactSection, DisplaySection, FeeSection, LegalSection, PayoutSection } from "./organization-profile-sections";

/** Screen Chi tiết tổ chức (TASK 13.2 and 13.3). */
export function OrganizationDetailPage({ id }: { id: string }) {
  const t = useTranslations("AdminOrganizationDetail");
  const query = useOrganization(id);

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

  return <OrganizationDetail organization={query.data} />;
}

function BackLink() {
  const t = useTranslations("AdminOrganizationDetail");
  return (
    <Link
      href={ADMIN_ROUTES.organizations}
      className="inline-flex w-fit items-center gap-admin-xs text-admin-body-sm text-admin-ink-muted hover:text-admin-ink"
    >
      <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
      {t("backToList")}
    </Link>
  );
}

function OrganizationDetail({ organization }: { organization: OrganizationDetailDto }) {
  const t = useTranslations("AdminOrganizationDetail");
  const tStatus = useTranslations("AdminStatus.organization");
  const tSync = useTranslations("AdminOrganizationDetail.salesSync");
  const { formatDateTime } = useAdminFormatters();
  const [action, setAction] = useState<OrganizationAction | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const isSuspended = organization.status === "SUSPENDED";
  const isActive = organization.status === "ACTIVE";
  const lastSuspension = isSuspended
    ? [...organization.status_history].reverse().find((change) => change.action === "SUSPEND")
    : undefined;
  // Catalog pauses and resumes the events after Identity answered; say so until it confirms.
  const lastChange = organization.status_history.at(-1);
  const salesSyncMessage = lastSuspension?.sales_sync
    ? lastSuspension.sales_sync.status === "PENDING" || lastSuspension.sales_sync.event_count === null
      ? tSync("pausePending")
      : tSync("pauseDone", { count: lastSuspension.sales_sync.event_count })
    : lastChange?.action === "UNSUSPEND" && !isSuspended && lastChange.sales_sync?.status === "PENDING"
      ? tSync("resumePending")
      : null;
  const canReassign = representativeCandidates(organization).length > 0;
  const canRemoveDisplay = removableDisplayFields(organization).length > 0;

  return (
    <AdminPage>
      <BackLink />

      <header className="flex flex-col gap-admin-md border-b border-admin-border pb-admin-lg lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-col gap-admin-xs">
          <div className="flex min-w-0 items-center gap-admin-sm">
            <OrganizationLogo
              url={organization.logo_url}
              name={organization.display_name}
              alt={t("logoAlt", { name: organization.display_name })}
            />
            <h1 className="min-w-0 text-admin-title-lg break-words text-admin-ink">{organization.display_name}</h1>
          </div>
          {organization.display_name !== organization.legal_name && (
            <p className="text-admin-body-md break-words text-admin-ink-muted">
              {t("legalNameLine", { name: organization.legal_name })}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-admin-sm">
            <AdminStatusTag tone={ORGANIZATION_TONE[organization.status]} label={tStatus(organization.status)} />
            {organization.tax_code && <AdminCode value={organization.tax_code} />}
          </div>
        </div>

        <div role="group" aria-label={t("actions.label")} className="flex flex-wrap gap-admin-sm lg:justify-end">
          <button
            type="button"
            onClick={() => setAction("reassign")}
            disabled={!canReassign}
            className={adminButtonVariants({ variant: "secondary" })}
          >
            {t("actions.reassign")}
          </button>
          <button
            type="button"
            onClick={() => setAction("removeDisplay")}
            disabled={!canRemoveDisplay}
            title={canRemoveDisplay ? undefined : t("dialogs.removeDisplay.nothing")}
            className={adminButtonVariants({ variant: "secondary" })}
          >
            {t("actions.removeDisplay")}
          </button>
          {isSuspended ? (
            <button
              type="button"
              onClick={() => setAction("unsuspend")}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("actions.unsuspend")}
            </button>
          ) : isActive ? (
            <button
              type="button"
              onClick={() => setAction("suspend")}
              className={adminButtonVariants({ variant: "danger-outline" })}
            >
              {t("actions.suspend")}
            </button>
          ) : null}
        </div>
      </header>

      {!canReassign && (
        <p className="text-admin-body-sm text-admin-ink-muted">{t("dialogs.reassign.noCandidate")}</p>
      )}

      {doneMessage && (
        <AdminNotice
          tone="success"
          message={doneMessage}
          action={
            <button
              type="button"
              onClick={() => setDoneMessage(null)}
              className={adminButtonVariants({ variant: "ghost" })}
            >
              {t("done.dismiss")}
            </button>
          }
        />
      )}

      {lastSuspension && (
        <AdminNotice
          tone="danger"
          message={t("suspendedNotice", { date: formatDateTime(lastSuspension.occurred_at) })}
        />
      )}

      {salesSyncMessage && <AdminNotice tone="info" message={salesSyncMessage} />}

      <div className="grid gap-admin-xl xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <div className="flex min-w-0 flex-col gap-admin-xl">
          <LegalSection organization={organization} />
          <MembersSection organization={organization} />
          <EventsSection organization={organization} />
          <SettlementsSection organization={organization} />
          <DebtsSection organization={organization} />
          <StatusHistorySection organization={organization} />
        </div>
        <div className="flex min-w-0 flex-col gap-admin-xl">
          <ContactSection organization={organization} />
          <PayoutSection organization={organization} />
          <DisplaySection organization={organization} />
          <FeeSection organization={organization} />
        </div>
      </div>

      <AdminAuditLog recordId={organization.id} />

      <OrganizationActionDialogs
        organization={organization}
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
