"use client";

import { AlertCircle, Calendar, CheckCircle2, DollarSign, Info, ShieldAlert, Tag, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { AdminCode, AdminDateTime } from "@/components/admin/ui/admin-cells";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { cn } from "@/lib/cn";
import type {
  EventImpactSummaryDto,
  EventReviewDetailDto,
  EventVersionSnapshotDto,
} from "@/types/admin";

interface EventChangeDiffProps {
  event: EventReviewDetailDto;
  current: EventVersionSnapshotDto;
  impact?: EventImpactSummaryDto;
  changeReason?: string;
}

const sameInstant = (a: string | null, b: string | null) => (a && b ? Date.parse(a) === Date.parse(b) : a === b);

function SaleWindow({ from, to }: { from: string | null; to: string | null }) {
  return (
    <span>
      <AdminDateTime value={from} /> – <AdminDateTime value={to} />
    </span>
  );
}

/** One field of the comparison; the proposed value is highlighted only when it differs. */
function ChangeRow({ label, changed, current, proposed }: { label: string; changed: boolean; current: ReactNode; proposed: ReactNode }) {
  const tImportant = useTranslations("AdminEventReviewDetail.importantChange");
  return (
    <tr className="hover:bg-admin-row-hover">
      <th scope="row" className="px-admin-md py-3 text-admin-ink-muted font-normal align-top">
        {label}
      </th>
      <td className="px-admin-md py-3 text-admin-ink align-top">{current}</td>
      <td className={cn("px-admin-md py-3 align-top", changed ? "bg-admin-marker text-admin-on-marker font-medium" : "text-admin-ink")}>
        <div className="flex flex-col gap-1">
          {changed && <span className="text-admin-label-sm font-bold uppercase tracking-wider text-admin-ink">[{tImportant("changed")}]</span>}
          {proposed}
        </div>
      </td>
    </tr>
  );
}

/**
 * Screen Duyệt thay đổi quan trọng (TASK 09).
 * Hiển thị so sánh hai cột "Đang hiển thị" và "Đề xuất".
 * Chỉ đánh dấu dạ quang các trường thuộc nhóm phải duyệt lại:
 * 1. Tên sự kiện
 * 2. Địa điểm
 * 3. Lịch suất diễn (hoặc thêm/hủy suất)
 * 4. Tăng giá vé
 * 5. Giảm tổng số vé
 * 6. Thêm hạng vé mới
 * 7. Chính sách hoàn vé
 */
export function EventChangeDiff({
  event,
  current,
  impact,
  changeReason,
}: EventChangeDiffProps) {
  const t = useTranslations("AdminEventReviewDetail");
  const tImportant = useTranslations("AdminEventReviewDetail.importantChange");
  const { formatMoney } = useAdminFormatters();

  // Diff checks for general fields
  const isNameChanged = event.event_name !== current.event_name;
  const isVenueChanged =
    event.venue_name !== current.venue_name || event.city_name !== current.city_name;
  const isRefundChanged =
    event.refund_policy.type !== current.refund_policy.type ||
    (event.refund_policy.type === "TIME_BASED" &&
      current.refund_policy.type === "TIME_BASED" &&
      JSON.stringify(event.refund_policy.tiers) !== JSON.stringify(current.refund_policy.tiers));

  return (
    <div className="flex flex-col gap-admin-xl">
      {/* Thông báo bắt buộc: Phiên bản đang hiển thị vẫn bán bình thường & Tỷ lệ phí không đổi */}
      <div className="flex flex-col gap-admin-sm">
        <AdminNotice
          tone="info"
          message={tImportant("noticeActiveVersion")}
        />
        <div className="flex flex-wrap items-center justify-between gap-admin-sm rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md text-admin-body-md text-admin-ink">
          <div className="flex items-center gap-2">
            <Info size={18} className="text-admin-info shrink-0" />
            <span>
              {tImportant("feeRateLockedNotice", { rate: event.fee_rate.rate_percent })}
            </span>
          </div>
          <span className="rounded-admin-sm bg-admin-info-surface px-2 py-0.5 text-admin-label-sm font-semibold text-admin-info">
            Cố định {event.fee_rate.rate_percent}%
          </span>
        </div>
      </div>

      {/* Lý do thay đổi do Ban tổ chức đã nhập */}
      <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
        <h2 className="mb-admin-sm text-admin-title-sm text-admin-ink flex items-center gap-2">
          <Info size={18} className="text-admin-info" />
          {tImportant("reasonTitle")}
        </h2>
        <div className="rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md text-admin-body-md text-admin-ink leading-relaxed">
          {changeReason || event.change_summary || tImportant("noReason")}
        </div>
      </section>

      {/* Số liệu ảnh hưởng: Số vé đã bán của suất diễn hoặc hạng vé bị thay đổi */}
      {impact && (
        <section className="rounded-admin-md border border-admin-warning/50 bg-admin-warning-surface/30 p-admin-lg">
          <div className="flex flex-wrap items-center justify-between gap-admin-sm mb-admin-md">
            <h2 className="text-admin-title-sm text-admin-ink flex items-center gap-2">
              <Users size={18} className="text-admin-warning" />
              {tImportant("impactTitle")}
            </h2>
            <span className="rounded-admin-sm bg-admin-warning-surface px-2.5 py-1 text-admin-label-sm font-bold text-admin-warning border border-admin-warning/40">
              {impact.total_tickets_sold.toLocaleString()} vé đã bán chịu ảnh hưởng
            </span>
          </div>

          <p className="text-admin-body-md text-admin-ink-muted mb-admin-md">
            {tImportant("impactSummary", { count: impact.total_tickets_sold.toLocaleString() })}
          </p>

          <div className="grid grid-cols-1 gap-admin-md md:grid-cols-2">
            {/* Suất diễn bị ảnh hưởng */}
            <div className="rounded-admin-sm border border-admin-border bg-admin-surface p-admin-md">
              <h3 className="text-admin-label-md text-admin-ink-muted mb-admin-sm font-semibold">
                {tImportant("affectedSessions")}
              </h3>
              <ul className="flex flex-col gap-admin-xs text-admin-body-sm text-admin-ink">
                {impact.affected_sessions.map((item) => (
                  <li key={item.session_id} className="flex items-start justify-between gap-2 border-b border-admin-border/50 pb-1.5 last:border-b-0">
                    <div>
                      <span className="font-medium">Suất {item.session_no}:</span>{" "}
                      <span className="text-admin-ink-muted"><AdminDateTime value={item.change_description || null} /></span>
                    </div>
                    <span className="shrink-0 rounded-admin-sm bg-admin-surface-sunken px-2 py-0.5 font-mono font-semibold text-admin-ink text-admin-label-sm border border-admin-border">
                      {item.tickets_sold.toLocaleString()} vé
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Hạng vé bị ảnh hưởng */}
            {impact.affected_ticket_classes.length > 0 && (
            <div className="rounded-admin-sm border border-admin-border bg-admin-surface p-admin-md">
              <h3 className="text-admin-label-md text-admin-ink-muted mb-admin-sm font-semibold">
                {tImportant("affectedTicketClasses")}
              </h3>
              <ul className="flex flex-col gap-admin-xs text-admin-body-sm text-admin-ink">
                {impact.affected_ticket_classes.map((item) => (
                  <li key={item.ticket_class_id} className="flex items-start justify-between gap-2 border-b border-admin-border/50 pb-1.5 last:border-b-0">
                    <div>
                      <span className="font-medium">{item.name}:</span>{" "}
                      <span className="text-admin-ink-muted">{item.change_description}</span>
                    </div>
                    <span className="shrink-0 rounded-admin-sm bg-admin-surface-sunken px-2 py-0.5 font-mono font-semibold text-admin-ink text-admin-label-sm border border-admin-border">
                      {item.tickets_sold.toLocaleString()} vé
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            )}
          </div>
        </section>
      )}

      {/* BẢNG SO SÁNH HAI CỘT: "Đang hiển thị" và "Đề xuất" */}
      <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
        <div className="mb-admin-lg">
          <h2 className="text-admin-title-md text-admin-ink">
            {tImportant("diffTitle")}
          </h2>
          <p className="mt-1 text-admin-body-sm text-admin-ink-muted">
            {tImportant("diffDescription")}
          </p>
        </div>

        <div className="overflow-x-auto rounded-admin-sm border border-admin-border">
          <table className="w-full border-separate border-spacing-0 text-left text-admin-body-md">
            <thead>
              <tr className="border-b border-admin-border-strong bg-admin-table-header text-admin-table-head text-admin-ink-muted">
                <th scope="col" className="w-1/4 border-b border-admin-border-strong px-admin-md py-2.5">
                  Trường thông tin
                </th>
                <th scope="col" className="w-[37.5%] border-b border-admin-border-strong px-admin-md py-2.5">
                  Đang hiển thị
                </th>
                <th scope="col" className="w-[37.5%] border-b border-admin-border-strong px-admin-md py-2.5">
                  Đề xuất thay đổi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-admin-border">
              {/* 1. Tên sự kiện */}
              <tr className="hover:bg-admin-row-hover">
                <th scope="row" className="px-admin-md py-3 text-admin-ink-muted font-normal align-top">
                  Tên sự kiện
                </th>
                <td className="px-admin-md py-3 text-admin-ink align-top">
                  {current.event_name}
                </td>
                <td
                  className={cn(
                    "px-admin-md py-3 align-top",
                    isNameChanged
                      ? "bg-admin-marker text-admin-on-marker font-medium"
                      : "text-admin-ink",
                  )}
                >
                  <div className="flex flex-col gap-1">
                    {isNameChanged && (
                      <span className="text-admin-label-sm font-bold uppercase tracking-wider text-admin-ink">
                        [Đã đổi]
                      </span>
                    )}
                    <span>{event.event_name}</span>
                  </div>
                </td>
              </tr>

              {/* 2. Địa điểm tổ chức */}
              <tr className="hover:bg-admin-row-hover">
                <th scope="row" className="px-admin-md py-3 text-admin-ink-muted font-normal align-top">
                  Địa điểm & Thành phố
                </th>
                <td className="px-admin-md py-3 text-admin-ink align-top">
                  {current.venue_name}, {current.city_name}
                </td>
                <td
                  className={cn(
                    "px-admin-md py-3 align-top",
                    isVenueChanged
                      ? "bg-admin-marker text-admin-on-marker font-medium"
                      : "text-admin-ink",
                  )}
                >
                  <div className="flex flex-col gap-1">
                    {isVenueChanged && (
                      <span className="text-admin-label-sm font-bold uppercase tracking-wider text-admin-ink">
                        [Đã đổi]
                      </span>
                    )}
                    <span>
                      {event.venue_name}, {event.city_name}
                    </span>
                  </div>
                </td>
              </tr>

              {current.category_name !== undefined && (
                <ChangeRow label={tImportant("category")} changed={event.category_name !== current.category_name} current={current.category_name} proposed={event.category_name} />
              )}
              <ChangeRow
                label={tImportant("saleWindow")}
                changed={!sameInstant(current.sale_start_at, event.sale_start_at) || !sameInstant(current.sale_end_at, event.sale_end_at)}
                current={<SaleWindow from={current.sale_start_at} to={current.sale_end_at} />}
                proposed={<SaleWindow from={event.sale_start_at} to={event.sale_end_at} />}
              />

              {/* 3. Lịch suất diễn (hoặc thêm / hủy suất) */}
              <tr className="hover:bg-admin-row-hover">
                <th scope="row" className="px-admin-md py-3 text-admin-ink-muted font-normal align-top">
                  <div className="flex items-center gap-1.5 font-medium text-admin-ink">
                    <Calendar size={16} className="text-admin-info shrink-0" />
                    Lịch suất diễn ({event.sessions.length} suất)
                  </div>
                </th>
                <td className="px-admin-md py-3 text-admin-ink align-top">
                  <div className="flex flex-col gap-admin-sm">
                    {current.sessions.map((s) => (
                      <div key={s.id} className="rounded-admin-sm border border-admin-border/70 p-2 bg-admin-surface-sunken">
                        <div className="font-semibold text-admin-body-sm text-admin-ink">
                          Suất {s.session_no}
                        </div>
                        <div className="font-mono text-admin-body-xs text-admin-ink-muted mt-0.5">
                          <AdminDateTime value={s.starts_at} /> – <AdminDateTime value={s.ends_at} />
                        </div>
                        {s.check_in_starts_at && (
                          <div className="text-admin-body-xs text-admin-ink-subtle mt-0.5">
                            Soát vé từ: <AdminDateTime value={s.check_in_starts_at} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </td>
                <td className="px-admin-md py-3 align-top">
                  <div className="flex flex-col gap-admin-sm">
                    {event.sessions.map((s) => {
                      const existing = current.sessions.find((old) => old.session_no === s.session_no);
                      const isNewSession = !existing;
                      const isTimeChanged = existing && existing.starts_at !== s.starts_at;

                      return (
                        <div
                          key={s.id}
                          className={cn(
                            "rounded-admin-sm border p-2",
                            isNewSession
                              ? "bg-admin-marker text-admin-on-marker border-admin-marker-strong"
                              : isTimeChanged
                                ? "bg-admin-marker/60 text-admin-on-marker border-admin-border"
                                : "bg-admin-surface-sunken border-admin-border/70 text-admin-ink",
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-admin-body-sm">
                              Suất {s.session_no}
                            </span>
                            {isNewSession && (
                              <span className="rounded-admin-sm bg-admin-marker-strong px-1.5 py-0.5 text-admin-label-sm font-bold text-admin-ink">
                                [Thêm suất mới]
                              </span>
                            )}
                            {isTimeChanged && (
                              <span className="rounded-admin-sm bg-admin-marker-strong px-1.5 py-0.5 text-admin-label-sm font-bold text-admin-ink">
                                [Đã đổi giờ]
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-admin-body-xs mt-0.5">
                            <AdminDateTime value={s.starts_at} /> – <AdminDateTime value={s.ends_at} />
                          </div>
                          {s.check_in_starts_at && (
                            <div className="text-admin-body-xs mt-0.5">
                              Soát vé: <AdminDateTime value={s.check_in_starts_at} />
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Kiểm tra suất bị hủy */}
                    {current.sessions
                      .filter((old) => !event.sessions.some((s) => s.session_no === old.session_no))
                      .map((cancelled) => (
                        <div
                          key={cancelled.id}
                          className="rounded-admin-sm border border-admin-danger/50 bg-admin-danger-surface p-2 text-admin-danger"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-admin-body-sm">
                              Suất {cancelled.session_no}
                            </span>
                            <span className="rounded-admin-sm bg-admin-danger text-white px-1.5 py-0.5 text-admin-label-sm font-bold">
                              [Hủy suất diễn]
                            </span>
                          </div>
                          <div className="font-mono text-admin-body-xs mt-0.5">
                            <AdminDateTime value={cancelled.starts_at} />
                          </div>
                        </div>
                      ))}
                  </div>
                </td>
              </tr>

              {/* 4. Hạng vé & Bảng giá: Tăng giá, Giảm số lượng, Thêm hạng mới */}
              <tr className="hover:bg-admin-row-hover">
                <th scope="row" className="px-admin-md py-3 text-admin-ink-muted font-normal align-top">
                  <div className="flex items-center gap-1.5 font-medium text-admin-ink">
                    <Tag size={16} className="text-admin-info shrink-0" />
                    Hạng vé & Giá vé
                  </div>
                </th>
                <td className="px-admin-md py-3 text-admin-ink align-top">
                  <div className="flex flex-col gap-admin-sm">
                    {current.ticket_classes.map((tc) => (
                      <div key={tc.id} className="rounded-admin-sm border border-admin-border/70 p-2 bg-admin-surface-sunken">
                        <div className="flex items-center justify-between font-semibold text-admin-body-sm">
                          <span>{tc.name}</span>
                          <span className="font-mono">{formatMoney(tc.price)}</span>
                        </div>
                        <div className="text-admin-body-xs text-admin-ink-muted mt-0.5">
                          Số lượng: {tc.total_quantity.toLocaleString()} vé · Tối đa {tc.max_per_order}/đơn
                        </div>
                      </div>
                    ))}
                  </div>
                </td>
                <td className="px-admin-md py-3 align-top">
                  <div className="flex flex-col gap-admin-sm">
                    {event.ticket_classes.map((tc) => {
                      const oldTc = current.ticket_classes.find((item) => item.name === tc.name || item.id === tc.id);
                      const isNewClass = !oldTc;
                      const isPriceIncreased = oldTc && tc.price > oldTc.price;
                      const isQuotaDecreased = oldTc && tc.total_quantity < oldTc.total_quantity;

                      const isChanged = isNewClass || isPriceIncreased || isQuotaDecreased;

                      return (
                        <div
                          key={tc.id}
                          className={cn(
                            "rounded-admin-sm border p-2",
                            isChanged
                              ? "bg-admin-marker text-admin-on-marker border-admin-marker-strong"
                              : "bg-admin-surface-sunken border-admin-border/70 text-admin-ink",
                          )}
                        >
                          <div className="flex items-center justify-between font-semibold text-admin-body-sm">
                            <div className="flex items-center gap-1.5">
                              <span>{tc.name}</span>
                              {isNewClass && (
                                <span className="rounded-admin-sm bg-admin-marker-strong px-1.5 py-0.5 text-admin-label-sm font-bold text-admin-ink">
                                  [Hạng mới]
                                </span>
                              )}
                            </div>
                            <span className="font-mono">
                              {formatMoney(tc.price)}
                              {isPriceIncreased && oldTc && (
                                <span className="ml-1 text-admin-label-sm font-bold text-admin-ink">
                                  (+{formatMoney(tc.price - oldTc.price)})
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="text-admin-body-xs mt-0.5 flex items-center justify-between">
                            <span>
                              Số lượng: {tc.total_quantity.toLocaleString()} vé
                              {isQuotaDecreased && oldTc && (
                                <span className="ml-1 font-bold">
                                  (Giảm {oldTc.total_quantity - tc.total_quantity} vé)
                                </span>
                              )}
                            </span>
                            <span className="text-admin-ink-subtle">
                              Tối đa {tc.max_per_order}/đơn
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </td>
              </tr>

              {/* 5. Chính sách hoàn vé */}
              <tr className="hover:bg-admin-row-hover">
                <th scope="row" className="px-admin-md py-3 text-admin-ink-muted font-normal align-top">
                  <div className="flex items-center gap-1.5 font-medium text-admin-ink">
                    <ShieldAlert size={16} className="text-admin-info shrink-0" />
                    Chính sách hoàn vé
                  </div>
                </th>
                <td className="px-admin-md py-3 text-admin-ink align-top">
                  {current.refund_policy.type === "NO_REFUND" ? (
                    <span className="text-admin-ink-muted">Không hoàn vé</span>
                  ) : (
                    <div className="flex flex-col gap-1 text-admin-body-xs">
                      {current.refund_policy.tiers.map((t, idx) => (
                        <div key={idx}>
                          Trước {t.min_days_before} ngày: hoàn {t.refund_percent}%
                        </div>
                      ))}
                    </div>
                  )}
                </td>
                <td
                  className={cn(
                    "px-admin-md py-3 align-top",
                    isRefundChanged
                      ? "bg-admin-marker text-admin-on-marker font-medium"
                      : "text-admin-ink",
                  )}
                >
                  <div className="flex flex-col gap-1">
                    {isRefundChanged && (
                      <span className="text-admin-label-sm font-bold uppercase tracking-wider text-admin-ink">
                        [Đã đổi chính sách]
                      </span>
                    )}
                    {event.refund_policy.type === "NO_REFUND" ? (
                      <span>Không hoàn vé</span>
                    ) : (
                      <div className="flex flex-col gap-1 text-admin-body-xs">
                        {event.refund_policy.tiers.map((t, idx) => (
                          <div key={idx} className="font-semibold">
                            Trước {t.min_days_before} ngày: hoàn {t.refund_percent}%
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
