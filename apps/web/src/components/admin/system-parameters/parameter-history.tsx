"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime } from "@/components/admin/ui/admin-cells";
import { DetailSection, DetailTable } from "@/components/admin/ui/admin-detail-section";
import { fieldOf } from "@/lib/admin/system-parameters";
import type { SystemParameterHistoryEntryDto } from "@/types/admin";
import { useParameterFormat } from "./use-parameter-format";

const RECENT_COUNT = 8;

/** Who changed which parameter, from what to what; the latest few first, the rest on demand. */
export function ParameterHistory({ entries }: { entries: SystemParameterHistoryEntryDto[] }) {
  const t = useTranslations("AdminSystemParameters");
  const formatValue = useParameterFormat();
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? entries : entries.slice(0, RECENT_COUNT);

  return (
    <DetailSection title={t("history.title")} flush>
      <DetailTable<SystemParameterHistoryEntryDto>
        caption={t("history.caption")}
        rows={rows}
        getRowKey={(entry) => entry.id}
        emptyMessage={t("history.empty")}
        columns={[
          { id: "time", header: t("history.time"), cell: (entry) => <AdminDateTime value={entry.occurred_at} /> },
          { id: "group", header: t("history.group"), cell: (entry) => t(`groups.${entry.group}.title`) },
          {
            id: "parameter",
            header: t("history.parameter"),
            cell: (entry) => <span className="block max-w-[28ch] whitespace-normal break-words">{t(`fields.${entry.key}.label`)}</span>,
          },
          {
            id: "change",
            header: t("history.change"),
            cell: (entry) => {
              const field = fieldOf(entry.key);
              const from = entry.previous === null ? t("history.firstValue") : formatValue(field, entry.previous);
              const to = entry.next === null ? t("history.removedValue") : formatValue(field, entry.next);
              return <span className="whitespace-nowrap text-admin-number-md">{`${from} → ${to}`}</span>;
            },
          },
          { id: "actor", header: t("history.actor"), cell: (entry) => entry.actor?.name ?? t("history.unknownActor") },
        ]}
      />
      {entries.length > RECENT_COUNT && (
        <div className="border-t border-admin-border px-admin-md py-admin-sm">
          <button type="button" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll} className={adminButtonVariants({ variant: "ghost" })}>
            {showAll ? t("history.less", { count: RECENT_COUNT }) : t("history.all", { count: entries.length })}
          </button>
        </div>
      )}
    </DetailSection>
  );
}
