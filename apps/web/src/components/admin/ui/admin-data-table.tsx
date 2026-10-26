"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { ADMIN_CONTROL_MIN_HEIGHT_CLASS, adminButtonVariants } from "./admin-button-variants";
import { AdminNotice } from "./admin-notice";

export interface AdminColumn<Row> {
  id: string;
  header: string;
  /** Text and status tags align left; numbers, money and actions align right. */
  align?: "start" | "end";
  /** Sort key sent to the list query; the column is sortable when set. */
  sortKey?: string;
  /** Secondary column, hidden from 768px to 1279px (ADMIN_DESIGN.md Layout, breakpoints). */
  isSecondary?: boolean;
  /**
   * Width class of the identifier (first) column, as a share of the table (`w-1/6`); two fifths
   * when unset. A fixed length collapses, since the cell needs `max-w-0` to cut long text.
   */
  widthClass?: string;
  cell: (row: Row) => ReactNode;
}

export type AdminTableState =
  | { status: "loading" }
  | { status: "error"; message: string; onRetry: () => void }
  | { status: "ready" };

interface AdminDataTableProps<Row> {
  /** Table name for assistive tech. */
  caption: string;
  /** The first column is the record identifier and opens it. */
  columns: AdminColumn<Row>[];
  rows: readonly Row[];
  state: AdminTableState;
  getRowKey: (row: Row) => string;
  /** Plain identifier text, shown in full on hover when the cell is cut. */
  getRowLabel: (row: Row) => string;
  /** Detail page of a row; the identifier is a link to it. */
  getRowHref: (row: Row) => string;
  /** When set, the identifier opens the quick-look drawer instead and the drawer links the page. */
  onPreviewRow?: (row: Row) => void;
  /** Row currently open in the drawer (`table-row-selected`). */
  activeRowKey?: string | null;
  /** Rows handled by the signed-in admin (`table-row-mine`); the page also writes "Bạn đang xử lý". */
  isMine?: (row: Row) => boolean;
  sort?: { key: string; direction: "asc" | "desc" };
  onSort?: (sortKey: string) => void;
  /** Row selection, only for exporting data: never for approving, rejecting, locking or paying. */
  selection?: { selectedKeys: ReadonlySet<string>; onChange: (keys: Set<string>) => void };
  /** Shown instead of the rows when there are none: one sentence and one action. */
  empty: { message: string; action?: ReactNode };
  /** Phones: identifier, up to three more fields and the status tag per stacked row. */
  phone: { fieldColumnIds: string[]; statusColumnId: string };
  /** `j` / `k` move between rows and `Enter` opens one; enable it on one table per page. */
  keyboardNavigation?: boolean;
  /** Pagination under the table; hidden while the list failed to load, since there is no count. */
  footer?: ReactNode;
}

const SKELETON_ROWS = 8;
const PHONE_MAX_FIELDS = 3;

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * Admin data table (ADMIN_DESIGN.md Components, table): sticky header under the app bar, sorting
 * by header with `aria-sort`, left-aligned text and right-aligned figures, identifier first and
 * cut after one line, static skeleton rows while loading, a one-sentence empty state and a
 * region-only error. Below 768px the rows become a stacked list.
 */
