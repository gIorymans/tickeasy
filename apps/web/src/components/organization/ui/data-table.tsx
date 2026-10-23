"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { TableSort } from "@/hooks/use-table-sort";
import { cn } from "@/lib/cn";

export interface DataTableColumn<Row> {
  id: string;
  header: string;
  /** Numbers and money align right with tabular figures; text and status align left. */
  align?: "start" | "end";
  /** Whether pressing the header sorts by this column. Not every column can be sorted. */
  isSortable?: boolean;
  cell: (row: Row) => ReactNode;
  /** Value of this column in the total row, e.g. a sum of tickets or money. */
  total?: ReactNode;
}

interface DataTableProps<Row> {
  /** Table name for assistive tech; visible when `isCaptionVisible`. */
  caption: string;
  isCaptionVisible?: boolean;
  columns: DataTableColumn<Row>[];
  rows: readonly Row[];
  getRowKey: (row: Row) => string;
  sort?: TableSort | null;
  onSortChange?: (columnId: string) => void;
  /** First cell of the total row; the row is shown when any column has a `total`. */
  totalLabel?: string;
  /** Phone behaviour, see `StackLayout`. */
  phoneLayout: StackLayout<Row> | { type: "scroll" };
  /**
   * Sticky offset of the header row, e.g. `ORG_BELOW_EVENT_TABS_TOP_CLASS` inside an event
   * profile, so the header sticks under the workspace chrome.
   */
  stickyTopClassName: string;
  /** Pagination or other controls under the table. */
  footer?: ReactNode;
}

/**
 * How the table behaves below 768px (ORGANIZATION_DESIGN.md, data tables):
 * - `stack`: object tables (events, members, codes) become stacked rows: name and status on
 *   the first line, key figures on the second.
 * - `scroll` (`{ type: "scroll" }`): multi-column figure tables (statements, sales per day)
 *   keep the table, scroll sideways inside their frame and keep the first column pinned.
 */
export interface StackLayout<Row> {
  type: "stack";
  /** Dense object records may place each field on its own label/value grid row. */
  fieldLayout?: "inline" | "rows";
  title: (row: Row) => ReactNode;
  status?: (row: Row) => ReactNode;
  /** Column ids shown on the second line, in order. */
  figureColumnIds: string[];
}

const CELL_PADDING = "px-md";

// Figures never wrap, so thousands stay on one line and columns line up.
function alignClass(align: "start" | "end" | undefined): string {
  return align === "end" ? "text-right whitespace-nowrap" : "text-left";
}

/**
 * Ledger-style data table (`data-table-head`, `data-table-row`, `data-table-total`): sticky
 * header, horizontal rules only, right-aligned tabular figures, optional total row with a 2px
 * rule, sortable columns announced through `aria-sort`.
 */
