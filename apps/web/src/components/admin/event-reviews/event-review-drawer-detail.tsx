"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { AdminCode, AdminDateTime } from "@/components/admin/ui/admin-cells";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useEventReview } from "@/hooks/use-admin-review";
import { EVENT_REVIEW_TONE, EVENT_REVIEW_TYPE_TONE } from "@/lib/admin/status";
import type { EventReviewDetailDto, EventReviewRowDto } from "@/types/admin";

/** Same label column in every group, so the values line up down the whole drawer. */
const GRID = "grid grid-cols-[9.5rem_minmax(0,1fr)] gap-x-admin-md gap-y-admin-sm text-admin-body-md";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-admin-sm border-t border-admin-border pt-admin-md first:border-t-0 first:pt-0">
      <h3 className="text-admin-label-md font-semibold text-admin-ink">{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-admin-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-admin-ink">{children}</dd>
    </>
  );
}

/**
 * Quick look of one review row, grouped as general, schedule, tickets, sales setup and handling.
 * Row fields show at once; the rest comes from the review detail, read only while the drawer is open.
 */
export function EventReviewDrawerDetail({ row, isMine }: { row: EventReviewRowDto; isMine: boolean }) {
  const t = useTranslations("AdminEventReviews");
  const tStatus = useTranslations("AdminStatus.eventReview");
  const tTable = useTranslations("AdminUi.table");
  const { formatMoney } = useAdminFormatters();
  const query = useEventReview(row.id);
  const detail = query.data ?? null;
  const pending = query.isPending ? <span className="text-admin-ink-muted">…</span> : null;

  return (
    <div className="flex flex-col gap-admin-lg">
      <div className="flex flex-wrap items-center gap-admin-sm">
        <AdminStatusTag tone={EVENT_REVIEW_TONE[row.status]} label={tStatus(row.status)} />
        <AdminStatusTag tone={EVENT_REVIEW_TYPE_TONE[row.review_type]} label={t(`types.${row.review_type}`)} />
      </div>

      {row.change_summary && <AdminNotice tone="warning" message={row.change_summary} />}
      {detail?.organizer_status === "LOCKED" && <AdminNotice tone="danger" message={t("drawer.organizerLocked")} />}
      {detail?.is_sales_paused && <AdminNotice tone="warning" message={t("drawer.salesPaused")} />}
      {query.isError && <AdminNotice tone="warning" message={t("drawer.detailError")} />}

      <Group title={t("drawer.groupGeneral")}>
        <dl className={GRID}>
          <Row label={t("drawer.eventCode")}>
            <span className="group/row break-all"><AdminCode value={row.id} /></span>
          </Row>
          <Row label={t("drawer.organizer")}><span className="font-medium">{row.organizer_name}</span></Row>
          <Row label={t("drawer.category")}>{detail?.category_name || pending || row.category_name}</Row>
          <Row label={t("drawer.venue")}>{row.venue_name}, {row.city_name}</Row>
        </dl>
      </Group>

      <Group title={t("drawer.groupSchedule")}>
        <dl className={GRID}>
          <Row label={t("drawer.submittedAt")}><AdminDateTime value={row.submitted_at} /></Row>
          <Row label={t("drawer.salePeriod")}>
            {row.sale_start_at ? <AdminDateTime value={row.sale_start_at} /> : "—"}
            {" – "}
            {detail?.sale_end_at ? <AdminDateTime value={detail.sale_end_at} /> : pending ?? "—"}
          </Row>
          <Row label={`${t("drawer.sessions")} (${row.session_count})`}>
            {detail ? <SessionList event={detail} /> : pending ?? <AdminDateTime value={row.nearest_performance_at} />}
          </Row>
        </dl>
      </Group>

      <Group title={t("drawer.groupTickets")}>
        <dl className={GRID}>
          <Row label={t("drawer.totalCapacity")}><span className="tabular-nums">{row.total_capacity.toLocaleString()}</span></Row>
          <Row label={t("drawer.priceRange")}>
            <span className="tabular-nums">{formatMoney(row.min_price)} – {formatMoney(row.max_price)}</span>
          </Row>
        </dl>
        {detail && detail.ticket_classes.length > 0 && (
          <ul className="divide-y divide-admin-border rounded-admin-md border border-admin-border">
            {detail.ticket_classes.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-admin-md p-admin-md text-admin-body-sm">
                <span className="flex min-w-0 flex-col">
                  <span className="break-words font-medium text-admin-ink">{item.name}</span>
                  {item.zone_name && <span className="break-words text-admin-ink-muted">{item.zone_name}</span>}
                </span>
                <span className="flex shrink-0 flex-col items-end tabular-nums">
                  <span className="font-medium text-admin-ink">{formatMoney(item.price)}</span>
                  <span className="text-admin-ink-muted">{t("drawer.quantity", { count: item.total_quantity.toLocaleString() })}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Group>

      <Group title={t("drawer.groupPolicy")}>
        <dl className={GRID}>
          <Row label={t("drawer.seatMap")}>
            {detail
              ? detail.seat_map
                ? `${detail.seat_map.name} · ${detail.seat_map.zones.map((zone) => zone.name).join(", ")}`
                : t("drawer.noSeatMap")
              : pending}
          </Row>
          <Row label={t("drawer.refundPolicy")}>
            {detail ? (
              detail.refund_policy.type === "NO_REFUND" ? (
                t("drawer.noRefund")
              ) : (
                <ul className="flex flex-col gap-admin-xs">
                  {detail.refund_policy.tiers.map((tier) => (
                    <li key={tier.min_days_before}>
                      {t("drawer.refundTier", { days: tier.min_days_before, percent: tier.refund_percent })}
                    </li>
                  ))}
                </ul>
              )
            ) : (
              pending
            )}
          </Row>
          <Row label={t("drawer.feeRate")}>
            {detail ? <span className="tabular-nums">{detail.fee_rate.rate_percent}%</span> : pending}
          </Row>
        </dl>
      </Group>

      <Group title={t("drawer.groupHandling")}>
        <dl className={GRID}>
          {detail?.change_reason && <Row label={t("drawer.changeReason")}>{detail.change_reason}</Row>}
          {detail?.review_note && <Row label={t("drawer.reviewNote")}>{detail.review_note}</Row>}
          <Row label={t("drawer.assignee")}>
            {row.assignee ? (
              isMine ? <span className="font-medium">{tTable("mine")}</span> : row.assignee.name
            ) : (
              <span className="text-admin-ink-muted">{t("drawer.unassigned")}</span>
            )}
          </Row>
        </dl>
      </Group>
    </div>
  );
}

function SessionList({ event }: { event: EventReviewDetailDto }) {
  const t = useTranslations("AdminEventReviews.drawer");
  const sessions = [...event.sessions].sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1));
  if (sessions.length === 0) return <>—</>;
  return (
    <ul className="flex flex-col gap-admin-xs">
      {sessions.map((session) => (
        <li key={session.id}>
          <AdminDateTime value={session.starts_at} />
          {" – "}
          <AdminDateTime value={session.ends_at} />
          {session.status === "CANCELLED" && <span className="text-admin-danger"> ({t("sessionCancelled")})</span>}
        </li>
      ))}
    </ul>
  );
}