export function AdminDataTable<Row>(props: AdminDataTableProps<Row>) {
  const {
    caption,
    columns,
    rows,
    state,
    getRowKey,
    selection,
    keyboardNavigation = false,
    footer,
  } = props;
  const t = useTranslations("AdminUi.table");
  // Identifier controls by layout and row key, so j/k can walk the visible ones in DOM order.
  const primaryRefs = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    if (!keyboardNavigation) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "j" && event.key !== "k") return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (isTypingTarget(event.target) || document.querySelector("[role=dialog]")) return;
      // Only the visible layout (table from 768px, stacked list below) takes part.
      const targets = [...primaryRefs.current.values()]
        .filter((element) => element.offsetParent !== null)
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      if (targets.length === 0) return;
      event.preventDefault();
      const current = targets.findIndex((element) => element === document.activeElement);
      const next =
        current === -1
          ? 0
          : Math.min(targets.length - 1, Math.max(0, current + (event.key === "j" ? 1 : -1)));
      targets[next].focus();
      targets[next].scrollIntoView({ block: "nearest" });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [keyboardNavigation]);

  const allKeys = rows.map(getRowKey);
  const selectedOnPage = selection ? allKeys.filter((key) => selection.selectedKeys.has(key)).length : 0;

  const body = (() => {
    if (state.status === "error") {
      return (
        <div className="p-admin-lg">
          <AdminNotice
            tone="danger"
            message={state.message}
            action={
              <button type="button" onClick={state.onRetry} className={adminButtonVariants({ variant: "secondary" })}>
                {t("retry")}
              </button>
            }
          />
        </div>
      );
    }
    if (state.status === "ready" && rows.length === 0) {
      return (
        <div className="flex flex-col items-start gap-admin-md p-admin-lg">
          <p className="text-admin-body-md text-admin-ink-muted">{props.empty.message}</p>
          {props.empty.action}
        </div>
      );
    }
    return null;
  })();

  const register = (id: string) => (element: HTMLElement | null) => {
    if (!element) return;
    primaryRefs.current.set(id, element);
    return () => {
      primaryRefs.current.delete(id);
    };
  };

  return (
    <div className="flex flex-col">
      {/* `overflow-clip` rounds the corners without becoming a scroll container, so the header stays sticky. */}
      <div className="overflow-clip rounded-admin-md border border-admin-border bg-admin-surface">
        <table className="hidden w-full border-separate border-spacing-0 md:table" aria-busy={state.status === "loading"}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {selection && (
                <th scope="col" className={cn(HEAD_CELL, "w-admin-control")}>
                  <input
                    type="checkbox"
                    aria-label={t("selectPage")}
                    checked={rows.length > 0 && selectedOnPage === rows.length}
                    ref={(element) => {
                      if (element) element.indeterminate = selectedOnPage > 0 && selectedOnPage < rows.length;
                    }}
                    onChange={(event) => {
                      const next = new Set(selection.selectedKeys);
                      allKeys.forEach((key) => (event.target.checked ? next.add(key) : next.delete(key)));
                      selection.onChange(next);
                    }}
                    className="size-admin-lg accent-admin-ink"
                  />
                </th>
              )}
              {columns.map((column) => (
                <HeaderCell key={column.id} column={column} sort={props.sort} onSort={props.onSort} />
              ))}
            </tr>
          </thead>
          {body === null && (
            <tbody>
              {state.status === "loading"
                ? Array.from({ length: SKELETON_ROWS }, (_, index) => (
                    <tr key={index}>
                      {selection && <td className={BODY_CELL} />}
                      {columns.map((column) => (
                        <td key={column.id} className={cn(BODY_CELL, column.isSecondary && "md:max-xl:hidden")}>
                          <span aria-hidden className="block h-admin-lg rounded-admin-sm bg-admin-table-header" />
                        </td>
                      ))}
                    </tr>
                  ))
                : rows.map((row) => (
                    <TableRow
                      key={getRowKey(row)}
                      row={row}
                      props={props}
                      registerPrimary={register(`table:${getRowKey(row)}`)}
                    />
                  ))}
            </tbody>
          )}
        </table>
        {state.status === "loading" && <p role="status" className="sr-only">{t("loading")}</p>}
        {body && <div className="md:border-t md:border-admin-border">{body}</div>}
        {body === null && (
          <PhoneList
            props={props}
            registerPrimary={(key) => register(`phone:${key}`)}
          />
        )}
      </div>
      {state.status !== "error" && footer}
    </div>
  );
}

