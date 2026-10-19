"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { ADMIN_PAGE_SIZES } from "@/config/admin-ui";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { cn } from "@/lib/cn";
import { ADMIN_CONTROL_HEIGHT_CLASS, ADMIN_ICON_CONTROL_CLASS } from "./admin-button-variants";

interface AdminPaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

/** `pagination`: "1-50 trong 1.284", rows per page (25, 50, 100), previous and next page. */
export function AdminPagination({ page, pageSize, total, onPageChange, onPageSizeChange }: AdminPaginationProps) {
  const t = useTranslations("AdminUi.pagination");
  const { formatCount } = useAdminFormatters();
  const sizeId = useId();
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const iconButton = cn(
    "inline-flex items-center justify-center rounded-admin-sm text-admin-ink hover:bg-admin-row-hover disabled:cursor-not-allowed disabled:text-admin-ink-subtle disabled:hover:bg-transparent",
    ADMIN_ICON_CONTROL_CLASS,
  );

  return (
    <nav
      aria-label={t("label")}
      className="flex min-h-admin-tap-min flex-wrap items-center justify-end gap-x-admin-lg gap-y-admin-xs px-admin-xs text-admin-number-md text-admin-ink-muted"
    >
      <div className="flex items-center gap-admin-sm">
        <label htmlFor={sizeId}>{t("pageSize")}</label>
        <select
          id={sizeId}
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          className={cn(
            "rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-sm text-admin-ink",
            ADMIN_CONTROL_HEIGHT_CLASS,
          )}
        >
          {ADMIN_PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </div>
      <p aria-live="polite">
        {t("range", { from: formatCount(from), to: formatCount(to), total: formatCount(total) })}
      </p>
      <div className="flex items-center gap-admin-xs">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label={t("previous")}
          className={iconButton}
        >
          <ChevronLeft aria-hidden size={16} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= lastPage}
          aria-label={t("next")}
          className={iconButton}
        >
          <ChevronRight aria-hidden size={16} strokeWidth={1.75} />
        </button>
      </div>
    </nav>
  );
}
