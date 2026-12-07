"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Lock,
  RotateCcw,
} from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import {
  AdminCode,
  AdminDateTime,
  AdminEmptyValue,
  AdminMoney,
  AdminSlaDue,
} from "@/components/admin/ui/admin-cells";
import {
  adminButtonVariants,
} from "@/components/admin/ui/admin-button-variants";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_OVERLAY_ROOT_CLASS } from "@/components/admin/ui/admin-overlay";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { ADMIN_ROUTES, adminLegalChangePath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { formatDisplayCode } from "@/lib/format/display-code";
import { DEFAULT_SLA_DUE_SOON_HOURS } from "@/lib/admin/sla";
import {
  useApproveSettlement,
  useConfirmPayout,
  useHoldSettlement,
  useReleaseHoldSettlement,
  useSettlementDetail,
  useUpdateSettlementNotes,
} from "@/hooks/use-admin-settlements";
import { SETTLEMENT_TONE } from "@/lib/admin/status";
import { isApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";
import type { SettlementDetailDto } from "@/types/admin";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

interface SettlementDetailPageProps {
  id?: string;
}

export function SettlementDetailPage({ id: propId }: SettlementDetailPageProps = {}) {
  const describeAdminError = useAdminErrorMessage();
  const params = useParams<{ id: string }>();
  const id = propId ?? params?.id ?? "";
  const t = useTranslations("AdminSettlementDetail");
  const tStatus = useTranslations("AdminStatus.settlement");
  const { formatMoney, formatDateTime } = useAdminFormatters();
  const dueSoonHours = DEFAULT_SLA_DUE_SOON_HOURS;

  const [nowMs] = useState(() => Date.now());
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Queries & Mutations
  const query = useSettlementDetail(id);
  const approveMutation = useApproveSettlement();
  const holdMutation = useHoldSettlement();
  const releaseHoldMutation = useReleaseHoldSettlement();
  const confirmPayoutMutation = useConfirmPayout();
  const updateNotesMutation = useUpdateSettlementNotes();

  // Dialog states
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [isHoldOpen, setIsHoldOpen] = useState(false);
  const [isReleaseOpen, setIsReleaseOpen] = useState(false);
  const [isPayoutOpen, setIsPayoutOpen] = useState(false);

  // Accountant notes local state
  const [notesInput, setNotesInput] = useState("");
  const [isNotesModified, setIsNotesModified] = useState(false);

  const settlement = query.data;

  // Sync accountant notes when data loaded
  const [syncedNotes, setSyncedNotes] = useState<string | null | undefined>(undefined);
  if (settlement?.accountant_notes !== syncedNotes) {
    setSyncedNotes(settlement?.accountant_notes);
    if (settlement?.accountant_notes !== undefined) {
      setNotesInput(settlement.accountant_notes || "");
      setIsNotesModified(false);
    }
  }

  // Auto clear toast
  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  if (query.isPending) {
    return (
      <AdminPage>
        <div className="flex flex-col gap-admin-lg p-admin-md">
          <div className="h-6 w-32 animate-pulse rounded bg-admin-border" />
          <div className="h-12 w-96 animate-pulse rounded bg-admin-border" />
          <div className="h-64 w-full animate-pulse rounded bg-admin-surface border border-admin-border" />
        </div>
      </AdminPage>
    );
  }

  if (query.isError || !settlement) {
    return (
      <AdminPage>
        <div className="p-admin-lg">
          <AdminNotice
            tone="danger"
            message={query.isError ? t("errorLoading") : t("notFound")}
            action={
              <Link
                href={ADMIN_ROUTES.settlements}
                className={adminButtonVariants({ variant: "secondary" })}
              >
                {t("backToList")}
              </Link>
            }
          />
        </div>
      </AdminPage>
    );
  }

  const { ledger, ticket_classes: ticketClasses, payouts = [] } = settlement;
  const paidAmount = settlement.paid_amount ?? 0;
  const remainingAmount = Math.max(0, settlement.net_revenue - paidAmount);
  const paidPercentage =
    settlement.net_revenue > 0
      ? Math.min(100, Math.round((paidAmount / settlement.net_revenue) * 100))
      : 100;

  const handleSaveNotes = async () => {
    const trimmed = notesInput.trim();
    if (!trimmed) return;
    try {
      await updateNotesMutation.mutateAsync({ id: settlement.id, notes: trimmed });
      setIsNotesModified(false);
      setToastMessage(t("accountantNotes.savedSuccess"));
    } catch (error) {
      setToastMessage(describeError(error));
    }
  };

  const describeError = (error: unknown) => {
    if (!isApiError(error)) return describeAdminError(error);
    switch (error.code) {
      case "ANALYTICS_SETTLEMENT_HAS_PENDING_REFUNDS":
        return t("errors.pendingRefunds");
      case "ANALYTICS_SETTLEMENT_NOT_APPROVABLE":
        return t("errors.notApprovable");
      case "ANALYTICS_SETTLEMENT_PAYOUT_EXCEEDS_DUE":
        return t("errors.exceedsDue");
      case "ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN":
        return t("errors.refTaken");
      case "ANALYTICS_SETTLEMENT_PAYOUT_NOT_ALLOWED":
        return t("errors.payoutNotAllowed");
      case "ANALYTICS_SETTLEMENT_PAYOUT_PROOF_INVALID":
        return t("errors.proofInvalid");
      case "ANALYTICS_SETTLEMENT_HOLD_NOT_FOUND":
        return t("errors.noActiveHold");
      case "ANALYTICS_SETTLEMENT_HOLD_ALREADY_RELEASED":
        return t("errors.holdReleased");
      default:
        return describeAdminError(error);
    }
  };

  return (
    <AdminPage>
      {/* Toast popup */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-admin-xl right-admin-xl z-50 flex items-center gap-admin-sm rounded-admin-md border border-admin-border-strong bg-admin-primary px-admin-lg py-admin-md text-admin-body-sm text-admin-surface shadow-admin-overlay"
        >
          <CheckCircle2 size={16} className="text-admin-marker shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="flex flex-col gap-admin-xl pb-admin-3xl">
        {/* Navigation Breadcrumb / Back Link */}
        <div className="flex items-center gap-admin-sm text-admin-body-sm text-admin-ink-muted">
          <Link
            href={ADMIN_ROUTES.settlements}
            className="inline-flex items-center gap-admin-xs hover:text-admin-ink"
          >
            <ArrowLeft size={16} />
            <span>{t("backToList")}</span>
          </Link>
          <span aria-hidden>/</span>
          <span className="font-admin-mono text-admin-ink font-medium">
            {formatDisplayCode("settlement", settlement.id, settlement.settlement_number)}
          </span>
        </div>

        {/* Top Header & Overview */}
        <header className="flex flex-col gap-admin-md border-b border-admin-border pb-admin-xl">
          <div className="flex flex-wrap items-center justify-between gap-admin-md">
            <div className="flex flex-col gap-admin-xs">
              <div className="flex items-center gap-admin-sm">
                <AdminCode value={formatDisplayCode("settlement", settlement.id, settlement.settlement_number)} />
                <AdminStatusTag
                  tone={SETTLEMENT_TONE[settlement.status]}
                  label={tStatus(settlement.status)}
                />
              </div>
              <h1 className="text-admin-title-lg text-admin-ink font-semibold">
                {settlement.event_name}
              </h1>
              <p className="text-admin-body-md text-admin-ink-muted">
                {t("organizer")}: <span className="text-admin-ink font-medium">{settlement.organizer_name}</span>
              </p>
            </div>

            {/* SLA / Dates summary */}
            <div className="flex flex-wrap items-center gap-x-admin-xl gap-y-admin-sm text-admin-body-sm text-admin-ink-muted max-md:w-full">
              <div>
                <span className="block text-admin-ink-subtle">{t("dMilestone")}</span>
                <AdminDateTime value={settlement.last_session_ends_at} />
              </div>
              <div>
                <span className="block text-admin-ink-subtle">{t("createdAt")}</span>
                <AdminDateTime value={settlement.created_at} />
              </div>
              <div>
                <span className="block text-admin-ink-subtle">{t("payoutDue")}</span>
                <div className="flex items-center gap-admin-xs">
                  <AdminDateTime value={settlement.payout_due_at} />
                  <span className="text-admin-ink-subtle">·</span>
                  <AdminSlaDue
                    dueAt={settlement.payout_due_at}
                    dueSoonHours={dueSoonHours}
                    nowMs={nowMs}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Hero Net Revenue Metric Banner */}
          <div className="mt-admin-md grid grid-cols-1 md:grid-cols-[auto_1fr] gap-admin-xl rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg items-center">
            <div className="flex flex-col border-b md:border-b-0 md:border-r border-admin-border pb-admin-md md:pb-0 md:pr-admin-xl">
              <span className="text-admin-label-md text-admin-ink-muted font-medium">
                {t("netRevenue")}
              </span>
              <div className="text-admin-metric-value text-admin-ink font-bold tracking-tight mt-1">
                <AdminMoney amount={settlement.net_revenue} emphasis />
              </div>
              <span className="text-admin-body-sm text-admin-ink-subtle mt-0.5">
                {t("netRevenueSub")}
              </span>
            </div>

            <div className="flex flex-col justify-center gap-admin-xs">
              <div className="flex items-center justify-between text-admin-body-sm">
                <span className="text-admin-ink-muted font-medium">{t("payoutProgress")}</span>
                <span className="font-admin-sans font-semibold text-admin-ink">
                  {t("paidPercentage", { percent: paidPercentage })}
                </span>
              </div>
              {/* Progress bar */}
              <div className="h-2.5 w-full rounded-full bg-admin-surface-sunken border border-admin-border overflow-hidden">
                <div
                  className={cn(
                    "h-full transition-all duration-300",
                    paidPercentage >= 100 ? "bg-admin-success" : "bg-admin-primary"
                  )}
                  style={{ width: `${paidPercentage}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-admin-body-sm pt-1">
                <span className="text-admin-ink-muted">
                  {t("paidAmount")}: <strong className="text-admin-ink font-semibold">{formatMoney(paidAmount)}</strong>
                </span>
                <span className="text-admin-ink-muted">
                  {t("remainingAmount")}:{" "}
                  <strong
                    className={cn(
                      "font-semibold",
                      remainingAmount > 0 ? "text-admin-danger" : "text-admin-success"
                    )}
                  >
                    {formatMoney(remainingAmount)}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Pending Bank Change Warning Notice */}
        {settlement.has_pending_bank_change && settlement.pending_bank_change_id && (
          <AdminNotice
            tone="warning"
            message={t("notices.pendingBankChangeBody", {
              changeId: settlement.pending_bank_change_id,
            })}
            action={
              <Link
                href={adminLegalChangePath(settlement.pending_bank_change_id)}
                className={adminButtonVariants({ variant: "secondary" })}
              >
                <span>{t("notices.viewLegalChange")}</span>
                <ExternalLink size={14} className="ml-1" />
              </Link>
            }
          />
        )}

        {/* On Hold Danger Notice */}
        {settlement.status === "ON_HOLD" && (
          <AdminNotice
            tone="danger"
            message={t("notices.onHoldBody", {
              reason: settlement.hold_reason || "-",
              time: settlement.held_at ? formatDateTime(settlement.held_at) : "-",
              actor: settlement.held_by?.name ?? "-",
            })}
          />
        )}

        {/* Two-Column Responsive Layout */}
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-admin-xl items-start">
          {/* Main Left Content: Accounting Ledger & Breakdown */}
          <div className="flex flex-col gap-admin-2xl min-w-0">
            {/* 1. Accounting Ledger Section */}
            <section
              aria-labelledby="ledger-heading"
              className="rounded-admin-md border border-admin-border bg-admin-surface overflow-hidden"
            >
              <div className="border-b border-admin-border p-admin-md bg-admin-surface">
                <h2 id="ledger-heading" className="text-admin-title-sm text-admin-ink font-semibold">
                  {t("ledger.title")}
                </h2>
                <p className="text-admin-body-sm text-admin-ink-subtle">
                  {t("ledger.subtitle")}
                </p>
              </div>

              {/* Responsive Scrollable Container */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="bg-admin-table-header border-b border-admin-border text-admin-table-head text-admin-ink-muted">
                      <th
                        scope="col"
                        className="py-admin-sm px-admin-md font-semibold sticky left-0 bg-admin-table-header z-10 border-r border-admin-border min-w-[260px]"
                      >
                        {t("ledger.colDescription")}
                      </th>
                      <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[200px]">
                        {t("ledger.colNote")}
                      </th>
                      <th
                        scope="col"
                        className="py-admin-sm px-admin-md font-semibold text-right min-w-[180px] border-l border-admin-border"
                      >
                        {t("ledger.colAmount")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-admin-border text-admin-table-cell">
                    {/* 1. Gross Revenue */}
                    <tr className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border font-medium text-admin-ink">
                        {t("ledger.grossRevenue")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-subtle">
                        {t("ledger.grossRevenueNote")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md text-admin-ink">
                        <AdminMoney amount={ledger.gross_revenue} />
                      </td>
                    </tr>

                    {/* 2. Organizer Discount */}
                    <tr className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink">
                        {t("ledger.organizerDiscount")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-subtle">
                        {t("ledger.organizerDiscountNote")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md text-admin-danger">
                        {ledger.organizer_discount > 0 ? (
                          <span>−{formatMoney(ledger.organizer_discount)}</span>
                        ) : (
                          <AdminEmptyValue />
                        )}
                      </td>
                    </tr>

                    {/* 3. Platform Subsidy */}
                    <tr className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink">
                        {t("ledger.platformSubsidy")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-subtle">
                        {t("ledger.platformSubsidyNote")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md text-admin-success">
                        {ledger.platform_discount_subsidy > 0 ? (
                          <span>+{formatMoney(ledger.platform_discount_subsidy)}</span>
                        ) : (
                          <AdminEmptyValue />
                        )}
                      </td>
                    </tr>

                    {/* 4. Platform Fee */}
                    <tr className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink">
                        {t("ledger.platformFee", { rate: ledger.platform_fee_percent ?? 5 })}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-subtle">
                        {t("ledger.platformFeeNote")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md text-admin-danger">
                        {ledger.platform_fee > 0 ? (
                          <span>−{formatMoney(ledger.platform_fee)}</span>
                        ) : (
                          <AdminEmptyValue />
                        )}
                      </td>
                    </tr>

                    {/* 5. Payment Gateway Fee */}
                    <tr className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink">
                        {t("ledger.gatewayFee")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-subtle">
                        {t("ledger.gatewayFeeNote")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md text-admin-danger">
                        {ledger.payment_gateway_fee > 0 ? (
                          <span>−{formatMoney(ledger.payment_gateway_fee)}</span>
                        ) : (
                          <AdminEmptyValue />
                        )}
                      </td>
                    </tr>

                    {/* 6. Refund To Buyers */}
                    <tr className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink">
                        {t("ledger.refundToBuyers")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-subtle">
                        {t("ledger.refundToBuyersNote")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md text-admin-danger">
                        {ledger.refund_amount_to_buyers > 0 ? (
                          <span>−{formatMoney(ledger.refund_amount_to_buyers)}</span>
                        ) : (
                          <AdminEmptyValue />
                        )}
                      </td>
                    </tr>

                    {/* 7. Organizer Refund Share */}
                    <tr className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink">
                        {t("ledger.organizerRefundShare")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-subtle">
                        {t("ledger.organizerRefundShareNote")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md text-admin-ink">
                        {ledger.organizer_refund_share > 0 ? (
                          <span>+{formatMoney(ledger.organizer_refund_share)}</span>
                        ) : (
                          <AdminEmptyValue />
                        )}
                      </td>
                    </tr>

                    {/* 8. Event Cancellation Debt */}
                    <tr className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink">
                        {t("ledger.eventCancellationDebt")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-subtle">
                        {t("ledger.eventCancellationDebtNote")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md text-admin-danger">
                        {ledger.event_cancellation_debt > 0 ? (
                          <span>−{formatMoney(ledger.event_cancellation_debt)}</span>
                        ) : (
                          <AdminEmptyValue />
                        )}
                      </td>
                    </tr>

                    {/* 9. Adjustments */}
                    <tr className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink">
                        {t("ledger.adjustments")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-subtle">
                        {ledger.adjustment_reason || t("ledger.adjustmentsNote")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md">
                        {ledger.adjustments !== 0 ? (
                          <span className={ledger.adjustments < 0 ? "text-admin-danger" : "text-admin-ink"}>
                            {ledger.adjustments > 0 ? `+${formatMoney(ledger.adjustments)}` : `−${formatMoney(Math.abs(ledger.adjustments))}`}
                          </span>
                        ) : (
                          <AdminEmptyValue />
                        )}
                      </td>
                    </tr>

                    {/* Total Row with Accounting Double Rule (2 lines 1px border-strong separated by 2px) */}
                    <tr
                      className="bg-admin-surface-sunken/40 font-semibold"
                      style={{
                        borderTop: "3px double var(--color-admin-border-strong, #B4BAC5)",
                      }}
                    >
                      <td
                        className="py-admin-md px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-number-total text-admin-ink uppercase tracking-wider"
                      >
                        {t("ledger.netRevenueTotal")}
                      </td>
                      <td className="py-admin-md px-admin-md text-admin-body-sm text-admin-ink-muted">
                        {t("dMilestone")}{" "}
                        {settlement.last_session_ends_at ? formatDateTime(settlement.last_session_ends_at) : "-"} ·{" "}
                        {t("payoutDue")} ({formatDateTime(settlement.payout_due_at)})
                      </td>
                      <td className="py-admin-md px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-total text-admin-ink text-base">
                        <AdminMoney amount={ledger.net_revenue} emphasis />
                      </td>
                    </tr>

                    {/* Sub-rows under total: Disbursed & Remaining */}
                    <tr className="bg-admin-surface text-admin-body-sm">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink-muted pl-admin-xl">
                        ↳ {t("ledger.paidSoFar")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-ink-subtle">
                        {payouts.length} {t("payoutHistory.colIndex").toLowerCase()}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border text-admin-ink">
                        <AdminMoney amount={paidAmount} />
                      </td>
                    </tr>

                    <tr className="bg-admin-surface text-admin-body-sm">
                      <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border text-admin-ink-muted pl-admin-xl">
                        ↳ {t("ledger.remainingPayable")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-ink-subtle">
                        {remainingAmount === 0 ? t("actions.fullyPaidNotice") : t("payoutDue")}
                      </td>
                      <td
                        className={cn(
                          "py-admin-sm px-admin-md text-right border-l border-admin-border font-semibold",
                          remainingAmount > 0 ? "text-admin-danger" : "text-admin-success"
                        )}
                      >
                        <AdminMoney amount={remainingAmount} emphasis={remainingAmount > 0} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* 2. Ticket Classes Breakdown Section */}
            <section
              aria-labelledby="ticket-breakdown-heading"
              className="rounded-admin-md border border-admin-border bg-admin-surface overflow-hidden"
            >
              <div className="border-b border-admin-border p-admin-md bg-admin-surface">
                <h2 id="ticket-breakdown-heading" className="text-admin-title-sm text-admin-ink font-semibold">
                  {t("ticketBreakdown.title")}
                </h2>
                <p className="text-admin-body-sm text-admin-ink-subtle">
                  {t("ticketBreakdown.subtitle")}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[560px]">
                  <thead>
                    <tr className="bg-admin-table-header border-b border-admin-border text-admin-table-head text-admin-ink-muted">
                      <th
                        scope="col"
                        className="py-admin-sm px-admin-md font-semibold sticky left-0 bg-admin-table-header z-10 border-r border-admin-border min-w-[180px]"
                      >
                        {t("ticketBreakdown.colClass")}
                      </th>
                      <th scope="col" className="py-admin-sm px-admin-md font-semibold text-right min-w-[110px]">
                        {t("ticketBreakdown.colQuantity")}
                      </th>
                      <th scope="col" className="py-admin-sm px-admin-md font-semibold text-right min-w-[130px]">
                        {t("ticketBreakdown.colUnitPrice")}
                      </th>
                      <th
                        scope="col"
                        className="py-admin-sm px-admin-md font-semibold text-right min-w-[150px] border-l border-admin-border"
                      >
                        {t("ticketBreakdown.colTotal")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-admin-border text-admin-table-cell">
                    {ticketClasses.map((item) => (
                      <tr key={item.id} className="hover:bg-admin-row-hover transition-colors">
                        <td className="py-admin-sm px-admin-md sticky left-0 bg-admin-surface z-10 border-r border-admin-border font-medium text-admin-ink">
                          {item.name ?? t("ticketBreakdown.allClasses", { session: item.session_name ?? "-" })}
                        </td>
                        <td className="py-admin-sm px-admin-md text-right font-admin-sans text-admin-number-md text-admin-ink">
                          {item.quantity_sold === null ? <AdminEmptyValue /> : item.quantity_sold.toLocaleString("vi-VN")}
                        </td>
                        <td className="py-admin-sm px-admin-md text-right font-admin-sans text-admin-number-md text-admin-ink">
                          {item.unit_price === null ? <AdminEmptyValue /> : <AdminMoney amount={item.unit_price} />}
                        </td>
                        <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-md font-medium text-admin-ink">
                          <AdminMoney amount={item.total_amount} />
                        </td>
                      </tr>
                    ))}
                    {/* Total summary footer */}
                    <tr className="bg-admin-table-header/50 font-semibold border-t-2 border-admin-border">
                      <td
                        className="py-admin-sm px-admin-md sticky left-0 bg-admin-table-header/50 z-10 border-r border-admin-border text-admin-ink"
                      >
                        {t("ticketBreakdown.totalTickets")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right font-admin-sans text-admin-number-total text-admin-ink">
                        {ticketClasses.some((item) => item.quantity_sold === null) ? (
                          <AdminEmptyValue />
                        ) : (
                          ticketClasses.reduce((sum, item) => sum + (item.quantity_sold ?? 0), 0).toLocaleString("vi-VN")
                        )}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right text-admin-body-sm text-admin-ink-muted">
                        {t("ticketBreakdown.totalGross")}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right border-l border-admin-border font-admin-sans text-admin-number-total text-admin-ink">
                        <AdminMoney
                          amount={ticketClasses.reduce((sum, item) => sum + item.total_amount, 0)}
                          emphasis
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* 3. Beneficiary Bank Account Panel */}
            <section
              aria-labelledby="bank-account-heading"
              className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg flex flex-col gap-admin-md"
            >
              <div>
                <h2 id="bank-account-heading" className="text-admin-title-sm text-admin-ink font-semibold">
                  {t("bankAccount.title")}
                </h2>
                <p className="text-admin-body-sm text-admin-ink-subtle">
                  {t("bankAccount.subtitle")}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-admin-md rounded-admin-sm bg-admin-surface-sunken p-admin-md border border-admin-border">
                <div className="flex flex-col gap-0.5">
                  <span className="text-admin-label-sm text-admin-ink-subtle">
                    {t("bankAccount.bank")}
                  </span>
                  <span className="text-admin-body-md text-admin-ink font-medium">
                    {settlement.bank_account_info?.bank_name ?? "Ngân hàng chưa cập nhật"}
                  </span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-admin-label-sm text-admin-ink-subtle">
                    {t("bankAccount.accountNumber")}
                  </span>
                  <AdminCode value={settlement.bank_account_info?.account_number ?? null} />
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-admin-label-sm text-admin-ink-subtle">
                    {t("bankAccount.accountHolder")}
                  </span>
                  <span className="text-admin-body-md text-admin-ink font-semibold uppercase">
                    {settlement.bank_account_info?.account_holder ?? "-"}
                  </span>
                </div>
              </div>

              <p className="text-admin-body-sm text-admin-ink-muted flex items-start gap-admin-xs">
                <span className="text-admin-ink-subtle">ⓘ</span>
                <span>{t("bankAccount.policyNote")}</span>
              </p>
            </section>

            {/* 4. Accountant Internal Notes */}
            <section
              aria-labelledby="accountant-notes-heading"
              className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg flex flex-col gap-admin-md"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 id="accountant-notes-heading" className="text-admin-title-sm text-admin-ink font-semibold">
                    {t("accountantNotes.title")}
                  </h2>
                  <p className="text-admin-body-sm text-admin-ink-subtle">
                    {t("accountantNotes.subtitle")}
                  </p>
                </div>
                {settlement.accountant_notes_updated_at && (
                  <span className="text-admin-body-sm text-admin-ink-subtle">
                    {t("accountantNotes.lastUpdated", {
                      time: formatDateTime(settlement.accountant_notes_updated_at),
                      actor: settlement.accountant_notes_updated_by?.name ?? "-",
                    })}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-admin-sm">
                <textarea
                  id="accountant-notes"
                  name="accountantNotes"
                  aria-label={t("accountantNotes.title")}
                  rows={3}
                  value={notesInput}
                  onChange={(e) => {
                    setNotesInput(e.target.value);
                    setIsNotesModified(true);
                  }}
                  placeholder={t("accountantNotes.placeholder")}
                  className="w-full rounded-admin-sm border border-admin-border-strong bg-admin-surface p-admin-md text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    disabled={!isNotesModified || !notesInput.trim() || updateNotesMutation.isPending}
                    className={cn(
                      adminButtonVariants({ variant: "secondary" }),
                      (!isNotesModified || !notesInput.trim() || updateNotesMutation.isPending) &&
                        "opacity-50 cursor-not-allowed"
                    )}
                  >
                    {updateNotesMutation.isPending
                      ? t("accountantNotes.saving")
                      : t("accountantNotes.saveButton")}
                  </button>
                </div>
              </div>
            </section>

            {/* 5. Payout History Section */}
            <section
              aria-labelledby="payout-history-heading"
              className="rounded-admin-md border border-admin-border bg-admin-surface overflow-hidden"
            >
              <div className="border-b border-admin-border p-admin-md bg-admin-surface">
                <h2 id="payout-history-heading" className="text-admin-title-sm text-admin-ink font-semibold">
                  {t("payoutHistory.title")}
                </h2>
                <p className="text-admin-body-sm text-admin-ink-subtle">
                  {t("payoutHistory.subtitle")}
                </p>
              </div>

              {payouts.length === 0 ? (
                <div className="p-admin-lg text-center text-admin-body-md text-admin-ink-muted">
                  {t("payoutHistory.empty")}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[600px]">
                    <thead>
                      <tr className="bg-admin-table-header border-b border-admin-border text-admin-table-head text-admin-ink-muted">
                        <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[70px]">
                          {t("payoutHistory.colIndex")}
                        </th>
                        <th scope="col" className="py-admin-sm px-admin-md font-semibold text-right min-w-[130px]">
                          {t("payoutHistory.colAmount")}
                        </th>
                        <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[180px]">
                          {t("payoutHistory.colRecipient")}
                        </th>
                        <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[140px]">
                          {t("payoutHistory.colRefCode")}
                        </th>
                        <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[120px]">
                          {t("payoutHistory.colCreatedBy")}
                        </th>
                        <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[140px]">
                          {t("payoutHistory.colTransferredAt")}
                        </th>
                        <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[120px]">
                          {t("payoutHistory.colDocument")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-admin-border text-admin-table-cell">
                      {payouts.map((payout, index) => (
                        <tr key={payout.id} className="hover:bg-admin-row-hover transition-colors">
                          <td className="py-admin-sm px-admin-md font-medium text-admin-ink">
                            #{index + 1}
                          </td>
                          <td className="py-admin-sm px-admin-md text-right font-admin-sans text-admin-number-md font-semibold text-admin-ink">
                            <AdminMoney amount={payout.amount} emphasis />
                          </td>
                          <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-muted">
                            <div className="font-medium text-admin-ink">
                              {payout.recipient_account.bank_name}
                            </div>
                            <div className="font-admin-mono text-admin-code-md">
                              {payout.recipient_account.account_number}
                            </div>
                            <div className="text-admin-ink-subtle uppercase text-[11px]">
                              {payout.recipient_account.account_holder}
                            </div>
                          </td>
                          <td className="py-admin-sm px-admin-md">
                            <AdminCode value={payout.reference_code} />
                          </td>
                          <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink">
                            {payout.created_by.name}
                          </td>
                          <td className="py-admin-sm px-admin-md">
                            <AdminDateTime value={payout.transferred_at} />
                          </td>
                          <td className="py-admin-sm px-admin-md text-admin-body-sm">
                            {payout.document_url ? (
                              <a
                                href={payout.document_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-admin-info hover:underline"
                              >
                                <span>{t("payoutHistory.viewDocument")}</span>
                                <ExternalLink size={12} />
                              </a>
                            ) : (
                              <span className="text-admin-ink-subtle">
                                {payout.note || t("payoutHistory.noDocument")}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 6. Audit Log */}
            <AdminAuditLog recordId={settlement.id} />
          </div>

          {/* Right Action / Decision Panel (sticky top on xl) */}
          <aside
            aria-labelledby="actions-heading"
            className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg flex flex-col gap-admin-lg xl:sticky xl:top-[60px]"
          >
            <div>
              <h2 id="actions-heading" className="text-admin-title-sm text-admin-ink font-semibold">
                {t("actions.panelTitle")}
              </h2>
              <div className="mt-admin-xs flex items-center justify-between text-admin-body-sm text-admin-ink-muted">
                <span>{t("actions.currentStatus")}:</span>
                <AdminStatusTag
                  tone={SETTLEMENT_TONE[settlement.status]}
                  label={tStatus(settlement.status)}
                />
              </div>
            </div>

            {/* Financial Quick Summary in Sidebar */}
            <div className="flex flex-col gap-admin-xs rounded-admin-sm bg-admin-surface-sunken p-admin-md border border-admin-border text-admin-body-sm">
              <div className="flex justify-between items-center text-admin-ink-muted">
                <span>{t("netRevenue")}:</span>
                <span className="font-semibold text-admin-ink font-admin-sans">
                  {formatMoney(settlement.net_revenue)}
                </span>
              </div>
              <div className="flex justify-between items-center text-admin-ink-muted">
                <span>{t("paidAmount")}:</span>
                <span className="font-semibold text-admin-ink font-admin-sans">
                  {formatMoney(paidAmount)}
                </span>
              </div>
              <div className="border-t border-admin-border pt-1 flex justify-between items-center font-medium">
                <span className="text-admin-ink">{t("remainingAmount")}:</span>
                <span
                  className={cn(
                    "font-semibold font-admin-sans",
                    remainingAmount > 0 ? "text-admin-danger" : "text-admin-success"
                  )}
                >
                  {formatMoney(remainingAmount)}
                </span>
              </div>
            </div>

            {/* Action Buttons based on Business Status */}
            <div className="flex flex-col gap-admin-sm">
              {/* 1. APPROVE NUMBERS (from CALCULATED only) */}
              {settlement.status === "CALCULATED" && (
                <button
                  type="button"
                  onClick={() => setIsApproveOpen(true)}
                  className={adminButtonVariants({ variant: "primary" })}
                >
                  <FileCheck2 size={16} className="mr-1.5" />
                  <span>{t("actions.approveButton")}</span>
                </button>
              )}

              {/* 2. PUT ON HOLD (when CALCULATED or APPROVED; BE rejects PARTIALLY_PAID/PAID) */}
              {(settlement.status === "CALCULATED" || settlement.status === "APPROVED") && (
                <button
                  type="button"
                  onClick={() => setIsHoldOpen(true)}
                  className={adminButtonVariants({ variant: "secondary" })}
                >
                  <Lock size={16} className="mr-1.5" />
                  <span>{t("actions.holdButton")}</span>
                </button>
              )}

              {/* 3. RELEASE HOLD (when ON_HOLD) */}
              {settlement.status === "ON_HOLD" && (
                <button
                  type="button"
                  onClick={() => setIsReleaseOpen(true)}
                  className={adminButtonVariants({ variant: "primary" })}
                >
                  <RotateCcw size={16} className="mr-1.5" />
                  <span>{t("actions.releaseHoldButton")}</span>
                </button>
              )}

              {/* 4. CONFIRM PAYOUT (when APPROVED or PARTIALLY_PAID) */}
              {(settlement.status === "APPROVED" || settlement.status === "PARTIALLY_PAID") && (
                <>
                  {settlement.has_pending_bank_change || settlement.bank_change_check_failed ? (
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        disabled
                        className={cn(
                          adminButtonVariants({ variant: "primary" }),
                          "opacity-50 cursor-not-allowed"
                        )}
                        title={t(settlement.bank_change_check_failed ? "actions.payoutBankCheckFailed" : "actions.payoutBlockedBankChange")}
                      >
                        <Banknote size={16} className="mr-1.5" />
                        <span>{t("actions.confirmPayoutButton")}</span>
                      </button>
                      <p className="text-admin-body-sm text-admin-danger flex items-start gap-1">
                        <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                        <span>{t(settlement.bank_change_check_failed ? "actions.payoutBankCheckFailed" : "actions.payoutBlockedBankChange")}</span>
                      </p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsPayoutOpen(true)}
                      className={adminButtonVariants({ variant: "primary" })}
                    >
                      <Banknote size={16} className="mr-1.5" />
                      <span>{t("actions.confirmPayoutButton")}</span>
                    </button>
                  )}
                </>
              )}

              {/* 5. FULLY PAID NOTICE */}
              {settlement.status === "PAID" && (
                <div className="flex items-center gap-admin-sm rounded-admin-sm bg-admin-success-surface p-admin-md border border-admin-success/30 text-admin-success text-admin-body-sm font-medium">
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span>{t("actions.fullyPaidNotice")}</span>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Dialog 1: Approve Settlement */}
      <AdminConfirmDialog
        isOpen={isApproveOpen}
        onClose={() => setIsApproveOpen(false)}
        title={t("dialogs.approveTitle", { code: formatDisplayCode("settlement", settlement.id, settlement.settlement_number) })}
        consequences={[
          t("dialogs.approveBody1", { amount: formatMoney(settlement.net_revenue) }),
          t("dialogs.approveBody2"),
        ]}
        confirmLabel={t("dialogs.approveConfirm")}
        pendingLabel={t("dialogs.approveProcessing")}
        tone="primary"
        describeError={describeError}
        onConfirm={async () => {
          await approveMutation.mutateAsync(settlement.id);
          setIsApproveOpen(false);
          setToastMessage(t("toast.approveSuccess"));
        }}
      />

      {/* Dialog 2: Put on Hold */}
      <AdminConfirmDialog
        isOpen={isHoldOpen}
        onClose={() => setIsHoldOpen(false)}
        title={t("dialogs.holdTitle", { code: formatDisplayCode("settlement", settlement.id, settlement.settlement_number) })}
        consequences={[t("dialogs.holdBody")]}
        note={{
          label: t("dialogs.holdReasonLabel"),
          required: true,
        }}
        confirmLabel={t("dialogs.holdConfirm")}
        pendingLabel={t("dialogs.holdProcessing")}
        tone="danger"
        describeError={describeError}
        onConfirm={async (input) => {
          await holdMutation.mutateAsync({
            id: settlement.id,
            reason: input.note,
          });
          setIsHoldOpen(false);
          setToastMessage(t("toast.holdSuccess"));
        }}
      />

      {/* Dialog 3: Release Hold */}
      <AdminConfirmDialog
        isOpen={isReleaseOpen}
        onClose={() => setIsReleaseOpen(false)}
        title={t("dialogs.releaseTitle", { code: formatDisplayCode("settlement", settlement.id, settlement.settlement_number) })}
        consequences={[t("dialogs.releaseBody")]}
        note={{
          label: t("dialogs.releaseNoteLabel"),
          required: false,
        }}
        confirmLabel={t("dialogs.releaseConfirm")}
        pendingLabel={t("dialogs.releaseProcessing")}
        tone="primary"
        describeError={describeError}
        onConfirm={async (input) => {
          await releaseHoldMutation.mutateAsync({
            id: settlement.id,
            note: input.note,
          });
          setIsReleaseOpen(false);
          setToastMessage(t("toast.releaseSuccess"));
        }}
      />

      {/* Dialog 4: Confirm Payout Modal */}
      <PayoutConfirmModal
        key={`${isPayoutOpen}-${remainingAmount}`}
        isOpen={isPayoutOpen}
        onClose={() => setIsPayoutOpen(false)}
        settlement={settlement}
        remainingAmount={remainingAmount}
        describeError={describeError}
        onConfirm={async (payload) => {
          await confirmPayoutMutation.mutateAsync({
            id: settlement.id,
            payload,
          });
          setIsPayoutOpen(false);
          setToastMessage(t("toast.payoutSuccess"));
        }}
      />
    </AdminPage>
  );
}

/* ==========================================================================
   Payout Confirmation Modal (TASK 11)
   ========================================================================== */

const PAYOUT_PROOF_TYPES = ["image/png", "image/jpeg", "application/pdf"];
const PAYOUT_PROOF_MAX_BYTES = 10 * 1024 * 1024;

interface PayoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  settlement: SettlementDetailDto;
  remainingAmount: number;
  describeError: (error: unknown) => string;
  onConfirm: (payload: {
    amount: number;
    referenceCode: string;
    transferredAt: string;
    proof?: File | null;
    note?: string | null;
  }) => Promise<void>;
}

function PayoutConfirmModal({
  isOpen,
  onClose,
  settlement,
  remainingAmount,
  describeError,
  onConfirm,
}: PayoutConfirmModalProps) {
  const t = useTranslations("AdminSettlementDetail.dialogs");
  const { formatMoney } = useAdminFormatters();

  const [amountInput, setAmountInput] = useState(String(remainingAmount));
  const [refCode, setRefCode] = useState("");
  const [transferredAt, setTransferredAt] = useState(() => {
    // Current time in local ISO YYYY-MM-DDTHH:mm
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  });
  const [proof, setProof] = useState<File | null>(null);
  const [noteText, setNoteText] = useState("");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;

    const numAmount = Number(amountInput);
    if (isNaN(numAmount) || numAmount <= 0 || numAmount > remainingAmount) {
      setErrorMessage(t("payoutInvalidAmount", { remaining: formatMoney(remainingAmount) }));
      return;
    }

    if (!refCode.trim()) {
      setErrorMessage(t("payoutMissingRef"));
      return;
    }

    if (proof && (!PAYOUT_PROOF_TYPES.includes(proof.type) || proof.size > PAYOUT_PROOF_MAX_BYTES)) {
      setErrorMessage(t("payoutProofInvalid"));
      return;
    }

    setIsPending(true);
    setErrorMessage(null);

    try {
      await onConfirm({
        amount: numAmount,
        referenceCode: refCode.trim(),
        transferredAt: new Date(transferredAt).toISOString(),
        proof,
        note: noteText.trim() || null,
      });
    } catch (err: unknown) {
      setIsPending(false);
      setErrorMessage(describeError(err));
    }
  };

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => !open && !isPending && onClose()}
      isDismissable={!isPending}
      className={cn(
        ADMIN_OVERLAY_ROOT_CLASS,
        "fixed inset-0 z-50 flex items-center justify-center bg-admin-ink/40 p-admin-lg data-[entering]:animate-admin-fade-in",
      )}
    >
      <Modal className="max-h-full w-full max-w-[540px] overflow-y-auto rounded-admin-md border border-admin-border-strong bg-admin-surface p-admin-xl shadow-admin-overlay text-admin-ink focus:outline-none">
        <Dialog role="alertdialog" aria-label={t("payoutTitle")} className="focus:outline-none">
          <Heading slot="title" className="text-admin-title-sm font-semibold text-admin-ink">
            {t("payoutTitle")}
          </Heading>
          <p className="mt-1 text-admin-body-sm text-admin-ink-muted">
            {t("payoutSubtitle")}
          </p>

          {/* Recipient Account Details Summary */}
          <div className="mt-admin-md rounded-admin-sm bg-admin-surface-sunken p-admin-md border border-admin-border text-admin-body-sm flex flex-col gap-1">
            <div className="flex justify-between">
              <span className="text-admin-ink-subtle">{t("payoutRecipientBank")}</span>
              <span className="font-medium text-admin-ink">
                {settlement.bank_account_info?.bank_name}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-admin-ink-subtle">{t("payoutRecipientAccount")}</span>
              <span className="font-admin-mono font-medium text-admin-ink">
                {settlement.bank_account_info?.account_number}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-admin-ink-subtle">{t("payoutRecipientHolder")}</span>
              <span className="font-semibold text-admin-ink uppercase">
                {settlement.bank_account_info?.account_holder}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-admin-lg flex flex-col gap-admin-md">
            {errorMessage && (
              <AdminNotice tone="danger" message={errorMessage} />
            )}

            {/* Payout Amount Field */}
            <div className="flex flex-col gap-1">
              <label htmlFor="payout-amount" className="text-admin-label-md text-admin-ink font-medium">
                {t("payoutAmountLabel")} <span className="text-admin-danger">*</span>
              </label>
              <input
                id="payout-amount"
                name="amount"
                type="number"
                min={1}
                max={remainingAmount}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                required
                className="h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-sans text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
              />
              <span className="text-admin-body-sm text-admin-ink-subtle">
                {t("payoutAmountHelper", { remaining: formatMoney(remainingAmount) })}
              </span>
            </div>

            {/* Reference Number Field */}
            <div className="flex flex-col gap-1">
              <label htmlFor="payout-ref" className="text-admin-label-md text-admin-ink font-medium">
                {t("payoutRefCodeLabel")} <span className="text-admin-danger">*</span>
              </label>
              <input
                id="payout-ref"
                name="referenceCode"
                type="text"
                value={refCode}
                onChange={(e) => setRefCode(e.target.value)}
                placeholder={t("payoutRefCodePlaceholder")}
                required
                className="h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-mono text-admin-code-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
              />
            </div>

            {/* Transfer Time Field */}
            <div className="flex flex-col gap-1">
              <label htmlFor="payout-time" className="text-admin-label-md text-admin-ink font-medium">
                {t("payoutTransferredAtLabel")} <span className="text-admin-danger">*</span>
              </label>
              <input
                id="payout-time"
                name="transferredAt"
                type="datetime-local"
                value={transferredAt}
                onChange={(e) => setTransferredAt(e.target.value)}
                required
                className="h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-sans text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
              />
            </div>

            {/* Transfer proof (optional) */}
            <div className="flex flex-col gap-1">
              <label htmlFor="payout-proof" className="text-admin-label-md text-admin-ink font-medium">
                {t("payoutProofLabel")}
              </label>
              <input
                id="payout-proof"
                name="proof"
                type="file"
                accept={PAYOUT_PROOF_TYPES.join(",")}
                onChange={(e) => setProof(e.target.files?.[0] ?? null)}
                aria-describedby="payout-proof-helper"
                className="rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md py-2 text-admin-body-md text-admin-ink file:mr-3 file:rounded-admin-sm file:border-0 file:bg-admin-surface-sunken file:px-3 file:py-1.5 file:text-admin-label-md file:text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
              />
              <span id="payout-proof-helper" className="text-admin-body-sm text-admin-ink-subtle">
                {t("payoutProofHelper")}
              </span>
            </div>

            {/* Notes (optional) */}
            <div className="flex flex-col gap-1">
              <label htmlFor="payout-note" className="text-admin-label-md text-admin-ink font-medium">
                {t("payoutNoteLabel")}
              </label>
              <input
                id="payout-note"
                name="note"
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={t("payoutNotePlaceholder")}
                className="h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-sans text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
              />
            </div>

            {/* Modal Actions */}
            <div className="mt-admin-md flex items-center justify-between gap-admin-md border-t border-admin-border pt-admin-md">
              <button
                type="button"
                onClick={onClose}
                disabled={isPending}
                className={adminButtonVariants({ variant: "secondary" })}
              >
                {t("cancel")}
              </button>
              <button
                type="submit"
                disabled={isPending}
                className={cn(
                  adminButtonVariants({ variant: "primary" }),
                  isPending && "opacity-50 cursor-not-allowed"
                )}
              >
                {isPending ? t("payoutProcessing") : t("payoutConfirm")}
              </button>
            </div>
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