export function DataTable<Row>({
  caption,
  isCaptionVisible = false,
  columns,
  rows,
  getRowKey,
  sort = null,
  onSortChange,
  totalLabel,
  phoneLayout,
  stickyTopClassName,
  footer,
}: DataTableProps<Row>) {
  const t = useTranslations("OrgTable");
  const hasTotal = columns.some((column) => column.total !== undefined);
  const isScroll = phoneLayout.type === "scroll";
  const pinFirstColumn = (index: number) =>
    isScroll && index === 0 ? "sticky left-0 bg-surface md:static" : "";

  return (
    <div className="flex flex-col bg-surface">
      {phoneLayout.type === "stack" && (
        <StackedRows
          caption={caption}
          columns={columns}
          rows={rows}
          getRowKey={getRowKey}
          layout={phoneLayout}
          totalLabel={hasTotal ? totalLabel : undefined}
        />
      )}
      <div
        className={cn(
          isScroll ? "overflow-x-auto md:overflow-x-visible" : "hidden md:block",
        )}
      >
        <table className="w-full border-collapse text-table-cell">
          <caption className={isCaptionVisible ? "p-md text-left text-headline-sm text-ink" : "sr-only"}>
            {caption}
          </caption>
          <thead>
            <tr>
              {columns.map((column, index) => {
                const isSorted = sort?.columnId === column.id;
                const ariaSort = isSorted ? sort.direction : column.isSortable ? "none" : undefined;
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={ariaSort}
                    className={cn(
                      "h-tap-min border-b border-border-strong bg-surface text-label-md whitespace-nowrap text-ink-muted md:sticky md:z-10",
                      stickyTopClassName,
                      CELL_PADDING,
                      alignClass(column.align),
                      pinFirstColumn(index),
                    )}
                  >
                    {column.isSortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(column.id)}
                        aria-label={t("sortBy", { column: column.header })}
                        className={cn(
                          "inline-flex h-tap-min items-center gap-xs",
                          column.align === "end" && "flex-row-reverse",
                          isSorted && "text-ink",
                        )}
                      >
                        <span>{column.header}</span>
                        {isSorted &&
                          (sort.direction === "ascending" ? (
                            <ArrowUp aria-hidden size={16} strokeWidth={1.75} />
                          ) : (
                            <ArrowDown aria-hidden size={16} strokeWidth={1.75} />
                          ))}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={getRowKey(row)} className="group h-table-row border-b border-border hover:bg-neutral">
                {columns.map((column, index) => {
                  const Cell = index === 0 ? "th" : "td";
                  return (
                    <Cell
                      key={column.id}
                      scope={index === 0 ? "row" : undefined}
                      className={cn(
                        "py-sm font-normal text-ink",
                        CELL_PADDING,
                        alignClass(column.align),
                        pinFirstColumn(index),
                        isScroll && index === 0 && "group-hover:bg-neutral",
                      )}
                    >
                      {column.cell(row)}
                    </Cell>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {hasTotal && (
            <tfoot>
              <tr className="border-t-2 border-border-strong text-price-md">
                {columns.map((column, index) => {
                  const Cell = index === 0 ? "th" : "td";
                  return (
                    <Cell
                      key={column.id}
                      scope={index === 0 ? "row" : undefined}
                      className={cn(
                        "py-md text-ink",
                        CELL_PADDING,
                        alignClass(column.align),
                        pinFirstColumn(index),
                      )}
                    >
                      {index === 0 && column.total === undefined ? totalLabel : column.total}
                    </Cell>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {footer}
    </div>
  );
}

interface StackedRowsProps<Row> {
  caption: string;
  columns: DataTableColumn<Row>[];
  rows: readonly Row[];
  getRowKey: (row: Row) => string;
  layout: StackLayout<Row>;
  totalLabel?: string;
}

/** Phone rendering of an object table: one stacked row per object. */
function StackedRows<Row>({ caption, columns, rows, getRowKey, layout, totalLabel }: StackedRowsProps<Row>) {
  const figureColumns = layout.figureColumnIds
    .map((id) => columns.find((column) => column.id === id))
    .filter((column): column is DataTableColumn<Row> => column !== undefined);

  return (
    <ul aria-label={caption} className="md:hidden">
      {rows.map((row) => (
        <li key={getRowKey(row)} className="flex flex-col gap-xs border-b border-border p-lg">
          <div className="flex items-start justify-between gap-md">
            <div className="min-w-0 text-label-lg text-ink">{layout.title(row)}</div>
            {layout.status?.(row)}
          </div>
          <dl className={cn("gap-x-lg gap-y-xs text-body-sm text-ink tabular-nums", layout.fieldLayout === "rows" ? "flex flex-col" : "flex flex-wrap")}>
            {figureColumns.map((column) => (
              <div key={column.id} className={layout.fieldLayout === "rows" ? "grid min-w-0 grid-cols-3 items-start gap-md" : "flex gap-xs"}>
                <dt className="text-ink-muted">{column.header}</dt>
                <dd className={layout.fieldLayout === "rows" ? "col-span-2 min-w-0 break-words" : undefined}>{column.cell(row)}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
      {totalLabel && (
        <li className="flex flex-col gap-xs border-t-2 border-border-strong p-lg text-price-md">
          <p className="text-ink">{totalLabel}</p>
          <dl className="flex flex-wrap gap-x-lg gap-y-xs text-ink">
            {figureColumns
              .filter((column) => column.total !== undefined)
              .map((column) => (
                <div key={column.id} className="flex gap-xs">
                  <dt className="text-body-sm text-ink-muted">{column.header}</dt>
                  <dd>{column.total}</dd>
                </div>
              ))}
          </dl>
        </li>
      )}
    </ul>
  );
}
