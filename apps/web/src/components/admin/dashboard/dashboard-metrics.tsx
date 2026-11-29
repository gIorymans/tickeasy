"use client";

import { useTranslations } from "next-intl";
import { AdminEmptyValue } from "@/components/admin/ui/admin-cells";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { cn } from "@/lib/cn";
import type { DashboardMetricDto, DashboardOverviewDto } from "@/types/admin";

type MetricKey = keyof DashboardOverviewDto["metrics"];

const METRICS: { key: MetricKey; money: boolean; snapshot: boolean }[] = [
  { key: "gmv", money: true, snapshot: false },
  { key: "active_organizations", money: false, snapshot: true },
  { key: "events_on_sale", money: false, snapshot: true },
  { key: "tickets_sold", money: false, snapshot: false },
  { key: "platform_fee_revenue", money: true, snapshot: false },
  { key: "tickets_refunded", money: false, snapshot: false },
];

/**
 * `metric` strip (ADMIN_DESIGN.md Components): label, figure, and the previous period in words,
 * all in one panel split by thin rules; no cards, arrows, colours or sparklines. Money is
 * shortened ("12,4 tỷ ₫") with the full amount on hover and for screen readers.
 */
export function DashboardMetrics({ metrics, isUpdating }: { metrics: DashboardOverviewDto["metrics"]; isUpdating: boolean }) {
  const t = useTranslations("AdminDashboard.metrics");
  const { formatCount, formatMoney, formatMoneyShort, formatPercentChange } = useAdminFormatters();

  const describe = (metric: DashboardMetricDto, money: boolean) => {
    const value = money ? formatMoneyShort(metric.previous) : formatCount(metric.previous);
    if (metric.previous === 0) return t("previous", { value });
    return t("previousChange", { value, change: formatPercentChange((metric.current - metric.previous) / metric.previous) });
  };

  return (
    <section
      aria-label={t("label")}
      aria-busy={isUpdating}
      className={cn(
        // 1px gaps over the border colour draw the thin rules between figures, in any column count.
        "grid grid-cols-2 gap-px overflow-hidden rounded-admin-md border border-admin-border bg-admin-border transition-opacity md:grid-cols-3 2xl:grid-cols-6",
        isUpdating && "opacity-60",
      )}
    >
      {METRICS.map(({ key, money, snapshot }) => {
        const metric = metrics[key];
        // A figure the backend does not serve yet is shown empty, never estimated.
        if (!metric) {
          return (
            <div key={key} className="flex min-w-0 flex-col gap-admin-xs bg-admin-surface px-admin-lg py-admin-md">
              <span className="text-admin-label-md text-admin-ink-muted">{t(key)}</span>
              <span className="text-admin-metric-value text-admin-ink">
                <AdminEmptyValue />
              </span>
            </div>
          );
        }
        const full = money ? formatMoney(metric.current) : formatCount(metric.current);
        const shown = money ? formatMoneyShort(metric.current) : full;
        return (
          <div key={key} className="flex min-w-0 flex-col gap-admin-xs bg-admin-surface px-admin-lg py-admin-md">
            <span className="text-admin-label-md text-admin-ink-muted">{t(key)}</span>
            <span className="text-admin-metric-value text-admin-ink" title={money ? t("full", { value: full }) : undefined}>
              {money ? (
                <>
                  <span aria-hidden>{shown}</span>
                  <span className="sr-only">{full}</span>
                </>
              ) : (
                shown
              )}
            </span>
            <span className="text-admin-body-sm text-admin-ink-muted">{describe(metric, money)}</span>
            {snapshot && <span className="text-admin-body-sm text-admin-ink-muted">{t("snapshot")}</span>}
          </div>
        );
      })}
    </section>
  );
}
