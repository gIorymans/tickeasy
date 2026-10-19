"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useOrgFormatters } from "@/hooks/use-org-formatters";

/** Rows per page of every workspace table (ORGANIZATION_DESIGN.md, data tables). */
export const ORG_TABLE_PAGE_SIZE = 50;

interface TablePaginationProps {
  /** 1-based page, as in the response `meta.page`. */
  page: number;
  /** `meta.total`. */
  total: number;
  pageSize?: number;
  /** Translated unit of the rows, e.g. "vé". */
  itemLabel: string;
  onPageChange: (page: number) => void;
  isDisabled?: boolean;
}

/** "1-50 trên 12.000 vé" with previous and next page buttons. */
export function TablePagination({
  page,
  total,
  pageSize = ORG_TABLE_PAGE_SIZE,
  itemLabel,
  onPageChange,
  isDisabled = false,
}: TablePaginationProps) {
  const t = useTranslations("OrgTable");
  const { formatCount } = useOrgFormatters();
  if (total === 0) return null;

  const pageCount = Math.max(Math.ceil(total / pageSize), 1);
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const buttonClass =
    "inline-flex size-tap-min items-center justify-center rounded-sm text-ink disabled:cursor-not-allowed disabled:text-ink-muted";

  return (
    <nav aria-label={t("paginationLabel")} className="flex items-center justify-between gap-md px-md py-sm">
      <p className="text-body-sm text-ink-muted tabular-nums">
        {t("range", {
          from: formatCount(from),
          to: formatCount(to),
          total: formatCount(total),
          item: itemLabel,
        })}
      </p>
      <div className="flex items-center gap-xs">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={isDisabled || page <= 1}
          aria-label={t("previousPage")}
          className={buttonClass}
        >
          <ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={isDisabled || page >= pageCount}
          aria-label={t("nextPage")}
          className={buttonClass}
        >
          <ChevronRight aria-hidden size={20} strokeWidth={1.75} />
        </button>
      </div>
    </nav>
  );
}
