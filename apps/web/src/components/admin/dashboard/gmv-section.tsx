"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { DetailSection, DetailTable } from "@/components/admin/ui/admin-detail-section";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import type { DashboardGmvPointDto, DashboardOverviewDto } from "@/types/admin";
import { GmvLineChart } from "./gmv-chart";
import { useDayFormat } from "./use-day-format";

/** GMV over the period with its data table one click away ("Xem dạng bảng"). */
export function GmvSection({ data }: { data: DashboardOverviewDto }) {
  const t = useTranslations("AdminDashboard.chart");
  const { formatMoney, formatMoneyShort, formatPercentChange } = useAdminFormatters();
  const day = useDayFormat();
  const [asTable, setAsTable] = useState(false);
  const hasSales = data.series.some((point) => point.gmv > 0 || point.previous_gmv > 0);
  const label = (date: string) => (data.bucket === "WEEK" ? t("weekOf", { date: day.full(date) }) : day.full(date));

  return (
    <DetailSection
      title={t("title")}
      meta={data.bucket === "WEEK" ? t("metaWeek") : t("metaDay")}
      flush={asTable}
      action={
        hasSales && (
          <button type="button" onClick={() => setAsTable((value) => !value)} aria-pressed={asTable} className={adminButtonVariants({ variant: "secondary" })}>
            {asTable ? t("showChart") : t("showTable")}
          </button>
        )
      }
    >
      {!hasSales ? (
        <p className="text-admin-body-md text-admin-ink-muted">{t("empty")}</p>
      ) : asTable ? (
        <DetailTable<DashboardGmvPointDto>
          caption={t("caption")}
          rows={data.series}
          getRowKey={(point) => point.date}
          emptyMessage={t("empty")}
          columns={[
            { id: "date", header: t("date"), cell: (point) => label(point.date) },
            { id: "gmv", header: t("current"), align: "end", cell: (point) => <span className="text-admin-number-md">{formatMoney(point.gmv)}</span> },
            { id: "previousDate", header: t("previousDate"), cell: (point) => day.full(point.previous_date) },
            { id: "previous", header: t("previous"), align: "end", cell: (point) => <span className="text-admin-number-md">{formatMoney(point.previous_gmv)}</span> },
            {
              id: "change",
              header: t("changeHeader"),
              align: "end",
              cell: (point) => (point.previous_gmv > 0 ? formatPercentChange((point.gmv - point.previous_gmv) / point.previous_gmv) : "-"),
            },
          ]}
        />
      ) : (
        <GmvLineChart
          points={data.series}
          bucket={data.bucket}
          summary={t("summary", {
            from: day.full(data.range.from),
            to: day.full(data.range.to),
            total: formatMoneyShort(data.metrics.gmv.current),
            previous: formatMoneyShort(data.metrics.gmv.previous),
          })}
        />
      )}
    </DetailSection>
  );
}