const HEAD_CELL =
  "sticky top-admin-app-bar z-10 h-admin-row-head whitespace-nowrap border-b border-admin-border-strong bg-admin-table-header px-admin-md text-admin-table-head text-admin-ink-muted";
// Figures, codes and tags stay on one line; only the identifier is cut (with an ellipsis).
const BODY_CELL = "h-admin-row border-b border-admin-border px-admin-md align-middle whitespace-nowrap";

function HeaderCell<Row>({
  column,
  sort,
  onSort,
}: {
  column: AdminColumn<Row>;
  sort?: { key: string; direction: "asc" | "desc" };
  onSort?: (sortKey: string) => void;
}) {
  const t = useTranslations("AdminUi.table");
  const isSorted = column.sortKey !== undefined && sort?.key === column.sortKey;
  const ariaSort = isSorted ? (sort?.direction === "asc" ? "ascending" : "descending") : undefined;
  const alignClass = column.align === "end" ? "text-right" : "text-left";
  const SortIcon = !isSorted ? ArrowUpDown : sort?.direction === "asc" ? ArrowUp : ArrowDown;

  return (
    <th
      scope="col"
      aria-sort={column.sortKey ? (ariaSort ?? "none") : undefined}
      className={cn(HEAD_CELL, alignClass, column.isSecondary && "md:max-xl:hidden")}
    >
      {column.sortKey && onSort ? (
        <button
          type="button"
          onClick={() => onSort(column.sortKey ?? "")}
          aria-label={t("sortBy", { column: column.header })}
          className={cn(
            "inline-flex items-center gap-admin-xs rounded-admin-sm hover:text-admin-ink",
            column.align === "end" && "flex-row-reverse",
            isSorted && "text-admin-ink",
          )}
        >
          <span>{column.header}</span>
          <SortIcon aria-hidden size={16} strokeWidth={1.75} className={isSorted ? undefined : "text-admin-ink-subtle"} />
        </button>
      ) : (
        column.header
      )}
    </th>
  );
}

function rowBackground<Row>(row: Row, props: AdminDataTableProps<Row>, key: string): string {
  if (props.activeRowKey === key) return "bg-admin-row-selected";
  if (props.isMine?.(row)) return "bg-admin-marker text-admin-on-marker";
  return "bg-admin-surface hover:bg-admin-row-hover";
}

/**
 * Identifier of a row: a link to its page, or a button opening the drawer. The table cuts it
 * after one line; the phone list allows two, since similar long names would otherwise read the same.
 */
function PrimaryControl<Row>({
  row,
  props,
  register,
  isTwoLines = false,
  className,
}: {
  row: Row;
  props: AdminDataTableProps<Row>;
  register: (element: HTMLElement | null) => (() => void) | undefined;
  isTwoLines?: boolean;
  className?: string;
}) {
  const label = props.getRowLabel(row);
  const content = props.columns[0].cell(row);
  const controlClass = cn(
    "block max-w-full rounded-admin-sm text-left text-admin-ink underline-offset-4 hover:underline",
    className,
  );
  // Cut on an inner box: clipping the control itself would show the next line in its padding.
  const text = <span className={isTwoLines ? "line-clamp-2" : "block truncate"}>{content}</span>;
  if (props.onPreviewRow) {
    const onPreview = props.onPreviewRow;
    return (
      <button type="button" ref={register} title={label} onClick={() => onPreview(row)} className={controlClass}>
        {text}
      </button>
    );
  }
  return (
    <Link ref={register} href={props.getRowHref(row)} title={label} className={controlClass}>
      {text}
    </Link>
  );
}

