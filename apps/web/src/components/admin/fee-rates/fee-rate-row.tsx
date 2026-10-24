"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { formatFeeRateInput } from "@/lib/admin/fee-rate";
import { cn } from "@/lib/cn";
import type { FeeRateSettingDto } from "@/types/admin";

export const SMALL_BUTTON = "h-8 px-admin-sm";

/** Column widths shared by a zone's header and its rows, so they line up from `md`. */
export const ROW_GRID = {
  event: "md:grid-cols-[minmax(0,2fr)_10rem_minmax(0,1.2fr)_auto]",
  organization: "md:grid-cols-[minmax(0,1.4fr)_10rem_minmax(0,1.6fr)_minmax(0,1.1fr)_auto]",
  platform: "md:grid-cols-[minmax(0,2fr)_10rem_minmax(0,1.2fr)_auto]",
} as const;

/** Column titles above the rows; on a phone each cell carries its own label instead. */
export function RowHeader({ grid, labels }: { grid: string; labels: string[] }) {
  return (
    <div
      aria-hidden
      className={cn(
        "hidden gap-admin-md border-b border-admin-border bg-admin-table-header px-admin-lg py-admin-sm text-admin-label-sm text-admin-ink-muted md:grid",
        grid,
      )}
    >
      {labels.map((label, index) => (
        <span key={index} className={index === labels.length - 1 ? "text-right" : undefined}>
          {label}
        </span>
      ))}
    </div>
  );
}

/** A cell with its column name shown only on a phone, where the header row is hidden. */
export function Cell({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-admin-xs", className)}>
      <span className="text-admin-label-sm text-admin-ink-muted md:sr-only">{label}</span>
      {children}
    </div>
  );
}

/** "4,5%" with how it compares to the platform rate; "5% → 4,5%" once edited. */
export function RateValue({ savedBp, currentBp, platformBp, compare = true }: { savedBp: number | null; currentBp: number | null; platformBp: number; compare?: boolean }) {
  const t = useTranslations("AdminFeeRates.compare");
  const locale = useLocale();
  const { formatFeeRate } = useAdminFormatters();
  if (currentBp === null) return <span className="text-admin-body-md text-admin-ink-muted">-</span>;
  const diff = currentBp - platformBp;
  const points = formatFeeRateInput(Math.abs(diff), locale);
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-admin-title-sm text-admin-ink">
        {savedBp !== null && savedBp !== currentBp && (
          <>
            <s className="font-normal text-admin-ink-muted">{formatFeeRate(savedBp)}</s>
            <span aria-hidden className="px-1 font-normal text-admin-ink-muted">
              →
            </span>
          </>
        )}
        {formatFeeRate(currentBp)}
      </span>
      {compare && (
        <span className="text-admin-body-sm text-admin-ink-muted">
          {diff === 0 ? t("equal") : diff < 0 ? t("lower", { diff: points }) : t("higher", { diff: points })}
        </span>
      )}
    </span>
  );
}

/** Date and author of a saved rate, or "after saving" for a pending one. */
export function Effective({ setting, changed }: { setting: FeeRateSettingDto | null; changed: boolean }) {
  const t = useTranslations("AdminFeeRates");
  const { formatDateTime } = useAdminFormatters();
  if (changed || !setting) return <span className="text-admin-body-sm text-admin-warning">{t("effectivePending")}</span>;
  return (
    <span className="flex flex-col text-admin-body-sm text-admin-ink-muted">
      <span className="text-admin-number-md text-admin-ink">{formatDateTime(setting.effective_at)}</span>
      <span className="break-words">{setting.updated_by?.name ?? "-"}</span>
    </span>
  );
}

/** "Mới" or "Đã sửa" beside the row name. */
export function RowTags({ isNew, changed }: { isNew: boolean; changed: boolean }) {
  const t = useTranslations("AdminFeeRates.row");
  if (isNew) return <AdminStatusTag tone="info" label={t("new")} />;
  return changed ? <AdminStatusTag tone="warning" label={t("changed")} /> : null;
}

interface RowButtonsProps {
  name: string;
  open: boolean;
  changed: boolean;
  removed: boolean;
  /** False for the platform rate, which always exists. */
  removable?: boolean;
  disabled: boolean;
  onEdit: () => void;
  onDone: () => void;
  onUndo: () => void;
  onRemove?: () => void;
}

/** Sửa / Xong, Hoàn tác once changed, and Xóa for an own rate. */
export function RowButtons({ name, open, changed, removed, removable = true, disabled, onEdit, onDone, onUndo, onRemove }: RowButtonsProps) {
  const t = useTranslations("AdminFeeRates");
  const ghost = cn(adminButtonVariants({ variant: "ghost" }), SMALL_BUTTON);
  return (
    <div className="col-span-2 flex flex-wrap gap-admin-xs max-md:order-last md:col-span-1 md:justify-end">
      {!removed &&
        (open ? (
          <button type="button" onClick={onDone} disabled={disabled} aria-label={t("row.doneLabel", { name })} className={cn(adminButtonVariants({ variant: "secondary" }), SMALL_BUTTON)}>
            {t("row.done")}
          </button>
        ) : (
          <button type="button" onClick={onEdit} disabled={disabled} aria-label={t("row.editLabel", { name })} className={cn(adminButtonVariants({ variant: "secondary" }), SMALL_BUTTON)}>
            {t("row.edit")}
          </button>
        ))}
      {changed && (
        <button type="button" onClick={onUndo} disabled={disabled} aria-label={t("rowActions.undoLabel", { name })} className={ghost}>
          {t("rowActions.undo")}
        </button>
      )}
      {removable && !removed && onRemove && (
        <button type="button" onClick={onRemove} disabled={disabled} aria-label={t("rowActions.removeLabel", { name })} className={ghost}>
          {t("rowActions.remove")}
        </button>
      )}
    </div>
  );
}

/** Row container: highlighted while its fields are open, faded once marked for removal. */
export function RowShell({ grid, open, removed, children }: { grid: string; open: boolean; removed: boolean; children: ReactNode }) {
  return (
    <li
      className={cn(
        "grid grid-cols-2 gap-admin-md border-t border-admin-border px-admin-lg py-admin-md first:border-t-0 md:items-start",
        grid,
        open && "bg-admin-row-selected",
        removed && "text-admin-ink-muted",
      )}
    >
      {children}
    </li>
  );
}
