"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime } from "@/components/admin/ui/admin-cells";
import { DetailSection, DetailTable } from "@/components/admin/ui/admin-detail-section";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import type { FeeRateHistoryEntryDto } from "@/types/admin";

const RECENT_COUNT = 8;

/** Who changed which rate and why; the latest few first, the rest on demand. */
export function FeeRateHistory({ entries }: { entries: FeeRateHistoryEntryDto[] }) {
  const t = useTranslations("AdminFeeRates");
  const { formatFeeRate } = useAdminFormatters();
  const [showAll, setShowAll] = useState(false);
  const rate = (value: number | null) => (value === null ? t("history.none") : formatFeeRate(value));
  const rows = showAll ? entries : entries.slice(0, RECENT_COUNT);

  return (
    <DetailSection title={t("history.title")} flush>
      <DetailTable<FeeRateHistoryEntryDto>
        caption={t("history.caption")}
        rows={rows}
        getRowKey={(entry) => entry.id}
        emptyMessage={t("history.empty")}
        columns={[
          { id: "time", header: t("history.time"), cell: (entry) => <AdminDateTime value={entry.occurred_at} /> },
          { id: "level", header: t("history.level"), cell: (entry) => t(`history.levels.${entry.scope}`) },
          {
            id: "target",
            header: t("history.target"),
            cell: (entry) => <span className="block max-w-[24ch] whitespace-normal break-words">{entry.target_name ?? t("history.platformTarget")}</span>,
          },
          {
            id: "change",
            header: t("history.change"),
            cell: (entry) => <span className="whitespace-nowrap text-admin-number-md">{`${rate(entry.previous_bp)} → ${rate(entry.new_bp)}`}</span>,
          },
          {
            id: "note",
            header: t("history.note"),
            cell: (entry) => <span className="block max-w-[32ch] whitespace-normal break-words">{entry.note ?? "-"}</span>,
          },
          { id: "actor", header: t("history.actor"), cell: (entry) => entry.actor.name },
        ]}
      />
      {entries.length > RECENT_COUNT && (
        <div className="border-t border-admin-border px-admin-md py-admin-sm">
          <button type="button" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll} className={adminButtonVariants({ variant: "ghost" })}>
            {showAll ? t("historyMore.less", { count: RECENT_COUNT }) : t("historyMore.all", { count: entries.length })}
          </button>
        </div>
      )}
    </DetailSection>
  );
}
