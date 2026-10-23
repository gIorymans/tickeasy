import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface DetailColumn<Row> {
  id: string;
  header: string;
  align?: "start" | "end";
  cell: (row: Row) => ReactNode;
}

interface DetailTableProps<Row> {
  caption: string;
  columns: DetailColumn<Row>[];
  rows: readonly Row[];
  getRowKey: (row: Row) => string;
  /** Sentence shown instead of an empty table. */
  emptyMessage: string;
}

/**
 * Read-only table of a detail page section: a table from 768px, a stacked list of label/value
 * pairs below, so a phone never scrolls sideways. The first column is the row title.
 */
export function DetailTable<Row>({ caption, columns, rows, getRowKey, emptyMessage }: DetailTableProps<Row>) {
  if (rows.length === 0) {
    return <p className="px-admin-lg py-admin-md text-admin-body-md text-admin-ink-muted">{emptyMessage}</p>;
  }
  const [first, ...rest] = columns;
  return (
    <>
      <table className="w-full border-collapse text-admin-body-md max-md:hidden">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={cn(
                  "h-admin-row-head border-b border-admin-border-strong bg-admin-table-header px-admin-md text-admin-table-head whitespace-nowrap text-admin-ink-muted",
                  column.align === "end" ? "text-right" : "text-left",
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getRowKey(row)}>
              {columns.map((column, index) => (
                <td
                  key={column.id}
                  className={cn(
                    "h-admin-row border-b border-admin-border px-admin-md align-middle text-admin-ink",
                    column.align === "end" ? "text-right whitespace-nowrap" : "text-left",
                    index > 0 && "whitespace-nowrap",
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul aria-label={caption} className="divide-y divide-admin-border md:hidden">
        {rows.map((row) => (
          <li key={getRowKey(row)} className="flex flex-col gap-admin-sm p-admin-md">
            <div className="min-w-0 text-admin-body-md break-words text-admin-ink">{first.cell(row)}</div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-admin-md gap-y-admin-xs text-admin-body-sm">
              {rest.map((column) => (
                <div key={column.id} className="contents">
                  <dt className="text-admin-ink-muted">{column.header}</dt>
                  <dd className="min-w-0 text-right text-admin-ink">{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

interface DetailSectionProps {
  title: string;
  /** Short figure after the title, e.g. "4 thành viên". */
  meta?: string;
  /** One link or button on the right of the title. */
  action?: ReactNode;
  /** Table sections sit flush with the border; text sections get padding. */
  flush?: boolean;
  children: ReactNode;
}

/** A titled block of the organization detail page. */
export function DetailSection({ title, meta, action, flush = false, children }: DetailSectionProps) {
  return (
    <section className="flex min-w-0 flex-col rounded-admin-md border border-admin-border bg-admin-surface">
      <div className="flex flex-wrap items-center justify-between gap-admin-sm border-b border-admin-border px-admin-lg py-admin-md">
        <h2 className="text-admin-title-sm text-admin-ink">
          {title}
          {meta && <span className="ml-admin-sm text-admin-body-md text-admin-ink-muted">{meta}</span>}
        </h2>
        {action}
      </div>
      <div className={cn("min-w-0", !flush && "p-admin-lg")}>{children}</div>
    </section>
  );
}

/** Label/value grid used inside text sections. */
export function DetailFields({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-1 gap-y-admin-md text-admin-body-md sm:grid-cols-[minmax(8rem,auto)_minmax(0,1fr)] sm:gap-x-admin-lg">
      {children}
    </dl>
  );
}

export function DetailField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-admin-xs sm:col-span-2 sm:grid sm:grid-cols-subgrid">
      <dt className="text-admin-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-admin-ink">{children}</dd>
    </div>
  );
}
