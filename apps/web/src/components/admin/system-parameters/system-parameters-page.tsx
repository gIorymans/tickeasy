"use client";

import { useTranslations } from "next-intl";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useSystemParameterOverview } from "@/hooks/use-admin-system-parameters";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import type { SystemParameterField } from "@/lib/admin/system-parameters";
import type { SystemParametersOverviewDto } from "@/types/admin";
import { ParameterGroupCard } from "./parameter-group-card";
import { ParameterHistory } from "./parameter-history";
import { useParameterFormat } from "./use-parameter-format";
import { useParameterGroupDraft } from "./use-parameter-group-draft";

/**
 * Screen Tham số hệ thống (TASK 19): four groups saved on their own, each saying what a change
 * does and that it only applies from now on, then the change log.
 */
export function SystemParametersPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminSystemParameters");
  const query = useSystemParameterOverview();

  return (
    <AdminPage>
      <AdminPageHeader title={tPages("systemParameters")} description={t("intro")} />

      {query.isPending && (
        <div role="status" className="grid gap-admin-xl max-xl:max-w-admin-form-max xl:grid-cols-2">
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: 4 }, (_, index) => (
            <span key={index} aria-hidden className="block h-80 rounded-admin-md bg-admin-table-header" />
          ))}
        </div>
      )}

      {query.isError && (
        <AdminNotice
          tone="danger"
          message={t("error")}
          action={
            <button type="button" onClick={() => void query.refetch()} className={adminButtonVariants({ variant: "secondary" })}>
              {t("retry")}
            </button>
          }
        />
      )}

      {query.data && <ParameterGroups data={query.data} />}
    </AdminPage>
  );
}

/** Mounted once the values are loaded, so each group's draft starts from them. */
function ParameterGroups({ data }: { data: SystemParametersOverviewDto }) {
  const t = useTranslations("AdminSystemParameters");
  const formatValue = useParameterFormat();
  const review = useParameterGroupDraft("REVIEW", data.values);
  const finance = useParameterGroupDraft("FINANCE", data.values);
  const operations = useParameterGroupDraft("OPERATIONS", data.values);
  const settlement = useParameterGroupDraft("SETTLEMENT", data.values);
  const guard = useLeaveGuard(
    review.isDirty || finance.isDirty || operations.isDirty || settlement.isDirty,
    ADMIN_ROUTES.systemParameters,
  );

  const deadline = review.valueOf("supplementDeadlineDays");
  const reminder = review.valueOf("supplementReminderDays");
  const reviewHelp = (field: SystemParameterField) =>
    field.key === "supplementReminderDays"
      ? deadline !== null && reminder !== null
        ? t("fields.supplementReminderDays.help", { day: deadline - reminder, deadline })
        : t("fields.supplementReminderDays.helpInvalid")
      : t(`fields.${field.key}.help`);

  return (
    <>
      {/* Two columns from `xl`, where the 720px form width would leave half the page empty. */}
      <div className="grid gap-admin-xl max-xl:max-w-admin-form-max xl:grid-cols-2">
        <ParameterGroupCard
          group="REVIEW"
          draft={review}
          meta={data.groups.REVIEW}
          helpOf={reviewHelp}
          crossErrorOf={(key) =>
            key === "supplementReminderDays"
              ? t("errors.reminderNotBeforeDeadline", {
                  deadline: formatValue({ unit: "days" }, deadline ?? data.values.supplementDeadlineDays),
                })
              : undefined
          }
        />

        <ParameterGroupCard
          group="FINANCE"
          draft={finance}
          meta={data.groups.FINANCE}
          helpOf={(field) => t(`fields.${field.key}.help`)}
        />

        <ParameterGroupCard
          group="OPERATIONS"
          draft={operations}
          meta={data.groups.OPERATIONS}
          helpOf={(field) => t(`fields.${field.key}.help`)}
        />

        <ParameterGroupCard
          group="SETTLEMENT"
          draft={settlement}
          meta={data.groups.SETTLEMENT}
          helpOf={(field) => t(`fields.${field.key}.help`)}
        />
      </div>

      <ParameterHistory entries={data.history} />

      <AdminConfirmDialog
        isOpen={guard.pendingHref !== null}
        onClose={guard.stay}
        title={t("leave.title")}
        consequences={[t("leave.body")]}
        confirmLabel={t("leave.confirm")}
        pendingLabel={t("leave.pending")}
        tone="danger"
        onConfirm={async () => guard.confirmLeave()}
      />
    </>
  );
}
