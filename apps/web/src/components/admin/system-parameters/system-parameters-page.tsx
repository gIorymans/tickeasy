"use client";

import { useTranslations } from "next-intl";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useSystemParameterOverview } from "@/hooks/use-admin-system-parameters";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import type { SystemParameterField } from "@/lib/admin/system-parameters";
import type { SystemParametersOverviewDto } from "@/types/admin";
import { ParameterGroupCard } from "./parameter-group-card";
import { ParameterHistory } from "./parameter-history";
import { useParameterFormat } from "./use-parameter-format";
import { useParameterGroupDraft } from "./use-parameter-group-draft";

const SANDBOX_KEYS = ["sandbox_gateway_fee_bp", "sandbox_gateway_fixed_fee"] as const;
/** Ticket price used in the sandbox fee example. */
const EXAMPLE_AMOUNT = 500_000;

/**
 * Screen Tham số hệ thống (TASK 19): two groups saved on their own, each saying what a change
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
          {Array.from({ length: 2 }, (_, index) => (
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
  const { formatMoney } = useAdminFormatters();
  const review = useParameterGroupDraft("REVIEW", data.values);
  const finance = useParameterGroupDraft("FINANCE", data.values);
  const guard = useLeaveGuard(review.isDirty || finance.isDirty, ADMIN_ROUTES.systemParameters);

  const deadline = review.valueOf("supplement_deadline_days");
  const reminder = review.valueOf("supplement_reminder_days");
  const reviewHelp = (field: SystemParameterField) =>
    field.key === "supplement_reminder_days"
      ? deadline !== null && reminder !== null
        ? t("fields.supplement_reminder_days.help", { day: deadline - reminder, deadline })
        : t("fields.supplement_reminder_days.helpInvalid")
      : t(`fields.${field.key}.help`);

  const reportDays = finance.valueOf("settlement_report_business_days");
  const feeBp = finance.valueOf("sandbox_gateway_fee_bp");
  const fixedFee = finance.valueOf("sandbox_gateway_fixed_fee");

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
            key === "supplement_reminder_days"
              ? t("errors.reminderNotBeforeDeadline", {
                  deadline: formatValue({ unit: "days" }, deadline ?? data.values.supplement_deadline_days),
                })
              : undefined
          }
        />

        <ParameterGroupCard
          group="FINANCE"
          draft={finance}
          meta={data.groups.FINANCE}
          helpOf={(field) => t(`fields.${field.key}.help`)}
          crossErrorOf={(key) =>
            key === "payout_deadline_business_days"
              ? t("errors.payoutNotAfterReport", {
                  report: formatValue({ unit: "businessDays", afterD: true }, reportDays ?? data.values.settlement_report_business_days),
                })
              : undefined
          }
          extraKeys={SANDBOX_KEYS}
          renderExtra={(renderField) => (
            <fieldset className="flex flex-col gap-admin-md rounded-admin-sm border border-admin-border p-admin-md @xl:col-span-2">
              <legend className="px-admin-xs text-admin-label-md text-admin-ink">{t("sandbox.title")}</legend>
              <p className="text-admin-body-sm text-admin-ink-muted">{t("sandbox.help")}</p>
              <div className="grid gap-admin-lg sm:grid-cols-2">{finance.fields.filter((field) => SANDBOX_KEYS.some((key) => key === field.key)).map(renderField)}</div>
              {feeBp !== null && fixedFee !== null && (
                <p className="text-admin-body-md text-admin-ink">
                  {t("sandbox.example", {
                    amount: formatMoney(EXAMPLE_AMOUNT),
                    fee: formatMoney(Math.round((EXAMPLE_AMOUNT * feeBp) / 10_000) + fixedFee),
                  })}
                </p>
              )}
            </fieldset>
          )}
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
