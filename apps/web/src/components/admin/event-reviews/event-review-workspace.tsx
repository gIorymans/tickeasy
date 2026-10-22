"use client";

import { ArrowLeft, CheckCircle2, AlertTriangle, Calendar, Tag, ShieldAlert } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminCode, AdminDateTime } from "@/components/admin/ui/admin-cells";
import {
  AdminDecisionPanel,
  AdminReviewLayout,
  type DecisionCriterion,
  type SupplementGroup,
} from "@/components/admin/ui/admin-decision-panel";
import type { ConfirmReasonOption } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import {
  useDecideEventReview,
  useEventReview,
} from "@/hooks/use-admin-review";
import { EVENT_REVIEW_TONE, EVENT_REVIEW_TYPE_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import { MOCK_CURRENT_ADMIN } from "@/mocks/admin-review.mock";
import type { EventReviewDetailDto } from "@/types/admin";

const DEFAULT_MAX_REFUND_PERCENT = 80;

const REJECT_REASONS: ConfirmReasonOption[] = [
  { id: "violateContent", label: "Nội dung, tiêu đề hoặc hình ảnh vi phạm pháp luật / thuần phong mỹ tục" },
  { id: "invalidLicense", label: "Địa điểm hoặc sự kiện chưa có giấy phép biểu diễn / PCCC hợp lệ" },
  { id: "pricingMismatch", label: "Cấu hình giá vé hoặc sức chứa không hợp lý / vượt quá quy định" },
  { id: "policyViolation", label: "Chính sách hoàn vé hoặc điều khoản mua vé vi phạm quy định sàn" },
  { id: "organizerRisk", label: "Ban tổ chức có dấu hiệu gian lận hoặc đang bị xử lý vi phạm" },
  { id: "other", label: "Lý do khác (không thể khắc phục)" },
];

/**
 * Screen Duyệt sự kiện mới (TASK 08).
 * Comprehensive review workspace featuring structured event preview:
 * - Left column: General event info, 16:9 banner, sanitized description, rules, FAQs,
 *   session schedule, ticket classes & prices, seat map view, refund policy with SLA/cap check,
 *   organizer promotions, fee rate lock-in, and audit log.
 * - Right column: Sticky 360px decision panel with 4-criteria checklist, claim/release,
 *   approve with fee locking consequence, supplement request, and rejection dialog.
 */
export function EventReviewWorkspace({ id: propId }: { id?: string } = {}) {
  const params = useParams<{ eventId: string }>();
  const id = propId ?? params?.eventId ?? "";
  const t = useTranslations("AdminEventReviewDetail");
  const eventQuery = useEventReview(id);

  if (eventQuery.isPending) {
    return (
      <AdminPage>
        <p role="status" className="text-admin-body-md text-admin-ink-muted">
          {t("loading")}
        </p>
      </AdminPage>
    );
  }

  if (eventQuery.isError) {
    return (
      <AdminPage>
        <AdminNotice
          tone="danger"
          message={t("errorLoading")}
          action={
            <button
              type="button"
              onClick={() => void eventQuery.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              Thử lại
            </button>
          }
        />
      </AdminPage>
    );
  }

  if (!eventQuery.data) {
    return (
      <AdminPage>
        <AdminNotice
          tone="warning"
          message={t("errorNotFound")}
          action={
            <Link href={ADMIN_ROUTES.eventReviews} className={adminButtonVariants({ variant: "secondary" })}>
              {t("backToQueue")}
            </Link>
          }
        />
      </AdminPage>
    );
  }

  return (
    <EventReviewWorkspaceContent
      key={eventQuery.data.id}
      event={eventQuery.data}
    />
  );
}

function EventReviewWorkspaceContent({
  event,
}: {
  event: EventReviewDetailDto;
}) {
  const t = useTranslations("AdminEventReviewDetail");
  const tStatus = useTranslations("AdminStatus.eventReview");
  const tTypes = useTranslations("AdminEventReviews.types");
  const { formatMoney } = useAdminFormatters();
  const decideMutation = useDecideEventReview();

  const [notice, setNotice] = useState<{
    tone: "success" | "info" | "warning" | "danger";
    message: string;
  } | null>(null);

  const isOrganizerLocked = event.organizer_status === "LOCKED";
  const maxRefundPercent = DEFAULT_MAX_REFUND_PERCENT;

  // Criteria checklist
  const criteria: DecisionCriterion[] = [
    { id: "content", label: t("criteria.content") },
    { id: "sessions", label: t("criteria.sessions") },
    { id: "refund", label: t("criteria.refund", { maxRefundPercent }) },
    { id: "organizer", label: t("criteria.organizer") },
  ];

  // Supplement request groups
  const supplementGroups: SupplementGroup[] = [
    {
      id: "content",
      label: t("supplement.groups.content"),
      fields: [
        { id: "banner", label: t("supplement.fields.banner") },
        { id: "description", label: t("supplement.fields.description") },
        { id: "rules", label: t("supplement.fields.rules") },
        { id: "venue", label: t("supplement.fields.venue") },
      ],
    },
    {
      id: "schedule",
      label: t("supplement.groups.schedule"),
      fields: [
        { id: "sessionTime", label: t("supplement.fields.sessionTime") },
        { id: "checkInTime", label: t("supplement.fields.checkInTime") },
      ],
    },
    {
      id: "ticket",
      label: t("supplement.groups.ticket"),
      fields: [
        { id: "ticketPrice", label: t("supplement.fields.ticketPrice") },
        { id: "ticketQuota", label: t("supplement.fields.ticketQuota") },
      ],
    },
    {
      id: "refund",
      label: t("supplement.groups.refund"),
      fields: [{ id: "refundTiers", label: t("supplement.fields.refundTiers") }],
    },
  ];

  const fieldLabelMap = new Map(
    supplementGroups.flatMap((group) => group.fields).map((field) => [field.id, field.label]),
  );

  const handleClaim = async () => {
    await decideMutation.mutateAsync({
      id: event.id,
      decision: { kind: "claim" },
    });
    setNotice({ tone: "info", message: t("successClaimed") });
  };

  const handleRelease = async () => {
    await decideMutation.mutateAsync({
      id: event.id,
      decision: { kind: "release" },
    });
    setNotice({ tone: "info", message: t("successReleased") });
  };

  const handleApprove = async () => {
    if (isOrganizerLocked) {
      setNotice({ tone: "danger", message: t("lockedOrganizerWarning") });
      return;
    }
    await decideMutation.mutateAsync({
      id: event.id,
      decision: { kind: "approve" },
    });
    setNotice({
      tone: "success",
      message: t("successApproved", { rate: event.fee_rate.rate_percent }),
    });
  };

  const handleRequestInfo = async ({ fieldIds, note }: { fieldIds: string[]; note: string }) => {
    await decideMutation.mutateAsync({
      id: event.id,
      decision: {
        kind: "requestInfo",
        fields: fieldIds.map((fid) => fieldLabelMap.get(fid) ?? fid),
        note,
      },
    });
    setNotice({ tone: "info", message: t("successRequestedInfo") });
  };

  const handleReject = async ({ reasonId, note }: { reasonId: string; note: string }) => {
    const reasonLabel = REJECT_REASONS.find((item) => item.id === reasonId)?.label ?? reasonId;
    await decideMutation.mutateAsync({
      id: event.id,
      decision: {
        kind: "reject",
        reasonLabel,
        note,
      },
    });
    setNotice({ tone: "warning", message: t("successRejected") });
  };

  const isMine = event.assignee?.account_id === MOCK_CURRENT_ADMIN.account_id;

  // Check if any refund tier exceeds the maximum allowable refund percent
  const exceededTiers =
    event.refund_policy.type === "TIME_BASED"
      ? event.refund_policy.tiers.filter((tier) => tier.refund_percent > maxRefundPercent)
      : [];

  return (
    <AdminPage>
      {/* Back navigation link */}
      <div>
        <Link
          href={ADMIN_ROUTES.eventReviews}
          className="inline-flex items-center gap-1.5 text-admin-body-sm text-admin-ink-muted transition-colors hover:text-admin-ink focus:outline-2 focus:outline-admin-info"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
          <span>{t("backToQueue")}</span>
        </Link>
      </div>

      <AdminReviewLayout
        content={
          <div className="flex flex-col gap-admin-xl">
            {/* Header */}
            <header className="flex flex-col gap-admin-sm">
              <div className="flex flex-wrap items-center gap-admin-sm">
                <h1 className="text-admin-title-lg text-admin-ink">{event.event_name}</h1>
                <div className="flex items-center gap-admin-xs">
                  <AdminStatusTag
                    tone={EVENT_REVIEW_TONE[event.status]}
                    label={tStatus(event.status)}
                  />
                  <AdminStatusTag
                    tone={EVENT_REVIEW_TYPE_TONE[event.review_type]}
                    label={tTypes(event.review_type)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-admin-lg gap-y-admin-xs text-admin-body-sm text-admin-ink-muted">
                <span>
                  {t("organizerLabel")}:{" "}
                  <strong className="font-medium text-admin-ink">{event.organizer_name}</strong>
                </span>
                <span>
                  {t("submittedAtPrefix")}: <AdminDateTime value={event.submitted_at} />
                </span>
                {event.sale_start_at && (
                  <span>
                    {t("salePeriodPrefix")}:{" "}
                    <AdminDateTime value={event.sale_start_at} />
                  </span>
                )}
              </div>
            </header>

            {/* Warning if Organizer is Locked */}
            {isOrganizerLocked && (
              <AdminNotice
                tone="danger"
                message={t("lockedOrganizerWarning")}
              />
            )}

            {/* Notification banner */}
            {notice && (
              <AdminNotice
                tone={notice.tone}
                message={notice.message}
                action={
                  <button
                    type="button"
                    onClick={() => setNotice(null)}
                    className="text-admin-body-sm text-admin-ink underline hover:no-underline"
                  >
                    Đóng
                  </button>
                }
              />
            )}

            {/* SECTION 1: THÔNG TIN SỰ KIỆN */}
            <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="mb-admin-lg text-admin-title-md text-admin-ink">
                {t("sections.general")}
              </h2>

              {/* Banner 16:9 */}
              <div className="relative mb-admin-lg aspect-[16/9] w-full overflow-hidden rounded-admin-md border border-admin-border bg-admin-surface-sunken">
                {event.banner_url ? (
                  <Image
                    src={event.banner_url}
                    alt={event.event_name}
                    fill
                    className="object-cover"
                    sizes="(max-width: 1280px) 100vw, 1100px"
                    priority
                  />
                ) : (
                  <div className="flex size-full items-center justify-center text-admin-body-md text-admin-ink-muted">
                    Chưa có banner sự kiện
                  </div>
                )}
              </div>

              <dl className="grid grid-cols-1 gap-x-admin-xl gap-y-admin-md sm:grid-cols-2">
                <div>
                  <dt className="text-admin-label-md text-admin-ink-muted">{t("general.category")}</dt>
                  <dd className="mt-0.5 text-admin-body-md text-admin-ink font-medium">
                    {event.category_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-admin-label-md text-admin-ink-muted">{t("general.venue")}</dt>
                  <dd className="mt-0.5 text-admin-body-md text-admin-ink font-medium">
                    {event.venue_name}, {event.city_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-admin-label-md text-admin-ink-muted">{t("general.totalCapacity")}</dt>
                  <dd className="mt-0.5 text-admin-body-md text-admin-ink font-medium">
                    {event.total_capacity.toLocaleString()} vé
                  </dd>
                </div>
                <div>
                  <dt className="text-admin-label-md text-admin-ink-muted">Mã định danh</dt>
                  <dd className="mt-0.5">
                    <AdminCode value={event.id} />
                  </dd>
                </div>
                <div>
                  <dt className="text-admin-label-md text-admin-ink-muted">{t("general.saleStartsAt")}</dt>
                  <dd className="mt-0.5 text-admin-body-md text-admin-ink">
                    {event.sale_start_at ? <AdminDateTime value={event.sale_start_at} /> : "Chưa cấu hình"}
                  </dd>
                </div>
                <div>
                  <dt className="text-admin-label-md text-admin-ink-muted">{t("general.saleEndsAt")}</dt>
                  <dd className="mt-0.5 text-admin-body-md text-admin-ink">
                    <AdminDateTime value={event.nearest_performance_at} />
                  </dd>
                </div>
              </dl>

              {/* Mô tả HTML đã làm sạch */}
              <div className="mt-admin-xl border-t border-admin-border pt-admin-lg">
                <h3 className="mb-admin-sm text-admin-title-sm text-admin-ink">
                  {t("general.description")}
                </h3>
                <div
                  className="rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md text-admin-body-md text-admin-ink leading-relaxed [&>p]:mb-2 [&>ul]:list-disc [&>ul]:pl-5 [&>h3]:font-semibold [&>h3]:my-2"
                  dangerouslySetInnerHTML={{ __html: event.description_html }}
                />
              </div>

              {/* Quy định tham gia */}
              <div className="mt-admin-lg border-t border-admin-border pt-admin-lg">
                <h3 className="mb-admin-sm text-admin-title-sm text-admin-ink">
                  {t("general.rules")}
                </h3>
                <div className="whitespace-pre-line rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md text-admin-body-md text-admin-ink">
                  {event.rules_text}
                </div>
              </div>

              {/* FAQs */}
              {event.faqs && event.faqs.length > 0 && (
                <div className="mt-admin-lg border-t border-admin-border pt-admin-lg">
                  <h3 className="mb-admin-md text-admin-title-sm text-admin-ink">
                    {t("general.faqs")}
                  </h3>
                  <div className="flex flex-col gap-admin-md">
                    {event.faqs.map((faq, index) => (
                      <div
                        key={index}
                        className="rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md"
                      >
                        <p className="font-semibold text-admin-ink">
                          {faq.question}
                        </p>
                        <p className="mt-1 text-admin-body-md text-admin-ink-muted">
                          {faq.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* SECTION 2: LỊCH SUẤT DIỄN */}
            <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="mb-admin-md text-admin-title-md text-admin-ink flex items-center gap-2">
                <Calendar size={20} className="text-admin-info" />
                {t("sections.sessions")} ({event.sessions.length})
              </h2>

              <div className="overflow-x-auto rounded-admin-sm border border-admin-border">
                <table className="w-full text-left text-admin-body-md">
                  <thead className="border-b border-admin-border bg-admin-table-header text-admin-table-head text-admin-ink-muted">
                    <tr>
                      <th className="px-admin-md py-2.5">Suất</th>
                      <th className="px-admin-md py-2.5">{t("sessions.startsAt")}</th>
                      <th className="px-admin-md py-2.5">{t("sessions.endsAt")}</th>
                      <th className="px-admin-md py-2.5">{t("sessions.checkIn")}</th>
                      <th className="px-admin-md py-2.5">{t("sessions.status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-admin-border bg-admin-surface">
                    {event.sessions.map((session) => (
                      <tr key={session.id} className="hover:bg-admin-row-hover">
                        <td className="px-admin-md py-2.5 font-medium text-admin-ink">
                          {t("sessions.sessionNo", { no: session.session_no })}
                        </td>
                        <td className="px-admin-md py-2.5 font-mono text-admin-body-sm">
                          <AdminDateTime value={session.starts_at} />
                        </td>
                        <td className="px-admin-md py-2.5 font-mono text-admin-body-sm">
                          <AdminDateTime value={session.ends_at} />
                        </td>
                        <td className="px-admin-md py-2.5 font-mono text-admin-body-sm text-admin-ink-muted">
                          {session.check_in_starts_at ? (
                            <>
                              <AdminDateTime value={session.check_in_starts_at} /> –{" "}
                              <AdminDateTime value={session.check_in_ends_at ?? session.ends_at} />
                            </>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="px-admin-md py-2.5">
                          <span className="inline-flex rounded-admin-sm bg-admin-success-surface px-2 py-0.5 text-admin-label-sm font-medium text-admin-success">
                            Đã lên lịch
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* SECTION 3: HẠNG VÉ VÀ BẢNG GIÁ */}
            <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="mb-admin-md text-admin-title-md text-admin-ink flex items-center gap-2">
                <Tag size={20} className="text-admin-info" />
                {t("sections.ticketClasses")}
              </h2>

              <div className="overflow-x-auto rounded-admin-sm border border-admin-border">
                <table className="w-full text-left text-admin-body-md">
                  <thead className="border-b border-admin-border bg-admin-table-header text-admin-table-head text-admin-ink-muted">
                    <tr>
                      <th className="px-admin-md py-2.5">{t("ticketClasses.name")}</th>
                      <th className="px-admin-md py-2.5">{t("ticketClasses.seatType")}</th>
                      <th className="px-admin-md py-2.5">{t("ticketClasses.zone")}</th>
                      <th className="px-admin-md py-2.5 text-right">{t("ticketClasses.price")}</th>
                      <th className="px-admin-md py-2.5 text-right">{t("ticketClasses.quantity")}</th>
                      <th className="px-admin-md py-2.5 text-center">{t("ticketClasses.maxPerOrder")}</th>
                      <th className="px-admin-md py-2.5">Ưu đãi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-admin-border bg-admin-surface">
                    {event.ticket_classes.map((tc) => (
                      <tr key={tc.id} className="hover:bg-admin-row-hover">
                        <td className="px-admin-md py-3 font-semibold text-admin-ink">
                          {tc.name}
                        </td>
                        <td className="px-admin-md py-3">
                          <span
                            className={cn(
                              "inline-flex rounded-admin-sm px-2 py-0.5 text-admin-label-sm font-medium",
                              tc.seat_type === "NUMBERED"
                                ? "bg-admin-info-surface text-admin-info"
                                : "bg-admin-neutral-tag-surface text-admin-neutral-tag",
                            )}
                          >
                            {tc.seat_type === "NUMBERED"
                              ? t("ticketClasses.seatTypeNumbered")
                              : t("ticketClasses.seatTypeGa")}
                          </span>
                        </td>
                        <td className="px-admin-md py-3 text-admin-ink-muted">
                          {tc.zone_name ?? "-"}
                        </td>
                        <td className="px-admin-md py-3 text-right font-medium text-admin-ink font-mono">
                          {formatMoney(tc.price)}
                        </td>
                        <td className="px-admin-md py-3 text-right font-mono text-admin-ink">
                          {tc.total_quantity.toLocaleString()}
                        </td>
                        <td className="px-admin-md py-3 text-center text-admin-ink-muted">
                          {tc.max_per_order} vé
                        </td>
                        <td className="px-admin-md py-3 text-admin-body-sm text-admin-ink-muted">
                          {tc.early_bird && (
                            <div className="text-admin-warning font-medium">
                              {t("ticketClasses.earlyBird", {
                                price: formatMoney(tc.early_bird.price),
                                remaining: tc.early_bird.remaining_quantity ?? 0,
                              })}
                            </div>
                          )}
                          {tc.group_discount && (
                            <div className="text-admin-info font-medium">
                              {t("ticketClasses.groupDiscount", {
                                value: tc.group_discount.discount_value,
                                min: tc.group_discount.min_quantity,
                              })}
                            </div>
                          )}
                          {!tc.early_bird && !tc.group_discount && "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* SECTION 4: SƠ ĐỒ GHẾ ĐÃ CHỌN (CHỈ XEM) */}
            <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="mb-admin-md text-admin-title-md text-admin-ink">
                {t("sections.seatMap")}
              </h2>

              {event.seat_map ? (
                <div className="flex flex-col gap-admin-md">
                  <div className="flex flex-wrap items-center justify-between gap-admin-sm">
                    <p className="font-medium text-admin-ink">
                      {event.seat_map.name} ({event.seat_map.total_seats.toLocaleString()} chỗ)
                    </p>
                    <span className="rounded-admin-sm bg-admin-neutral-tag-surface px-2 py-0.5 text-admin-label-sm text-admin-neutral-tag">
                      Chế độ chỉ xem
                    </span>
                  </div>

                  {/* Sơ đồ trực quan / danh sách phân khu */}
                  <div className="grid grid-cols-1 gap-admin-md sm:grid-cols-3">
                    {event.seat_map.zones.map((zone) => (
                      <div
                        key={zone.id}
                        className="flex flex-col rounded-admin-sm border border-admin-border p-admin-md bg-admin-surface-sunken"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="size-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: zone.color ?? "#1E4FC2" }}
                          />
                          <span className="font-semibold text-admin-ink">{zone.name}</span>
                        </div>
                        <span className="mt-1 text-admin-body-sm text-admin-ink-muted">
                          {t("seatMap.capacity")}: {zone.capacity.toLocaleString()} ghế
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-admin-body-md text-admin-ink-muted">
                  {t("seatMap.noMap")}
                </p>
              )}
            </section>

            {/* SECTION 5: CHÍNH SÁCH HOÀN VÉ */}
            <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="mb-admin-md text-admin-title-md text-admin-ink flex items-center gap-2">
                <ShieldAlert size={20} className="text-admin-info" />
                {t("sections.refundPolicy")}
              </h2>

              {event.refund_policy.type === "NO_REFUND" ? (
                <div className="rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md text-admin-body-md text-admin-ink">
                  {t("refundPolicy.noRefund")}
                </div>
              ) : (
                <div className="flex flex-col gap-admin-md">
                  <p className="text-admin-body-md text-admin-ink">
                    {t("refundPolicy.timeBased")}
                  </p>

                  <div className="overflow-x-auto rounded-admin-sm border border-admin-border">
                    <table className="w-full text-left text-admin-body-md">
                      <thead className="border-b border-admin-border bg-admin-table-header text-admin-table-head text-admin-ink-muted">
                        <tr>
                          <th className="px-admin-md py-2.5">Thời hạn yêu cầu hoàn</th>
                          <th className="px-admin-md py-2.5">Tỷ lệ hoàn tiền</th>
                          <th className="px-admin-md py-2.5">Kiểm tra quy định sàn</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-admin-border bg-admin-surface">
                        {event.refund_policy.tiers.map((tier, idx) => {
                          const isExceeded = tier.refund_percent > maxRefundPercent;
                          return (
                            <tr key={idx} className={cn("hover:bg-admin-row-hover", isExceeded && "bg-admin-danger-surface/40")}>
                              <td className="px-admin-md py-2.5 font-medium text-admin-ink">
                                {t("refundPolicy.daysBefore", { days: tier.min_days_before })}
                              </td>
                              <td className="px-admin-md py-2.5 font-bold font-mono text-admin-ink">
                                {tier.refund_percent}%
                              </td>
                              <td className="px-admin-md py-2.5">
                                {isExceeded ? (
                                  <span className="inline-flex items-center gap-1 text-admin-body-sm font-semibold text-admin-danger">
                                    <AlertTriangle size={15} />
                                    {t("refundPolicy.warningExceeded", {
                                      percent: tier.refund_percent,
                                      maxPercent: maxRefundPercent,
                                    })}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-admin-body-sm text-admin-success">
                                    <CheckCircle2 size={15} />
                                    Hợp lệ (≤ {maxRefundPercent}%)
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {exceededTiers.length > 0 && (
                    <AdminNotice
                      tone="danger"
                      message={`Cảnh báo: Có ${exceededTiers.length} mốc hoàn vé vượt trần quy định của nền tảng (${maxRefundPercent}%). Đề nghị yêu cầu bổ sung hoặc chỉnh sửa lại chính sách hoàn vé.`}
                    />
                  )}
                </div>
              )}
            </section>

            {/* SECTION 6: ƯU ĐÃI DO BTC CẤU HÌNH */}
            <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="mb-admin-md text-admin-title-md text-admin-ink">
                {t("sections.promotions")}
              </h2>

              {event.vouchers && event.vouchers.length > 0 ? (
                <div className="flex flex-col gap-admin-md">
                  <h3 className="text-admin-title-sm text-admin-ink">
                    {t("promotions.vouchersTitle")}
                  </h3>
                  <div className="grid grid-cols-1 gap-admin-md sm:grid-cols-2">
                    {event.vouchers.map((voucher) => (
                      <div
                        key={voucher.code}
                        className="rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md"
                      >
                        <div className="flex items-center justify-between">
                          <AdminCode value={voucher.code} />
                          <span className="font-bold text-admin-info">
                            {voucher.discount_type === "PERCENTAGE"
                              ? t("promotions.discountPercent", { value: voucher.discount_value })
                              : t("promotions.discountAmount", { value: formatMoney(voucher.discount_value) })}
                          </span>
                        </div>
                        <div className="mt-2 text-admin-body-sm text-admin-ink-muted">
                          {voucher.min_order_value && (
                            <div>{t("promotions.minOrder", { value: formatMoney(voucher.min_order_value) })}</div>
                          )}
                          {voucher.usage_limit && (
                            <div>{t("promotions.usageLimit", { limit: voucher.usage_limit })}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-admin-body-md text-admin-ink-muted">
                  {t("promotions.noPromotions")}
                </p>
              )}
            </section>

            {/* SECTION 7: TỶ LỆ PHÍ SÀN ÁP DỤNG */}
            <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="mb-admin-md text-admin-title-md text-admin-ink">
                {t("sections.feeRate")}
              </h2>

              <div className="rounded-admin-sm border border-admin-info bg-admin-info-surface p-admin-lg">
                <div className="flex flex-wrap items-baseline gap-admin-md">
                  <span className="text-admin-metric-value text-admin-info">
                    {event.fee_rate.rate_percent}%
                  </span>
                  <span className="text-admin-body-md font-medium text-admin-ink">
                    {event.fee_rate.source === "EVENT"
                      ? t("feeRate.sourceEvent")
                      : event.fee_rate.source === "ORGANIZER"
                        ? t("feeRate.sourceOrganizer")
                        : t("feeRate.sourceDefault")}
                  </span>
                </div>
                <p className="mt-2 text-admin-body-sm text-admin-ink-muted">
                  {t("feeRate.note")}
                </p>
              </div>
            </section>

            {/* SECTION 8: NHẬT KÝ THAO TÁC */}
            <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="mb-admin-md text-admin-title-md text-admin-ink">
                {t("sections.auditLog")}
              </h2>
              <AdminAuditLog recordId={event.id} />
            </section>
          </div>
        }
        panel={
          <AdminDecisionPanel
            status={
              <AdminStatusTag
                tone={EVENT_REVIEW_TONE[event.status]}
                label={tStatus(event.status)}
              />
            }
            assignee={
              event.assignee ? { name: event.assignee.name, isMe: isMine } : null
            }
            criteria={criteria}
            supplementGroups={supplementGroups}
            rejection={{
              title: t("rejection.title", { name: event.event_name }),
              consequences: [
                t("rejection.consequence1"),
                t("rejection.consequence2"),
              ],
              reasons: REJECT_REASONS,
            }}
            onClaim={handleClaim}
            onRelease={handleRelease}
            onApprove={handleApprove}
            onRequestInfo={handleRequestInfo}
            onReject={handleReject}
          />
        }
      />
    </AdminPage>
  );
}
