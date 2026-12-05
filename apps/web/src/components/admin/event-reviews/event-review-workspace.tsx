"use client";

import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Tag,
  ShieldAlert,
  Trash2,
  AlertOctagon,
  Eye,
  Info,
} from "lucide-react";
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
} from "@/components/admin/ui/admin-decision-panel";
import {
  AdminConfirmDialog,
  type ConfirmReasonOption,
} from "@/components/admin/ui/admin-confirm-dialog";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import {
  useDecideEventReview,
  useEventReview,
  useRemoveEventBanner,
  useRemoveEventDescription,
} from "@/hooks/use-admin-review";
import { useCurrentPlatformStaff } from "@/hooks/use-admin-session";
import { EVENT_REVIEW_TONE, EVENT_REVIEW_TYPE_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import type { EventReviewDetailDto } from "@/types/admin";
import { EventChangeDiff } from "./event-change-diff";
import { useRefundCapPercent } from "@/hooks/use-admin-fee-rates";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";
import { WaitingRoomSection } from "./waiting-room-control";


const REJECT_REASONS: ConfirmReasonOption[] = [
  { id: "violateContent", label: "Nội dung, tiêu đề hoặc hình ảnh vi phạm pháp luật / thuần phong mỹ tục" },
  { id: "invalidLicense", label: "Địa điểm hoặc sự kiện chưa có giấy phép biểu diễn / PCCC hợp lệ" },
  { id: "pricingMismatch", label: "Cấu hình giá vé hoặc sức chứa không hợp lý / vượt quá quy định" },
  { id: "policyViolation", label: "Chính sách hoàn vé hoặc điều khoản mua vé vi phạm quy định sàn" },
  { id: "organizerRisk", label: "Ban tổ chức có dấu hiệu gian lận hoặc đang bị xử lý vi phạm" },
  { id: "other", label: "Lý do khác (không thể khắc phục)" },
];

const REJECT_CHANGE_REASONS: ConfirmReasonOption[] = [
  { id: "tightSchedule", label: "Thay đổi lịch trình quá cận ngày diễn gây ảnh hưởng lớn đến người mua vé" },
  { id: "unjustifiedPriceHike", label: "Tăng giá hoặc giảm số lượng vé không phù hợp với cam kết ban đầu" },
  { id: "cancelWithoutRemedy", label: "Hủy suất diễn khi đã có vé phát hành nhưng chưa có phương án đền bù thỏa đáng" },
  { id: "unsuitableVenue", label: "Thay đổi địa điểm không đảm bảo điều kiện tổ chức / PCCC" },
  { id: "insufficientReason", label: "Lý do thay đổi của BTC chưa hợp lý hoặc chưa cung cấp đủ bằng chứng" },
  { id: "other", label: "Lý do khác" },
];

const SESSION_TONE = { SCHEDULED: "info", CANCELLED: "danger", COMPLETED: "neutral" } as const;

/**
 * Screen Duyệt sự kiện & Thay đổi quan trọng & Tra cứu sự kiện (TASK 08 / TASK 09).
 * Hỗ trợ 3 trạng thái:
 * 1. review_type === "IMPORTANT_CHANGE": So sánh hai cột "Đang hiển thị" và "Đề xuất",
 *    đánh dấu dạ quang các trường duyệt lại, lý do BTC, số vé ảnh hưởng, panel duyệt thay thế
 *    hoặc từ chối giữ nguyên phiên bản cũ.
 * 2. status === "APPROVED": Tra cứu sự kiện đã duyệt / đang bán (chỉ đọc),
 *    cảnh báo tạm dừng bán (người mua đang thanh toán vẫn được hoàn tất), tỷ lệ phí đã chốt,
 *    chức năng kiểm soát rủi ro gỡ banner/mô tả vi phạm kèm hộp thoại xác nhận bắt buộc lý do.
 * 3. review_type === "NEW_EVENT": Duyệt sự kiện mới với cấu trúc xem trước và checklist 4 tiêu chí.
 */
export function EventReviewWorkspace({ id: propId }: { id?: string } = {}) {
  const describeLoadError = useAdminErrorMessage();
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
          message={describeLoadError(eventQuery.error, t("errorLoading"))}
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
  const describeError = useAdminErrorMessage();
  const t = useTranslations("AdminEventReviewDetail");
  const tStatus = useTranslations("AdminStatus.eventReview");
  const tTypes = useTranslations("AdminEventReviews.types");
  const tImportant = useTranslations("AdminEventReviewDetail.importantChange");
  const tRisk = useTranslations("AdminEventReviewDetail.riskControl");
  const { formatMoney } = useAdminFormatters();
  const currentAdminId = useCurrentPlatformStaff()?.accountId ?? null;

  const decideMutation = useDecideEventReview();
  const removeBannerMutation = useRemoveEventBanner();
  const removeDescMutation = useRemoveEventDescription();

  const [notice, setNotice] = useState<{
    tone: "success" | "info" | "warning" | "danger";
    message: string;
  } | null>(null);

  // Modal dialog states for Important Change & Risk Control
  const [isApproveChangeOpen, setIsApproveChangeOpen] = useState(false);
  const [isRejectChangeOpen, setIsRejectChangeOpen] = useState(false);
  const [isRemoveBannerOpen, setIsRemoveBannerOpen] = useState(false);
  const [isRemoveDescOpen, setIsRemoveDescOpen] = useState(false);

  const isOrganizerLocked = event.organizer_status === "LOCKED";
  const maxRefundPercent = useRefundCapPercent();
  const ticketsSold = event.impact_summary?.total_tickets_sold;
  const isImportantChange = event.review_type === "IMPORTANT_CHANGE";
  const isApproved = event.status === "APPROVED";
  const isRejected = event.status === "REJECTED";
  const isMine = currentAdminId !== null && event.assignee?.account_id === currentAdminId;
  const isUnassigned = event.assignee === null;
  const isOthers = Boolean(event.assignee && !isMine);

  // Criteria checklist for new event review
  const criteria: DecisionCriterion[] = [
    { id: "content", label: t("criteria.content") },
    { id: "sessions", label: t("criteria.sessions") },
    { id: "refund", label: maxRefundPercent === null ? t("criteria.refundUnknown") : t("criteria.refund", { maxRefundPercent }) },
    { id: "organizer", label: t("criteria.organizer") },
  ];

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

  /** The decision panel reports its own failures; these buttons stand outside it. */
  const runWithNotice = (task: () => Promise<void>) => {
    void task().catch((error: unknown) => setNotice({ tone: "danger", message: describeError(error) }));
  };

  const handleApproveImportantChange = async () => {
    await decideMutation.mutateAsync({
      id: event.id,
      decision: { kind: "approve" },
    });
    setIsApproveChangeOpen(false);
    setNotice({
      tone: "success",
      message:
        ticketsSold === undefined
          ? t("successApprovedChangeNoCount")
          : t("successApprovedChange", { count: ticketsSold.toLocaleString() }),
    });
  };

  const handleRejectImportantChange = async ({
    reasonId,
    note,
  }: {
    reasonId: string | null;
    note: string;
  }) => {
    const reasonLabel =
      REJECT_CHANGE_REASONS.find((item) => item.id === reasonId)?.label ?? reasonId ?? "";
    await decideMutation.mutateAsync({
      id: event.id,
      decision: {
        kind: "reject",
        reasonLabel,
        note,
      },
    });
    setIsRejectChangeOpen(false);
    setNotice({ tone: "warning", message: t("successRejectedChange") });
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

  const handleConfirmRemoveBanner = async ({ note }: { note: string }) => {
    await removeBannerMutation.mutateAsync({ id: event.id, reason: note });
    setIsRemoveBannerOpen(false);
    setNotice({ tone: "success", message: t("successBannerRemoved") });
  };

  const handleConfirmRemoveDescription = async ({ note }: { note: string }) => {
    await removeDescMutation.mutateAsync({ id: event.id, reason: note });
    setIsRemoveDescOpen(false);
    setNotice({ tone: "success", message: t("successDescriptionRemoved") });
  };

  // Check if any refund tier exceeds the maximum allowable refund percent
  const exceededTiers =
    event.refund_policy.type === "TIME_BASED" && maxRefundPercent !== null
      ? event.refund_policy.tiers.filter((tier) => tier.refund_percent > maxRefundPercent)
      : [];

  const isBannerRemoved = event.banner_violation?.is_removed;
  const isDescriptionRemoved = event.description_violation?.is_removed;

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

            {/* Warning if Event Sales is Paused (Approved Event) */}
            {event.is_sales_paused && (
              <AdminNotice
                tone="warning"
                message={tRisk("salesPausedWarning")}
              />
            )}

            {/* Read-only Notice for Approved Event */}
            {isApproved && (
              <AdminNotice
                tone="info"
                message={tRisk("readOnlyNotice")}
              />
            )}

            {/* Notification alert */}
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

            {/* ========================================================= */}
            {/* NHÁNH 1: MÀN HÌNH DUYỆT THAY ĐỔI QUAN TRỌNG (TASK 09)      */}
            {/* Áp dụng khi yêu cầu thay đổi đang chờ duyệt                */}
            {/* ========================================================= */}
            {!isApproved && isImportantChange && event.current_version ? (
              <EventChangeDiff
                event={event}
                current={event.current_version}
                impact={event.impact_summary}
                changeReason={event.change_reason}
              />
            ) : (
              /* ========================================================= */
              /* NHÁNH 2 & 3: SỰ KIỆN MỚI (TASK 08) HOẶC CHỈ ĐỌC (TASK 09) */
              /* ========================================================= */
              <>
                {/* SECTION 1: THÔNG TIN SỰ KIỆN & BANNER */}
                <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
                  <div className="flex flex-wrap items-center justify-between gap-admin-sm mb-admin-lg">
                    <h2 className="text-admin-title-md text-admin-ink">
                      {t("sections.general")}
                    </h2>
                    {/* Nút Gỡ banner vi phạm cho sự kiện đã duyệt */}
                    {isApproved && !isBannerRemoved && (
                      <button
                        type="button"
                        onClick={() => setIsRemoveBannerOpen(true)}
                        className={adminButtonVariants({ variant: "danger" })}
                      >
                        <Trash2 size={16} className="mr-1.5" />
                        {tRisk("removeBannerButton")}
                      </button>
                    )}
                  </div>

                  {/* Banner 16:9 hoặc thông báo vi phạm */}
                  {isBannerRemoved ? (
                    <div className="mb-admin-lg flex flex-col items-center justify-center rounded-admin-md border border-admin-danger/50 bg-admin-danger-surface p-admin-xl text-center">
                      <AlertOctagon size={40} className="text-admin-danger mb-2" />
                      <p className="font-semibold text-admin-danger text-admin-title-sm">
                        {tRisk("bannerRemovedBadge")}
                      </p>
                      <p className="mt-1 max-w-[720px] text-admin-body-sm text-admin-ink-muted">
                        {tRisk("bannerRemovedNotice", {
                          reason: event.banner_violation?.reason ?? "-",
                          time: event.banner_violation?.removed_at ? new Date(event.banner_violation.removed_at).toLocaleString("vi-VN") : "-",
                          admin: event.banner_violation?.removed_by ?? "-",
                        })}
                      </p>
                    </div>
                  ) : (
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
                  )}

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
                        <AdminDateTime value={event.sale_end_at} />
                      </dd>
                    </div>
                  </dl>

                  {/* Mô tả HTML đã làm sạch hoặc thông báo đã bị gỡ */}
                  <div className="mt-admin-xl border-t border-admin-border pt-admin-lg">
                    <div className="flex flex-wrap items-center justify-between gap-admin-sm mb-admin-sm">
                      <h3 className="text-admin-title-sm text-admin-ink">
                        {t("general.description")}
                      </h3>
                      {/* Nút Gỡ mô tả vi phạm cho sự kiện đã duyệt */}
                      {isApproved && !isDescriptionRemoved && (
                        <button
                          type="button"
                          onClick={() => setIsRemoveDescOpen(true)}
                          className={adminButtonVariants({ variant: "danger" })}
                        >
                          <Trash2 size={15} className="mr-1.5" />
                          {tRisk("removeDescriptionButton")}
                        </button>
                      )}
                    </div>

                    {isDescriptionRemoved ? (
                      <div className="rounded-admin-sm border border-admin-danger/50 bg-admin-danger-surface p-admin-md text-admin-danger text-admin-body-md flex items-start gap-2">
                        <AlertOctagon size={18} className="shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">Nội dung mô tả đã bị gỡ bỏ do vi phạm</p>
                          <p className="mt-1 text-admin-body-sm text-admin-ink-muted">
                            {tRisk("descriptionRemovedNotice", {
                              reason: event.description_violation?.reason ?? "-",
                              time: event.description_violation?.removed_at ? new Date(event.description_violation.removed_at).toLocaleString("vi-VN") : "-",
                              admin: event.description_violation?.removed_by ?? "-",
                            })}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md text-admin-body-md text-admin-ink leading-relaxed [&>p]:mb-2 [&>ul]:list-disc [&>ul]:pl-5 [&>h3]:font-semibold [&>h3]:my-2"
                        dangerouslySetInnerHTML={{ __html: event.description_html }}
                      />
                    )}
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
                              <AdminStatusTag tone={SESSION_TONE[session.status]} label={t(`sessions.statusValues.${session.status}`)} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {isApproved && event.sessions.length > 0 && <WaitingRoomSection sessions={event.sessions} />}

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
                              const isExceeded = maxRefundPercent !== null && tier.refund_percent > maxRefundPercent;
                              return (
                                <tr key={idx} className={cn("hover:bg-admin-row-hover", isExceeded && "bg-admin-danger-surface/40")}>
                                  <td className="px-admin-md py-2.5 font-medium text-admin-ink">
                                    {t("refundPolicy.daysBefore", { days: tier.min_days_before })}
                                  </td>
                                  <td className="px-admin-md py-2.5 font-bold font-mono text-admin-ink">
                                    {tier.refund_percent}%
                                  </td>
                                  <td className="px-admin-md py-2.5">
                                    {maxRefundPercent === null ? (
                                      <span className="text-admin-body-sm text-admin-ink-muted">{t("refundPolicy.capUnknown")}</span>
                                    ) : isExceeded ? (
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

                      {exceededTiers.length > 0 && maxRefundPercent !== null && (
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
              </>
            )}

            {/* SECTION 7: TỶ LỆ PHÍ NỀN TẢNG (Chung cho các loại sự kiện) */}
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
                  {isApproved
                    ? "Tỷ lệ phí này đã được chốt vĩnh viễn cho sự kiện khi duyệt lần đầu."
                    : isImportantChange
                      ? "Tỷ lệ phí này đã được chốt và không thay đổi theo bất kỳ đợt đề xuất cập nhật nào."
                      : t("feeRate.note")}
                </p>
              </div>
            </section>

            {/* SECTION 8: NHẬT KÝ THAO TÁC (AUDIT LOG) */}
            <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
              <h2 className="mb-admin-md text-admin-title-md text-admin-ink">
                {t("sections.auditLog")}
              </h2>
              <AdminAuditLog recordId={event.id} />
            </section>
          </div>
        }
        panel={
          isApproved ? (
            /* ========================================================= */
            /* PANEL CHO SỰ KIỆN ĐÃ DUYỆT (CHẾ ĐỘ CHỈ ĐỌC - TASK 09)     */
            /* Tuyệt đối KHÔNG có thao tác sửa, tạm dừng hay hủy sự kiện */
            /* ========================================================= */
            <div className="flex w-full flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-md">
              <div className="border-b border-admin-border pb-admin-md">
                <div className="flex items-center justify-between">
                  <span className="text-admin-label-md text-admin-ink-muted">Trạng thái</span>
                  <AdminStatusTag
                    tone={EVENT_REVIEW_TONE[event.status]}
                    label={tStatus(event.status)}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-admin-body-sm text-admin-ink-muted">
                  <span>Phí sàn đã chốt:</span>
                  <span className="font-mono font-bold text-admin-ink">{event.fee_rate.rate_percent}%</span>
                </div>
              </div>

              <div className="flex flex-col gap-admin-xs text-admin-body-sm text-admin-ink-muted">
                <div className="flex items-center gap-1.5 font-medium text-admin-ink">
                  <Eye size={16} className="text-admin-info shrink-0" />
                  Chế độ chỉ đọc
                </div>
                <p className="text-admin-body-xs leading-relaxed text-admin-ink-muted">
                  Sự kiện đã được duyệt và đang mở bán trên sàn. Quản trị viên chỉ có quyền kiểm soát rủi ro gỡ bỏ nội dung vi phạm, tuyệt đối không chỉnh sửa, tạm dừng hay hủy sự kiện thay Ban tổ chức.
                </p>
              </div>

              {event.is_sales_paused && (
                <div className="rounded-admin-sm border border-admin-warning/50 bg-admin-warning-surface p-admin-sm text-admin-body-xs text-admin-warning">
                  <strong>Đang tạm dừng bán vé:</strong> Các đơn hàng đang trong phiên thanh toán vẫn được hệ thống cho phép hoàn tất.
                </div>
              )}
            </div>
          ) : isRejected ? (
            <div className="flex w-full flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-md">
              <div className="border-b border-admin-border pb-admin-md">
                <div className="flex items-center justify-between">
                  <span className="text-admin-label-md text-admin-ink-muted">Trạng thái</span>
                  <AdminStatusTag
                    tone={EVENT_REVIEW_TONE[event.status]}
                    label={tStatus(event.status)}
                  />
                </div>
              </div>
              {event.review_note && (
                <div className="flex flex-col gap-admin-xs text-admin-body-sm">
                  <span className="font-medium text-admin-ink">Lý do từ chối</span>
                  <p className="whitespace-pre-line break-words text-admin-ink-muted">{event.review_note}</p>
                </div>
              )}
            </div>
          ) : isImportantChange ? (
            /* ========================================================= */
            /* PANEL CHO DUYỆT THAY ĐỔI QUAN TRỌNG (TASK 09)             */
            /* ========================================================= */
            <div className="flex w-full flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-md">
              {/* Header trạng thái */}
              <div className="border-b border-admin-border pb-admin-md flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-admin-label-md text-admin-ink-muted">Trạng thái</span>
                  <AdminStatusTag
                    tone={EVENT_REVIEW_TONE[event.status]}
                    label={tStatus(event.status)}
                  />
                </div>

                {/* Người đang xử lý */}
                <div className="flex items-center justify-between text-admin-body-sm">
                  <span className="text-admin-ink-muted">Người xử lý:</span>
                  <span className="font-medium text-admin-ink">
                    {event.assignee ? (
                      isMine ? (
                        <span className="text-admin-info">Bạn đang xử lý</span>
                      ) : (
                        event.assignee.name
                      )
                    ) : (
                      <span className="text-admin-ink-subtle">Chưa có người nhận</span>
                    )}
                  </span>
                </div>
              </div>

              {/* Tác động vé đã bán */}
              <div className="rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-sm text-admin-body-xs text-admin-ink">
                <div className="font-semibold text-admin-ink mb-1">Tác động thay đổi:</div>
                <div className="text-admin-ink-muted">
                  {ticketsSold !== undefined && (
                    <>
                      • {ticketsSold.toLocaleString()} vé đã bán trong phần bị thay đổi.
                      <br />
                    </>
                  )}
                  • Phiên bản cũ vẫn đang mở bán bình thường.
                </div>
              </div>

              {/* Thao tác Nhận / Trả / Quyết định */}
              <div className="flex flex-col gap-admin-sm pt-admin-xs">
                {isUnassigned && (
                  <button
                    type="button"
                    onClick={() => runWithNotice(handleClaim)}
                    className={adminButtonVariants({ variant: "primary" })}
                  >
                    Nhận xử lý hồ sơ
                  </button>
                )}

                {isMine && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsApproveChangeOpen(true)}
                      className={adminButtonVariants({ variant: "primary" })}
                    >
                      Duyệt thay đổi
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsRejectChangeOpen(true)}
                      className={adminButtonVariants({ variant: "danger" })}
                    >
                      Từ chối thay đổi
                    </button>

                    <button
                      type="button"
                      onClick={() => runWithNotice(handleRelease)}
                      className={adminButtonVariants({ variant: "secondary" })}
                    >
                      Trả về hàng đợi
                    </button>
                  </>
                )}

                {isOthers && (
                  <p className="text-center text-admin-body-sm text-admin-ink-muted">
                    Hồ sơ đang được {event.assignee?.name} xử lý. Bạn chỉ có quyền xem.
                  </p>
                )}
              </div>
            </div>
          ) : (
            /* ========================================================= */
            /* PANEL CHO DUYỆT SỰ KIỆN MỚI (TASK 08)                     */
            /* ========================================================= */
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
              onReject={handleReject}
            />
          )
        }
      />

      {/* ========================================================= */}
      {/* DIALOG XÁC NHẬN DUYỆT THAY ĐỔI QUAN TRỌNG (TASK 09)       */}
      {/* ========================================================= */}
      <AdminConfirmDialog
        isOpen={isApproveChangeOpen}
        onClose={() => setIsApproveChangeOpen(false)}
        title={tImportant("approveTitle", { name: event.event_name })}
        consequences={[
          tImportant("approveConsequence1"),
          ...(ticketsSold === undefined ? [] : [tImportant("approveConsequence2", { count: ticketsSold.toLocaleString() })]),
          tImportant("approveConsequence3", { rate: event.fee_rate.rate_percent }),
        ]}
        confirmLabel="Xác nhận duyệt thay đổi"
        pendingLabel="Đang phê duyệt..."
        tone="primary"
        onConfirm={handleApproveImportantChange}
      />

      {/* ========================================================= */}
      {/* DIALOG XÁC NHẬN TỪ CHỐI THAY ĐỔI QUAN TRỌNG (TASK 09)     */}
      {/* ========================================================= */}
      <AdminConfirmDialog
        isOpen={isRejectChangeOpen}
        onClose={() => setIsRejectChangeOpen(false)}
        title={tImportant("rejectTitle", { name: event.event_name })}
        consequences={[
          tImportant("rejectConsequence1"),
          tImportant("rejectConsequence2"),
        ]}
        reasonOptions={REJECT_CHANGE_REASONS}
        note={{
          label: "Ghi chú lý do từ chối gửi tới Ban tổ chức",
          required: true,
        }}
        confirmLabel="Từ chối thay đổi"
        pendingLabel="Đang từ chối..."
        tone="danger"
        onConfirm={handleRejectImportantChange}
      />

      {/* ========================================================= */}
      {/* DIALOG GỠ BANNER VI PHẠM (KIỂM SOÁT RỦI RO - TASK 09)     */}
      {/* ========================================================= */}
      <AdminConfirmDialog
        isOpen={isRemoveBannerOpen}
        onClose={() => setIsRemoveBannerOpen(false)}
        title={tRisk("removeBannerTitle")}
        consequences={[
          tRisk("removeBannerConsequence1"),
          tRisk("removeBannerConsequence2"),
          tRisk("removeBannerConsequence3"),
        ]}
        note={{
          label: "Lý do gỡ bỏ hình ảnh banner (bắt buộc ghi nhận kiểm toán)",
          required: true,
        }}
        confirmLabel="Xác nhận gỡ banner"
        pendingLabel="Đang gỡ banner..."
        tone="danger"
        onConfirm={handleConfirmRemoveBanner}
      />

      {/* ========================================================= */}
      {/* DIALOG GỠ MÔ TẢ VI PHẠM (KIỂM SOÁT RỦI RO - TASK 09)      */}
      {/* ========================================================= */}
      <AdminConfirmDialog
        isOpen={isRemoveDescOpen}
        onClose={() => setIsRemoveDescOpen(false)}
        title={tRisk("removeDescriptionTitle")}
        consequences={[
          tRisk("removeDescriptionConsequence1"),
          tRisk("removeDescriptionConsequence2"),
          tRisk("removeDescriptionConsequence3"),
        ]}
        note={{
          label: "Lý do gỡ bỏ nội dung mô tả (bắt buộc ghi nhận kiểm toán)",
          required: true,
        }}
        confirmLabel="Xác nhận gỡ mô tả"
        pendingLabel="Đang gỡ mô tả..."
        tone="danger"
        onConfirm={handleConfirmRemoveDescription}
      />
    </AdminPage>
  );
}
