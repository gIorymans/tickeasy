"use client";

import { useTranslations } from "next-intl";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { useDashboardOverview } from "@/hooks/use-admin-dashboard";
import { DashboardMetrics } from "./dashboard-metrics";
import { DashboardPeriodPicker } from "./dashboard-period-picker";
import { GmvSection } from "./gmv-section";
import { TopEventsSection } from "./top-events-section";
import { useDashboardPeriod } from "./use-dashboard-period";

/**
 * Screen Tổng quan (TASK 20, ADMIN_DESIGN.md page "Tổng quan"): the period picker, one strip of
 * figures against the previous period, the GMV line with its table, and the top events by GMV.
 */
export function DashboardPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminDashboard");
  const period = useDashboardPeriod();
  const query = useDashboardOverview(period.period, period.range);
  const data = query.data;
  const isUpdating = query.isFetching && query.isPlaceholderData;

  return (
    <AdminPage>
      <AdminPageHeader title={tPages("dashboard")} description={t("intro")} />
      <DashboardPeriodPicker state={period} />

      {query.isPending && period.range && (
        <div role="status" className="flex flex-col gap-admin-xl">
          <span className="sr-only">{t("loading")}</span>
          <span aria-hidden className="block h-32 rounded-admin-md bg-admin-table-header" />
          <span aria-hidden className="block h-96 rounded-admin-md bg-admin-table-header" />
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

      {data && (
        <>
          {isUpdating && (
            <span role="status" className="sr-only">
              {t("updating")}
            </span>
          )}
          <DashboardMetrics metrics={data.metrics} isUpdating={isUpdating} />
          <GmvSection data={data} />
          <TopEventsSection events={data.top_events} totalGmv={data.metrics.gmv.current} />
        </>
      )}
    </AdminPage>
  );
}
