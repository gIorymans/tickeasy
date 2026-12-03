"use client";

import { localized } from "@/lib/i18n/localized-text";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { DetailSection, DetailTable } from "@/components/admin/ui/admin-detail-section";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import type { DashboardTopEventDto } from "@/types/admin";

/** The ten events with the highest GMV in the period, with their share of the platform total. */
export function TopEventsSection({ events, totalGmv }: { events: DashboardTopEventDto[]; totalGmv: number }) {
  const t = useTranslations("AdminDashboard.top");
  const locale = useLocale();
  const format = useFormatter();
  const { formatCount, formatMoney } = useAdminFormatters();
  const ranked = events.map((event, index) => ({ ...event, rank: index + 1 }));

  return (
    <DetailSection title={t("title")} flush>
      <DetailTable<(typeof ranked)[number]>
        caption={t("caption")}
        rows={ranked}
        getRowKey={(event) => event.id}
        emptyMessage={t("empty")}
        columns={[
          {
            id: "event",
            header: t("event"),
            cell: (event) => (
              <span className="flex min-w-0 items-baseline gap-admin-sm">
                <span className="w-5 shrink-0 text-right text-admin-number-md text-admin-ink-muted">{event.rank}</span>
                <span className="block max-w-[40ch] whitespace-normal break-words">{localized(event.name, locale)}</span>
              </span>
            ),
          },
          { id: "organization", header: t("organization"), cell: (event) => <span className="block max-w-[28ch] whitespace-normal break-words">{event.organization_name ?? "-"}</span> },
          { id: "gmv", header: t("gmv"), align: "end", cell: (event) => <span className="text-admin-number-md">{formatMoney(event.gmv)}</span> },
          {
            id: "share",
            header: t("share"),
            align: "end",
            cell: (event) => (
              <span className="text-admin-number-md">
                {totalGmv > 0 ? format.number(event.gmv / totalGmv, { style: "percent", maximumFractionDigits: 1 }) : "-"}
              </span>
            ),
          },
          { id: "tickets", header: t("tickets"), align: "end", cell: (event) => <span className="text-admin-number-md">{formatCount(event.tickets_sold)}</span> },
          { id: "fee", header: t("fee"), align: "end", cell: (event) => <span className="text-admin-number-md">{formatMoney(event.platform_fee)}</span> },
        ]}
      />
    </DetailSection>
  );
}
