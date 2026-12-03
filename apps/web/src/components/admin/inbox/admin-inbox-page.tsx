"use client";

import { ArrowRight, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { DEFAULT_SLA_DUE_SOON_HOURS, getSlaState } from "@/lib/admin/sla";
import { ORGANIZER_APPLICATION_TONE, SETTLEMENT_TONE } from "@/lib/admin/status";
import {
  useInboxEvents,
  useInboxOrganizers,
  useInboxSettlements,
} from "@/hooks/use-admin-inbox";
import type {
  InboxEventRow,
  InboxOrganizerRow,
  InboxSettlementRow,
} from "@/services/admin-inbox-service";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";

// ---------------------------------------------------------------------------
// Shared layout pieces
// ---------------------------------------------------------------------------

/** Wrapper của mỗi bảng ngắn: `panel` với border, rounded-md, nền trắng */
function InboxPanel({
  title,
  viewAllHref,
  viewAllLabel,
  empty,
  isPending,
  isError,
  onRetry,
  children,
}: {
  title: string;
  viewAllHref: string;
  viewAllLabel: string;
  empty: string;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  children?: ReactNode;
}) {
  const tTable = useTranslations("AdminUi.table");
  const tConfirm = useTranslations("AdminUi.confirm");
  const hasRows = !!children;

  return (
    <section className="flex flex-col overflow-clip rounded-admin-md border border-admin-border bg-admin-surface">
      {/* Panel header */}
      <div className="flex items-center justify-between border-b border-admin-border px-admin-lg py-admin-md">
        <h2 className="text-admin-title-sm text-admin-ink">{title}</h2>
        <Link
          href={viewAllHref}
          className="inline-flex items-center gap-admin-xs text-admin-body-sm text-admin-ink-muted underline-offset-4 hover:text-admin-ink hover:underline"
        >
          {viewAllLabel}
          <ArrowRight aria-hidden size={14} strokeWidth={1.75} />
        </Link>
      </div>

      {/* Body */}
      {isPending ? (
        <div role="status" className="px-admin-lg py-admin-md">
          <span className="sr-only">{tTable("loading")}</span>
          <span aria-hidden className="block h-16 rounded-admin-sm bg-admin-table-header" />
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between gap-admin-md px-admin-lg py-admin-md">
          <p className="text-admin-body-md text-admin-danger">{tConfirm("failed")}</p>
          <button
            type="button"
            onClick={onRetry}
            className={adminButtonVariants({ variant: "secondary" })}
          >
            {tTable("retry")}
          </button>
        </div>
      ) : hasRows ? (
        children
      ) : (
        <p className="px-admin-lg py-admin-md text-admin-body-md text-admin-ink-muted">{empty}</p>
      )}
    </section>
  );
}

/** Wrapper <table> dùng chung cho 3 bảng */
function InboxTable({
  caption,
  head,
  body,
}: {
  caption: string;
  head: ReactNode;
  body: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>{head}</tr>
        </thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  );
}

const TH =
  "h-admin-row-head border-b border-admin-border-strong bg-admin-table-header px-admin-md text-admin-table-head text-admin-ink-muted whitespace-nowrap first:rounded-tl-none last:rounded-tr-none";
const TD = "h-admin-row border-b border-admin-border px-admin-md align-middle text-admin-table-cell last:border-b-0";

/** SLA cell nhỏ gọn dùng trong bảng */
function SlaDueCell({ dueAt, nowMs }: { dueAt: string; nowMs: number }) {
  const t = useTranslations("AdminUi.sla");
  const state = getSlaState(dueAt, nowMs, DEFAULT_SLA_DUE_SOON_HOURS);

  if (state.tone === "due") {
    return (
      <span className="text-admin-number-md whitespace-nowrap text-admin-ink-muted">
        {t("due", { days: state.days })}
      </span>
    );
  }
  if (state.tone === "dueSoon") {
    return (
      <span className="text-admin-number-total whitespace-nowrap text-admin-warning">
        {t("dueSoon", { hours: state.hours })}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-admin-xs text-admin-number-total whitespace-nowrap text-admin-danger">
      <TriangleAlert aria-hidden size={14} strokeWidth={1.75} />
      {state.unit === "days"
        ? t("overdueDays", { days: state.value })
        : t("overdueHours", { hours: state.value })}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Table 1 – Hồ sơ ban tổ chức & thay đổi pháp lý
// ---------------------------------------------------------------------------

function OrganizerTable({ rows, nowMs }: { rows: InboxOrganizerRow[]; nowMs: number }) {
  const t = useTranslations("AdminInbox");

  if (rows.length === 0) return null;

  return (
    <InboxTable
      caption={t("organizerTable.caption")}
      head={
        <>
          <th className={cn(TH, "w-2/5")}>{t("organizerTable.legalName")}</th>
          <th className={cn(TH, "hidden md:table-cell")}>{t("organizerTable.type")}</th>
          <th className={cn(TH, "hidden sm:table-cell")}>{t("organizerTable.requestType")}</th>
          <th className={cn(TH, "hidden lg:table-cell")}>{t("organizerTable.submittedAt")}</th>
          <th className={cn(TH, "text-right")}>{t("organizerTable.sla")}</th>
          <th className={cn(TH)}>{t("organizerTable.status")}</th>
        </>
      }
      body={rows.map((row) => (
        <OrganizerRow key={`${row.requestType}:${row.id}`} row={row} nowMs={nowMs} />
      ))}
    />
  );
}

function OrganizerRow({ row, nowMs }: { row: InboxOrganizerRow; nowMs: number }) {
  const t = useTranslations("AdminInbox");
  const tStatus = useTranslations("AdminStatus.organizerApplication");

  const detailHref =
    row.requestType === "NEW_APPLICATION"
      ? `${ADMIN_ROUTES.organizerApplications}/${row.id}`
      : `${ADMIN_ROUTES.legalChanges}/${row.id}`;

  const requestTypeLabel: Record<typeof row.requestType, string> = {
    NEW_APPLICATION: t("organizerTable.requestNew"),
    LEGAL_CHANGE: t("organizerTable.requestLegal"),
    BANK_CHANGE: t("organizerTable.requestBank"),
  };

  const orgTypeLabel =
    row.orgType === "INDIVIDUAL"
      ? t("organizerTable.individual")
      : row.orgType === "BUSINESS"
        ? t("organizerTable.business")
        : "-";

  return (
    <tr className="group/row bg-admin-surface text-admin-table-cell transition-colors duration-100 hover:bg-admin-row-hover">
      {/* Tên pháp lý - link */}
      <th
        scope="row"
        className={cn(TD, "w-2/5 max-w-0 font-normal")}
      >
        <Link
          href={detailHref}
          title={row.legalName}
          className="block truncate rounded-admin-sm text-admin-ink underline-offset-4 hover:underline"
        >
          {row.legalName}
        </Link>
      </th>
      {/* Loại tổ chức */}
      <td className={cn(TD, "hidden md:table-cell text-admin-ink-muted")}>{orgTypeLabel}</td>
      {/* Loại yêu cầu */}
      <td className={cn(TD, "hidden sm:table-cell whitespace-nowrap")}>{requestTypeLabel[row.requestType]}</td>
      {/* Ngày nộp */}
      <td className={cn(TD, "hidden lg:table-cell text-admin-number-md text-admin-ink-muted whitespace-nowrap")}>
        {row.submittedAt ? formatDate(row.submittedAt) : <span className="text-admin-ink-subtle">-</span>}
      </td>
      {/* Hạn SLA */}
      <td className={cn(TD, "text-right")}>
        {row.slaDueAt ? <SlaDueCell dueAt={row.slaDueAt} nowMs={nowMs} /> : <span className="text-admin-ink-subtle">-</span>}
      </td>
      {/* Trạng thái */}
      <td className={TD}>
        <AdminStatusTag
          tone={ORGANIZER_APPLICATION_TONE[row.status]}
          label={tStatus(row.status)}
        />
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Table 2 – Sự kiện chờ duyệt
// ---------------------------------------------------------------------------

function EventTable({ rows }: { rows: InboxEventRow[] }) {
  const t = useTranslations("AdminInbox");

  if (rows.length === 0) return null;

  return (
    <InboxTable
      caption={t("eventTable.caption")}
      head={
        <>
          <th className={cn(TH, "w-2/5")}>{t("eventTable.eventName")}</th>
          <th className={cn(TH, "hidden md:table-cell")}>{t("eventTable.organizer")}</th>
          <th className={cn(TH)}>{t("eventTable.reviewType")}</th>
          <th className={cn(TH, "hidden lg:table-cell")}>{t("eventTable.nearestShow")}</th>
          <th className={cn(TH)}>{t("eventTable.status")}</th>
        </>
      }
      body={rows.map((row) => (
        <EventRow key={`${row.reviewType}:${row.id}`} row={row} />
      ))}
    />
  );
}

function EventRow({ row }: { row: InboxEventRow }) {
  const t = useTranslations("AdminInbox");

  const reviewTypeLabel: Record<typeof row.reviewType, string> = {
    NEW_EVENT: t("eventTable.newEvent"),
    IMPORTANT_CHANGE: t("eventTable.importantChange"),
  };

  const statusTone = "info" as const;
  const statusLabel = row.status === "REVIEWING"
    ? t("eventTable.statusReviewing")
    : t("eventTable.statusSubmitted");

  return (
    <tr className="group/row bg-admin-surface text-admin-table-cell transition-colors duration-100 hover:bg-admin-row-hover">
      {/* Tên sự kiện */}
      <th scope="row" className={cn(TD, "w-2/5 max-w-0 font-normal")}>
        <Link
          href={`${ADMIN_ROUTES.eventReviews}/${row.id}`}
          title={row.eventName}
          className="block truncate rounded-admin-sm text-admin-ink underline-offset-4 hover:underline"
        >
          {row.eventName}
        </Link>
      </th>
      {/* Ban tổ chức */}
      <td className={cn(TD, "hidden md:table-cell max-w-[200px] truncate text-admin-ink-muted")}>
        {row.organizerName}
      </td>
      {/* Loại yêu cầu */}
      <td className={cn(TD, "whitespace-nowrap")}>{reviewTypeLabel[row.reviewType]}</td>
      {/* Suất diễn gần nhất */}
      <td className={cn(TD, "hidden lg:table-cell text-admin-number-md text-admin-ink-muted whitespace-nowrap")}>
        {row.nearestPerformanceAt ? formatDate(row.nearestPerformanceAt) : <span className="text-admin-ink-subtle">-</span>}
      </td>
      {/* Trạng thái */}
      <td className={TD}>
        <AdminStatusTag tone={statusTone} label={statusLabel} />
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Table 3 – Quyết toán
// ---------------------------------------------------------------------------

function SettlementTable({ rows, nowMs }: { rows: InboxSettlementRow[]; nowMs: number }) {
  const t = useTranslations("AdminInbox");

  if (rows.length === 0) return null;

  return (
    <InboxTable
      caption={t("settlementTable.caption")}
      head={
        <>
          <th className={cn(TH, "w-2/5")}>{t("settlementTable.eventName")}</th>
          <th className={cn(TH, "hidden md:table-cell")}>{t("settlementTable.organizer")}</th>
          <th className={cn(TH, "hidden lg:table-cell text-right")}>{t("settlementTable.netRevenue")}</th>
          <th className={cn(TH, "text-right")}>{t("settlementTable.payoutDue")}</th>
          <th className={cn(TH)}>{t("settlementTable.status")}</th>
        </>
      }
      body={rows.map((row) => (
        <SettlementRow key={row.id} row={row} nowMs={nowMs} />
      ))}
    />
  );
}

function SettlementRow({ row, nowMs }: { row: InboxSettlementRow; nowMs: number }) {
  const tStatus = useTranslations("AdminStatus.settlement");

  return (
    <tr className="group/row bg-admin-surface text-admin-table-cell transition-colors duration-100 hover:bg-admin-row-hover">
      {/* Tên sự kiện */}
      <th scope="row" className={cn(TD, "w-2/5 max-w-0 font-normal")}>
        <Link
          href={`${ADMIN_ROUTES.settlements}/${row.id}`}
          title={row.eventName}
          className="block truncate rounded-admin-sm text-admin-ink underline-offset-4 hover:underline"
        >
          {row.eventName}
        </Link>
      </th>
      {/* Ban tổ chức */}
      <td className={cn(TD, "hidden md:table-cell max-w-[180px] truncate text-admin-ink-muted")}>
        {row.organizerName}
      </td>
      {/* Doanh thu ròng */}
      <td className={cn(TD, "hidden lg:table-cell text-right text-admin-number-md whitespace-nowrap")}>
        {formatMoney(row.netRevenue)}
      </td>
      {/* Hạn giải ngân (như SLA) */}
      <td className={cn(TD, "text-right")}>
        {row.payoutDueAt ? <SlaDueCell dueAt={row.payoutDueAt} nowMs={nowMs} /> : <span className="text-admin-ink-subtle">-</span>}
      </td>
      {/* Trạng thái */}
      <td className={TD}>
        <AdminStatusTag
          tone={SETTLEMENT_TONE[row.status]}
          label={tStatus(row.status)}
        />
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Định dạng ngày: "17/10/2026" – dùng Asia/Ho_Chi_Minh */
function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(iso));
}

/** Định dạng tiền VND */
function formatMoney(amount: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

// ---------------------------------------------------------------------------
// Main export – AdminInboxPage
// ---------------------------------------------------------------------------

/**
 * "Việc cần xử lý" – trang mặc định sau khi đăng nhập (TASK 03, ADMIN_DESIGN.md Layout).
 * Ba bảng ngắn xếp dọc: hồ sơ ban tổ chức, sự kiện, quyết toán.
 * Không lời chào, không biểu đồ, không thẻ chỉ số.
 */
export function AdminInboxPage() {
  const t = useTranslations("AdminInbox");
  const tPages = useTranslations("AdminPages");
  const [nowMs] = useState(() => Date.now());

  const organizers = useInboxOrganizers();
  const events = useInboxEvents();
  const settlements = useInboxSettlements();

  const organizerRows = organizers.data?.rows ?? [];
  const organizerTotal = organizers.data?.total ?? 0;
  const eventRows = events.data?.rows ?? [];
  const eventTotal = events.data?.total ?? 0;
  const settlementRows = settlements.data?.rows ?? [];
  const settlementTotal = settlements.data?.total ?? 0;

  return (
    <AdminPage>
      <AdminPageHeader title={tPages("inbox")} />

      {/* Bảng 1 – Hồ sơ ban tổ chức & thay đổi pháp lý */}
      <InboxPanel
        title={t("organizerPanel.title")}
        viewAllHref={ADMIN_ROUTES.organizerApplications}
        viewAllLabel={t("viewAll", { count: organizerTotal })}
        empty={t("organizerPanel.empty")}
        isPending={organizers.isPending}
        isError={organizers.isError}
        onRetry={() => void organizers.refetch()}
      >
        {organizerRows.length > 0 ? <OrganizerTable rows={organizerRows} nowMs={nowMs} /> : undefined}
      </InboxPanel>

      {/* Bảng 2 – Sự kiện chờ duyệt */}
      <InboxPanel
        title={t("eventPanel.title")}
        viewAllHref={ADMIN_ROUTES.eventReviews}
        viewAllLabel={t("viewAll", { count: eventTotal })}
        empty={t("eventPanel.empty")}
        isPending={events.isPending}
        isError={events.isError}
        onRetry={() => void events.refetch()}
      >
        {eventRows.length > 0 ? <EventTable rows={eventRows} /> : undefined}
      </InboxPanel>

      {/* Bảng 3 – Quyết toán */}
      <InboxPanel
        title={t("settlementPanel.title")}
        viewAllHref={ADMIN_ROUTES.settlements}
        viewAllLabel={t("viewAll", { count: settlementTotal })}
        empty={t("settlementPanel.empty")}
        isPending={settlements.isPending}
        isError={settlements.isError}
        onRetry={() => void settlements.refetch()}
      >
        {settlementRows.length > 0 ? <SettlementTable rows={settlementRows} nowMs={nowMs} /> : undefined}
      </InboxPanel>
    </AdminPage>
  );
}