function TableRow<Row>({
  row,
  props,
  registerPrimary,
}: {
  row: Row;
  props: AdminDataTableProps<Row>;
  registerPrimary: (element: HTMLElement | null) => (() => void) | undefined;
}) {
  const t = useTranslations("AdminUi.table");
  const key = props.getRowKey(row);
  const rest = props.columns.slice(1);
  const { selection } = props;

  return (
    <tr className={cn("group/row text-admin-table-cell transition-colors duration-100 ease-out", rowBackground(row, props, key))}>
      {selection && (
        <td className={BODY_CELL}>
          <input
            type="checkbox"
            aria-label={t("selectRow", { name: props.getRowLabel(row) })}
            checked={selection.selectedKeys.has(key)}
            onChange={(event) => {
              const next = new Set(selection.selectedKeys);
              if (event.target.checked) next.add(key);
              else next.delete(key);
              selection.onChange(next);
            }}
            className="size-admin-lg accent-admin-ink"
          />
        </td>
      )}
      {/* `max-w-0` with a share of the width lets the identifier cut after one line. */}
      <th scope="row" className={cn(BODY_CELL, props.columns[0].widthClass ?? "w-2/5", "max-w-0 text-left font-normal")}>
        <PrimaryControl row={row} props={props} register={registerPrimary} />
      </th>
      {rest.map((column) => (
        <td
          key={column.id}
          className={cn(
            BODY_CELL,
            column.align === "end" ? "text-right" : "text-left",
            column.isSecondary && "md:max-xl:hidden",
          )}
        >
          {column.cell(row)}
        </td>
      ))}
    </tr>
  );
}

function PhoneList<Row>({
  props,
  registerPrimary,
}: {
  props: AdminDataTableProps<Row>;
  registerPrimary: (key: string) => (element: HTMLElement | null) => (() => void) | undefined;
}) {
  const t = useTranslations("AdminUi.table");
  const { rows, columns, phone, state, selection } = props;
  const statusColumn = columns.find((column) => column.id === phone.statusColumnId);
  const fieldColumns = phone.fieldColumnIds
    .slice(0, PHONE_MAX_FIELDS)
    .map((id) => columns.find((column) => column.id === id))
    .filter((column): column is AdminColumn<Row> => column !== undefined);

  if (state.status === "loading") {
    return (
      <ul aria-hidden className="md:hidden">
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index} className="flex flex-col gap-admin-sm border-b border-admin-border p-admin-md last:border-b-0">
            <span className="block h-admin-lg w-2/3 rounded-admin-sm bg-admin-table-header" />
            <span className="block h-admin-lg w-1/2 rounded-admin-sm bg-admin-table-header" />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="md:hidden" aria-label={props.caption}>
      {rows.map((row) => {
        const key = props.getRowKey(row);
        return (
          <li
            key={key}
            className={cn(
              "group/row flex flex-col gap-admin-xs border-b border-admin-border p-admin-md last:border-b-0",
              ADMIN_CONTROL_MIN_HEIGHT_CLASS,
              rowBackground(row, props, key),
            )}
          >
            <div className="flex items-center gap-admin-sm">
              {selection && (
                <input
                  type="checkbox"
                  aria-label={t("selectRow", { name: props.getRowLabel(row) })}
                  checked={selection.selectedKeys.has(key)}
                  onChange={(event) => {
                    const next = new Set(selection.selectedKeys);
                    if (event.target.checked) next.add(key);
                    else next.delete(key);
                    selection.onChange(next);
                  }}
                  className="size-admin-lg shrink-0 accent-admin-ink"
                />
              )}
              <div className="min-w-0 flex-1 text-admin-label-md">
                <PrimaryControl
                  row={row}
                  props={props}
                  register={registerPrimary(key)}
                  isTwoLines
                  className="min-h-admin-tap-min py-admin-xs"
                />
              </div>
              {statusColumn && <div className="shrink-0">{statusColumn.cell(row)}</div>}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-admin-md gap-y-admin-xs text-admin-body-sm">
              {fieldColumns.map((column) => (
                <div key={column.id} className="contents">
                  <dt className="text-admin-ink-subtle">{column.header}</dt>
                  <dd className="min-w-0 text-admin-ink">{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
