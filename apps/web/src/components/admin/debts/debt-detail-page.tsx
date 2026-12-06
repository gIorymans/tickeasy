"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  History,
  Link as LinkIcon,
  Receipt,
} from "lucide-react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Link } from "@/i18n/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import {
  AdminCode,
  AdminDateTime,
  AdminMoney,
} from "@/components/admin/ui/admin-cells";
import {
  adminButtonVariants,
} from "@/components/admin/ui/admin-button-variants";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_OVERLAY_ROOT_CLASS } from "@/components/admin/ui/admin-overlay";
import {
  ADMIN_ROUTES,
  adminEventReviewPath,
  adminSettlementPath,
} from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { formatDisplayCode } from "@/lib/format/display-code";
import {
  useDebtDetail,
  useRecordDebtPayment,
  useRejectDebtPayment,
  useVerifyDebtPayment,
} from "@/hooks/use-admin-debts";
import { DEBT_TONE } from "@/lib/admin/status";
import { cn } from "@/lib/cn";
import type { DebtDetailDto, DebtPaymentRecordDto } from "@/types/admin";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

interface DebtDetailPageProps {
  id: string;
}

/**
 * Screen Chi tiết công nợ và Ghi nhận trả nợ (TASK 12).
 * Features:
 * - Breadcrumb navigation back to /admin/debts.
 * - Header: Debt code, Organizer, Related event, Status, Incurred date.
 * - 3 big stat cards: Total debt, Paid, Remaining balance (danger format).
 * - Linked references: Related settlement period, Related event, Reason detail.
 * - Payment history table with accounting double rule total line.
 * - Action modal: Record organizer repayment with real figure consequences and double-click protection.
 * - Footer: System audit log (AdminAuditLog).
 */
export function DebtDetailPage({ id }: DebtDetailPageProps) {
  const describeError = useAdminErrorMessage();
  const t = useTranslations("AdminDebtDetail");
  const tDebts = useTranslations("AdminDebts");
  const tStatus = useTranslations("AdminStatus.debt");
  const { formatMoney, formatDateTime } = useAdminFormatters();

  const debtQuery = useDebtDetail(id);
  const recordMutation = useRecordDebtPayment();
  const verifyMutation = useVerifyDebtPayment();
  const rejectMutation = useRejectDebtPayment();
  const [rejectTarget, setRejectTarget] = useState<DebtPaymentRecordDto | null>(null);
  const [paymentActionError, setPaymentActionError] = useState<string | null>(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Modal state
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentInitialMode, setPaymentInitialMode] = useState<"FULL" | "PARTIAL">("PARTIAL");

  const handleOpenPayment = (mode: "FULL" | "PARTIAL") => {
    setPaymentInitialMode(mode);
    setIsPaymentModalOpen(true);
  };

  if (debtQuery.isPending) {
    return (
      <AdminPage>
        <div className="flex h-64 items-center justify-center">
          <p className="text-admin-body-md text-admin-ink-muted">{t("loading")}</p>
        </div>
      </AdminPage>
    );
  }

  if (debtQuery.isError || !debtQuery.data) {
    return (
      <AdminPage>
        <div className="flex flex-col gap-admin-md p-admin-xl">
          <AdminNotice
            tone="danger"
            message={debtQuery.isError ? t("errorLoading") : t("notFound")}
            action={
              <Link
                href={ADMIN_ROUTES.debts}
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

  const debt: DebtDetailDto = debtQuery.data;
  const originalAmount = debt.original_amount ?? debt.amount;
  const paidAmount = debt.paid_amount;
  const remainingAmount = debt.remaining_amount;
  const paidPercent =
    originalAmount > 0
      ? Math.min(100, Math.round((paidAmount / originalAmount) * 100))
      : 0;

  const canRecordPayment =
    debt.status === "UNPAID" || debt.status === "PARTIALLY_PAID";

  const payments = debt.payments ?? [];

  return (
    <AdminPage>
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-admin-sm rounded-admin-sm bg-admin-ink px-admin-md py-admin-sm text-admin-body-sm text-admin-surface shadow-admin-overlay transition-all animate-admin-fade-in"
        >
          <CheckCircle2 size={16} className="text-admin-success shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="flex flex-col gap-admin-xl pb-admin-3xl">
        {/* Navigation Breadcrumb / Back Link */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-admin-sm text-admin-body-sm text-admin-ink-muted">
          <Link
            href={ADMIN_ROUTES.debts}
            className="inline-flex items-center gap-admin-xs hover:text-admin-ink transition-colors"
          >
            <ArrowLeft size={16} />
            <span>{t("backToList")}</span>
          </Link>
          <span aria-hidden className="text-admin-ink-subtle">/</span>
          <span className="font-admin-mono text-admin-ink font-medium">
            {formatDisplayCode("debt", debt.id, debt.debt_code)}
          </span>
        </nav>

        {/* Top Header */}
        <header className="flex flex-col gap-admin-md border-b border-admin-border pb-admin-lg">
          <div className="flex flex-wrap items-start justify-between gap-admin-md">
            <div className="flex flex-col gap-admin-xs">
              <div className="flex items-center gap-admin-sm">
                <AdminCode value={formatDisplayCode("debt", debt.id, debt.debt_code)} />
                <AdminStatusTag
                  tone={DEBT_TONE[debt.status]}
                  label={tStatus(debt.status)}
                />
              </div>
              <h1 className="text-admin-title-lg text-admin-ink font-bold mt-1">
                {debt.organizer_name}
              </h1>
              <p className="text-admin-body-md text-admin-ink-muted">
                Sự kiện: <span className="font-medium text-admin-ink">{debt.event_name}</span>
              </p>
            </div>

            {/* Incurred Date & Action Buttons */}
            <div className="flex flex-wrap items-center gap-admin-md">
              <div className="text-right">
                <span className="block text-admin-body-sm text-admin-ink-subtle">
                  {t("incurredAt")}
                </span>
                <AdminDateTime value={debt.created_at || debt.incurred_at} />
              </div>

              {canRecordPayment && (
                <div className="flex items-center gap-admin-sm">
                  <button
                    type="button"
                    onClick={() => handleOpenPayment("PARTIAL")}
                    className={cn(
                      adminButtonVariants({ variant: "secondary" }),
                      "shadow-sm"
                    )}
                  >
                    <Coins aria-hidden size={16} strokeWidth={2} />
                    {t("actions.payInstallmentButton")}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPayment("FULL")}
                    className={cn(
                      adminButtonVariants({ variant: "primary" }),
                      "shadow-sm"
                    )}
                  >
                    <CheckCircle2 aria-hidden size={16} strokeWidth={2} />
                    {t("actions.payFullButton")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* 3 Big Stat Cards */}
        <section aria-label="Thống kê tài chính công nợ" className="grid grid-cols-1 md:grid-cols-3 gap-admin-md">
          {/* 1. Tổng nợ phát sinh */}
          <div className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg flex flex-col justify-between">
            <div>
              <span className="text-admin-label-md font-medium text-admin-ink-muted">
                {t("totalDebtAmount")}
              </span>
              <div className="text-admin-title-lg font-bold text-admin-ink font-admin-sans mt-2">
                <AdminMoney amount={originalAmount} emphasis />
              </div>
            </div>
            <p className="text-admin-body-sm text-admin-ink-subtle mt-2">
              {t("totalDebtAmountSub")}
            </p>
          </div>

          {/* 2. Đã thanh toán */}
          <div className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg flex flex-col justify-between">
            <div>
              <span className="text-admin-label-md font-medium text-admin-ink-muted">
                {t("paidAmount")}
              </span>
              <div className="text-admin-title-lg font-bold text-admin-success font-admin-sans mt-2">
                <AdminMoney amount={paidAmount} emphasis />
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between text-admin-body-sm">
              <span className="text-admin-ink-subtle">{t("repaymentProgress")}</span>
              <span className="font-semibold text-admin-success font-admin-sans">
                {t("paidPercentage", { percent: paidPercent })}
              </span>
            </div>
          </div>

          {/* 3. Còn lại phải thu (Danger) */}
          <div className="rounded-admin-md border border-admin-danger/30 bg-admin-danger-surface p-admin-lg flex flex-col justify-between">
            <div>
              <span className="text-admin-label-md font-semibold text-admin-danger">
                {t("remainingAmount")}
              </span>
              <div className="text-admin-title-lg font-extrabold text-admin-danger font-admin-sans mt-2">
                {remainingAmount > 0 ? (
                  <AdminMoney amount={remainingAmount} emphasis />
                ) : (
                  <AdminMoney amount={0} emphasis />
                )}
              </div>
            </div>
            <p className="text-admin-body-sm text-admin-ink-muted mt-2">
              {remainingAmount > 0
                ? "Nghĩa vụ chưa thu hồi, cần ban tổ chức chuyển khoản"
                : "Đã hoàn thành thu hồi 100% công nợ"}
            </p>
          </div>
        </section>

        {/* Section: Quản lý kế hoạch thanh toán theo đợt & Tất toán */}
        <section
          aria-labelledby="installment-plan-heading"
          className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg flex flex-col gap-admin-md"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-admin-md">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-admin-sm">
                <h2 id="installment-plan-heading" className="text-admin-title-sm font-semibold text-admin-ink flex items-center gap-admin-sm">
                  <Receipt size={18} className="text-admin-ink-subtle" />
                  {t("actions.installmentPlanTitle")}
                </h2>
                <span className="rounded bg-admin-surface-sunken px-2 py-0.5 text-admin-label-sm font-medium text-admin-ink">
                  {payments.length > 0
                    ? t("actions.installmentCount", { count: payments.length })
                    : t("actions.installmentPending")}
                </span>
              </div>
              <p className="text-admin-body-sm text-admin-ink-subtle">
                {t("actions.installmentPlanDesc")}
              </p>
            </div>

            {canRecordPayment && (
              <div className="flex items-center gap-admin-sm">
                <button
                  type="button"
                  onClick={() => handleOpenPayment("PARTIAL")}
                  className={adminButtonVariants({ variant: "secondary" })}
                >
                  <Coins size={14} />
                  {t("actions.payInstallmentButton")} (#{payments.length + 1})
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenPayment("FULL")}
                  className={adminButtonVariants({ variant: "primary" })}
                >
                  <CheckCircle2 size={14} />
                  {t("actions.payFullButton")}
                </button>
              </div>
            )}
          </div>

          {/* Progress bar visual for installments */}
          <div className="flex flex-col gap-1.5 pt-admin-xs">
            <div className="flex items-center justify-between text-admin-body-sm">
              <span className="text-admin-ink-muted">
                Đã thu hồi: <strong className="text-admin-ink font-semibold">{formatMoney(paidAmount)}</strong> / {formatMoney(originalAmount)}
              </span>
              <span className="font-semibold text-admin-success font-admin-sans">
                {t("paidPercentage", { percent: paidPercent })}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-admin-surface-sunken border border-admin-border overflow-hidden">
              <div
                className={cn(
                  "h-full transition-all duration-300",
                  paidPercent >= 100 ? "bg-admin-success" : "bg-admin-primary"
                )}
                style={{ width: `${paidPercent}%` }}
              />
            </div>
          </div>
        </section>

        {/* Linked References Section */}
        <section
          aria-labelledby="linked-references-heading"
          className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg flex flex-col gap-admin-md"
        >
          <h2 id="linked-references-heading" className="text-admin-title-sm font-semibold text-admin-ink flex items-center gap-admin-sm">
            <LinkIcon size={18} className="text-admin-ink-subtle" />
            Căn cứ phát sinh & Liên kết liên quan
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-admin-lg">
            {/* Left: Linked Entities */}
            <dl className="divide-y divide-admin-border text-admin-body-md">
              <div className="py-2.5 flex justify-between items-center">
                <dt className="text-admin-ink-subtle">{t("settlementLink")}:</dt>
                <dd>
                  {debt.settlement_number ? (
                    <Link
                      href={debt.settlement_id ? adminSettlementPath(debt.settlement_id) : ADMIN_ROUTES.settlements}
                      className="inline-flex items-center gap-1 font-admin-mono text-admin-primary hover:underline font-medium"
                    >
                      {formatDisplayCode("settlement", debt.settlement_id, debt.settlement_number)}
                      <ArrowUpRight size={14} />
                    </Link>
                  ) : (
                    <span className="text-admin-ink-subtle">{t("settlementNone")}</span>
                  )}
                </dd>
              </div>

              <div className="py-2.5 flex justify-between items-center">
                <dt className="text-admin-ink-subtle">{t("event")}:</dt>
                <dd>
                  <Link
                    href={debt.event_id ? adminEventReviewPath(debt.event_id) : ADMIN_ROUTES.eventReviews}
                    className="inline-flex items-center gap-1 text-admin-primary hover:underline font-medium text-right max-w-[280px] truncate"
                  >
                    {debt.event_name}
                    <ArrowUpRight size={14} />
                  </Link>
                </dd>
              </div>

              <div className="py-2.5 flex justify-between items-center">
                <dt className="text-admin-ink-subtle">{t("reasonType")}:</dt>
                <dd className="font-medium text-admin-ink">
                  {debt.reason_type === "EVENT_CANCELLATION"
                    ? tDebts("reasons.EVENT_CANCELLATION")
                    : debt.reason_type === "ADJUSTMENT"
                      ? tDebts("reasons.ADJUSTMENT")
                      : tDebts("reasons.OTHER")}
                </dd>
              </div>
            </dl>

            {/* Right: Detailed grounds/reason description */}
            <div className="rounded-admin-sm bg-admin-surface-sunken p-admin-md border border-admin-border flex flex-col gap-1">
              <span className="text-admin-label-sm font-semibold text-admin-ink">
                {t("reasonDetail")}
              </span>
              <p className="text-admin-body-sm text-admin-ink-muted leading-relaxed">
                {debt.reason_detail || "Chưa có mô tả chi tiết căn cứ phát sinh."}
              </p>
            </div>
          </div>
        </section>

        {paymentActionError && <AdminNotice tone="danger" message={paymentActionError} />}

        {/* Payment History Table */}
        <section
          aria-labelledby="payment-history-heading"
          className="rounded-admin-md border border-admin-border bg-admin-surface overflow-hidden"
        >
          <div className="border-b border-admin-border p-admin-md md:px-admin-lg bg-admin-surface flex items-center justify-between">
            <div>
              <h2 id="payment-history-heading" className="text-admin-title-sm font-semibold text-admin-ink flex items-center gap-admin-sm">
                <History size={18} className="text-admin-ink-subtle" />
                {t("paymentHistory.title")}
              </h2>
              <p className="text-admin-body-sm text-admin-ink-subtle">
                {t("paymentHistory.subtitle")}
              </p>
            </div>

            {canRecordPayment && (
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(true)}
                className={adminButtonVariants({ variant: "secondary" })}
              >
                <Coins size={14} />
                Ghi nhận đợt mới
              </button>
            )}
          </div>

          {payments.length === 0 ? (
            <div className="p-admin-xl text-center text-admin-body-md text-admin-ink-muted">
              {t("paymentHistory.empty")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-admin-table-header border-b border-admin-border text-admin-table-head text-admin-ink-muted">
                    <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[70px]">
                      {t("paymentHistory.colIndex")}
                    </th>
                    <th scope="col" className="py-admin-sm px-admin-md font-semibold text-right min-w-[140px]">
                      {t("paymentHistory.colAmount")}
                    </th>
                    <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[160px]">
                      {t("paymentHistory.colRefCode")}
                    </th>
                    <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[140px]">
                      {t("paymentHistory.colRecordedBy")}
                    </th>
                    <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[150px]">
                      {t("paymentHistory.colPaidAt")}
                    </th>
                    <th scope="col" className="py-admin-sm px-admin-md font-semibold min-w-[160px]">
                      {t("paymentHistory.colDocument")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-admin-border text-admin-table-cell">
                  {payments.map((p, idx) => (
                    <tr key={p.id} className="hover:bg-admin-row-hover transition-colors">
                      <td className="py-admin-sm px-admin-md font-medium text-admin-ink">
                        #{p.installment_no ?? (payments.length - idx)}
                      </td>
                      <td className="py-admin-sm px-admin-md text-right font-admin-sans text-admin-number-md font-semibold text-admin-success">
                        <AdminMoney amount={p.amount} emphasis />
                      </td>
                      <td className="py-admin-sm px-admin-md font-admin-mono text-admin-code-md text-admin-ink">
                        <AdminCode value={p.reference_code} />
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink">
                        {p.recorded_by?.name ?? "Hệ thống"}
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-muted">
                        <AdminDateTime value={p.transferred_at || p.paid_at} />
                      </td>
                      <td className="py-admin-sm px-admin-md text-admin-body-sm text-admin-ink-muted">
                        <span className="block">{p.note || "-"}</span>
                        {p.status === "VERIFIED" && (
                          <span className="mt-1 inline-flex rounded-full bg-admin-success-surface px-2 py-0.5 text-admin-label-sm font-semibold text-admin-success">
                            {t("paymentHistory.verified")}
                          </span>
                        )}
                        {p.status === "REJECTED" && (
                          <span className="mt-1 block text-admin-label-sm font-semibold text-admin-danger">
                            {t("paymentHistory.rejected", { reason: p.rejected_reason ?? "-" })}
                          </span>
                        )}
                        {p.status === "PENDING_VERIFICATION" && (
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                setPaymentActionError(null);
                                try {
                                  await verifyMutation.mutateAsync({ debtId: debt.id, paymentId: p.id });
                                  showToast(t("paymentHistory.verifySuccess"));
                                } catch (error) {
                                  setPaymentActionError(describeError(error, t("paymentHistory.actionError")));
                                }
                              }}
                              disabled={verifyMutation.isPending}
                              className={adminButtonVariants({ variant: "primary" })}
                            >
                              {t("paymentHistory.verify")}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentActionError(null);
                                setRejectTarget(p);
                              }}
                              className={adminButtonVariants({ variant: "danger-outline" })}
                            >
                              {t("paymentHistory.reject")}
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}

                  {/* Accounting Double Rule Total Row */}
                  <tr
                    className="bg-admin-surface-sunken/40 font-semibold"
                    style={{
                      borderTop: "3px double var(--color-admin-border-strong, #B4BAC5)",
                    }}
                  >
                    <td className="py-admin-md px-admin-md font-bold text-admin-ink uppercase tracking-wider">
                      TỔNG ĐÃ THU
                    </td>
                    <td className="py-admin-md px-admin-md text-right font-admin-sans text-admin-number-total text-admin-success font-bold">
                      <AdminMoney amount={paidAmount} emphasis />
                    </td>
                    <td colSpan={4} className="py-admin-md px-admin-md text-admin-body-sm text-admin-ink-subtle">
                      Còn lại phải thu:{" "}
                      <span className="font-bold text-admin-danger font-admin-sans ml-1">
                        {formatMoney(remainingAmount)}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Audit Log at the bottom */}
        <AdminAuditLog recordId={debt.id} />
      </div>

      {/* Repayment Modal */}
      {isPaymentModalOpen && (
        <DebtPaymentDetailModal
          key={`${paymentInitialMode}-${debt.remaining_amount}`}
          isOpen={isPaymentModalOpen}
          debt={debt}
          initialMode={paymentInitialMode}
          onClose={() => setIsPaymentModalOpen(false)}
          onSuccess={() => {
            setIsPaymentModalOpen(false);
            showToast(t("toast.recordSuccess"));
          }}
        />
      )}

      <AdminConfirmDialog
        isOpen={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title={t("paymentHistory.rejectTitle")}
        consequences={[t("paymentHistory.rejectBody")]}
        note={{ label: t("paymentHistory.rejectReason"), required: true }}
        confirmLabel={t("paymentHistory.reject")}
        pendingLabel={t("paymentHistory.rejecting")}
        tone="danger"
        describeError={(error) => describeError(error, t("paymentHistory.actionError"))}
        onConfirm={async ({ note }) => {
          if (!rejectTarget) return;
          await rejectMutation.mutateAsync({
            debtId: debt.id,
            paymentId: rejectTarget.id,
            reason: note,
          });
          setRejectTarget(null);
          showToast(t("paymentHistory.rejectSuccess"));
        }}
      />
    </AdminPage>
  );
}

interface DebtPaymentDetailModalProps {
  isOpen: boolean;
  debt: DebtDetailDto;
  initialMode?: "FULL" | "PARTIAL";
  onClose: () => void;
  onSuccess: () => void;
}

function DebtPaymentDetailModal({
  isOpen,
  debt,
  initialMode = "PARTIAL",
  onClose,
  onSuccess,
}: DebtPaymentDetailModalProps) {
  const describeError = useAdminErrorMessage();
  const t = useTranslations("AdminDebtDetail.dialogs");
  const { formatMoney } = useAdminFormatters();
  const recordMutation = useRecordDebtPayment();

  const [mode, setMode] = useState<"FULL" | "PARTIAL">(initialMode);
  const [amountInput, setAmountInput] = useState(() =>
    initialMode === "FULL" ? String(debt.remaining_amount) : String(Math.round(debt.remaining_amount * 0.5) || debt.remaining_amount)
  );
  const [refCode, setRefCode] = useState("");
  const [transferredAt, setTransferredAt] = useState(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  });
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const isSubmitting = useRef(false);

  const handleSelectMode = (newMode: "FULL" | "PARTIAL") => {
    setMode(newMode);
    if (newMode === "FULL") {
      setAmountInput(String(debt.remaining_amount));
    } else {
      setAmountInput(String(Math.round(debt.remaining_amount * 0.5) || debt.remaining_amount));
    }
  };

  const handleApplyPreset = (pct: number) => {
    const val = Math.round((debt.remaining_amount * pct) / 100);
    setAmountInput(String(val));
  };

  const paymentAmount = Number(amountInput);
  const remainingAfter = Math.max(0, debt.remaining_amount - paymentAmount);

  const handleSubmitInitial = (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (isNaN(paymentAmount) || paymentAmount <= 0) {
      setErrorMessage(t("invalidAmount", { remaining: formatMoney(debt.remaining_amount) }));
      return;
    }
    if (paymentAmount > debt.remaining_amount) {
      setErrorMessage(t("invalidAmount", { remaining: formatMoney(debt.remaining_amount) }));
      return;
    }
    if (!refCode.trim()) {
      setErrorMessage(t("missingRef"));
      return;
    }
    if (!proof) {
      setErrorMessage(t("missingProof"));
      return;
    }
    const paidAtMs = new Date(transferredAt).getTime();
    if (!transferredAt || Number.isNaN(paidAtMs) || paidAtMs > Date.now()) {
      setErrorMessage(t("invalidPaidAt"));
      return;
    }

    setIsConfirming(true);
  };

  const handleFinalConfirm = async () => {
    if (isSubmitting.current) return;
    isSubmitting.current = true;

    try {
      await recordMutation.mutateAsync({
        id: debt.id,
        payload: {
          amount: paymentAmount,
          reference_code: refCode.trim(),
          paid_at: new Date(transferredAt).toISOString(),
          note: note.trim() || undefined,
          ...(proof ? { proof } : {}),
        },
      });

      onSuccess();
    } catch (err: unknown) {
      setErrorMessage(describeError(err));
      setIsConfirming(false);
    } finally {
      isSubmitting.current = false;
    }
  };

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => !open && !recordMutation.isPending && onClose()}
      isDismissable={!recordMutation.isPending}
      className={cn(
        ADMIN_OVERLAY_ROOT_CLASS,
        "fixed inset-0 z-50 flex items-center justify-center bg-admin-ink/40 p-admin-md data-[entering]:animate-admin-fade-in",
      )}
    >
      <Modal className="max-h-[calc(100dvh-2rem)] w-full max-w-[560px] overflow-y-auto rounded-admin-md border border-admin-border-strong bg-admin-surface p-admin-xl shadow-admin-overlay text-admin-ink focus:outline-none animate-admin-fade-in">
        <Dialog role="alertdialog" aria-label={t("recordTitle")} className="focus:outline-none">
          <Heading slot="title" className="text-admin-title-sm font-semibold text-admin-ink">
            {t("recordTitle")}
          </Heading>
          <p className="mt-1 text-admin-body-sm text-admin-ink-muted">
            {t("recordSubtitle")}
          </p>

          {/* Mode Selector: Tất toán vs Trả theo đợt */}
          <div className="mt-admin-md flex flex-col gap-1.5">
            <span className="text-admin-label-sm font-semibold text-admin-ink">
              {t("modeLabel")}
            </span>
            <div className="grid grid-cols-2 gap-2 rounded-admin-sm bg-admin-surface-sunken p-1 border border-admin-border">
              <button
                type="button"
                onClick={() => handleSelectMode("FULL")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-admin-sm py-2 px-3 text-admin-label-md font-semibold transition-all",
                  mode === "FULL"
                    ? "bg-admin-surface text-admin-ink shadow-sm border border-admin-border-strong"
                    : "text-admin-ink-muted hover:text-admin-ink"
                )}
              >
                <CheckCircle2 size={16} className={mode === "FULL" ? "text-admin-success" : "text-admin-ink-subtle"} />
                <span>{t("modeFull")}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectMode("PARTIAL")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-admin-sm py-2 px-3 text-admin-label-md font-semibold transition-all",
                  mode === "PARTIAL"
                    ? "bg-admin-surface text-admin-ink shadow-sm border border-admin-border-strong"
                    : "text-admin-ink-muted hover:text-admin-ink"
                )}
              >
                <Coins size={16} className={mode === "PARTIAL" ? "text-admin-warning" : "text-admin-ink-subtle"} />
                <span>{t("modePartial")}</span>
              </button>
            </div>

            {mode === "FULL" ? (
              <div className="rounded-admin-sm bg-admin-success-surface p-admin-sm border border-admin-success/30 text-admin-body-sm text-admin-success flex items-start gap-2">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                <span>{t("modeFullNotice", { amount: formatMoney(debt.remaining_amount) })}</span>
              </div>
            ) : (
              <div className="rounded-admin-sm bg-admin-surface-sunken p-admin-sm border border-admin-border text-admin-body-sm text-admin-ink-muted flex items-start gap-2">
                <Coins size={16} className="shrink-0 mt-0.5 text-admin-warning" />
                <span>{t("modePartialNotice", { no: (debt.payments?.length ?? 0) + 1 })}</span>
              </div>
            )}
          </div>

          {/* Debt Summary Context */}
          <div className="mt-admin-md rounded-admin-sm bg-admin-surface-sunken p-admin-md border border-admin-border text-admin-body-sm flex flex-col gap-1">
            <div className="flex justify-between">
              <span className="text-admin-ink-subtle">Mã công nợ:</span>
              <span className="font-admin-mono font-medium text-admin-ink">{formatDisplayCode("debt", debt.id, debt.debt_code)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-admin-ink-subtle">Ban tổ chức:</span>
              <span className="font-medium text-admin-ink">{debt.organizer_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-admin-ink-subtle">Còn lại phải thu:</span>
              <span className="font-bold text-admin-danger font-admin-sans">
                {formatMoney(debt.remaining_amount)}
              </span>
            </div>
          </div>

          {errorMessage && (
            <div className="mt-admin-md">
              <AdminNotice tone="danger" message={errorMessage} />
            </div>
          )}

          {!isConfirming ? (
            <form onSubmit={handleSubmitInitial} className="mt-admin-lg flex flex-col gap-admin-md">
              {/* Quick Presets for Partial Mode */}
              {mode === "PARTIAL" && (
                <div className="flex flex-col gap-1">
                  <span className="text-admin-label-sm font-medium text-admin-ink-muted">
                    {t("quickPresetsLabel")}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[25, 50, 75, 100].map((pct) => {
                      const val = Math.round((debt.remaining_amount * pct) / 100);
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => handleApplyPreset(pct)}
                          className={cn(
                            "rounded-admin-sm border px-2.5 py-1 text-admin-label-sm font-medium transition-colors",
                            paymentAmount === val
                              ? "border-admin-primary bg-admin-primary text-admin-surface"
                              : "border-admin-border-strong bg-admin-surface text-admin-ink hover:bg-admin-surface-sunken"
                          )}
                        >
                          {pct === 100 ? "Toàn bộ" : `${pct}%`} ({formatMoney(val)})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Payment Amount */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="pay-detail-amount" className="text-admin-label-md text-admin-ink font-medium">
                    {t("amountLabel")} <span className="text-admin-danger">*</span>
                  </label>
                  {mode === "PARTIAL" && (
                    <span className="rounded bg-admin-warning/15 px-2 py-0.5 text-admin-label-sm font-semibold text-admin-warning">
                      Đợt #{(debt.payments?.length ?? 0) + 1}
                    </span>
                  )}
                </div>
                <input
                  id="pay-detail-amount"
                  name="amount"
                  type="number"
                  min={1}
                  max={debt.remaining_amount}
                  value={amountInput}
                  disabled={mode === "FULL"}
                  onChange={(e) => setAmountInput(e.target.value)}
                  required
                  className={cn(
                    "h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-sans text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary",
                    mode === "FULL" && "bg-admin-surface-sunken opacity-90 cursor-not-allowed"
                  )}
                />
                <span className="text-admin-body-sm text-admin-ink-subtle">
                  {t("amountHelper", { remaining: formatMoney(debt.remaining_amount) })}
                </span>
              </div>

              {/* Live Real-time Projection Box */}
              <div className="rounded-admin-sm border border-admin-border bg-admin-surface-sunken p-admin-md text-admin-body-sm flex flex-col gap-1.5">
                <span className="font-semibold text-admin-ink">
                  {t("projectionTitle")}
                </span>
                <div className="flex justify-between items-center text-admin-ink-muted">
                  <span>{t("projPaidThisTime")}</span>
                  <strong className="text-admin-ink font-admin-sans">
                    {formatMoney(paymentAmount > 0 ? paymentAmount : 0)}
                  </strong>
                </div>
                <div className="flex justify-between items-center text-admin-ink-muted">
                  <span>{t("projTotalPaidAfter")}</span>
                  <strong className="text-admin-success font-admin-sans">
                    {formatMoney(debt.paid_amount + (paymentAmount > 0 ? paymentAmount : 0))}
                  </strong>
                </div>
                <div className="flex justify-between items-center text-admin-ink-muted">
                  <span>{t("projRemainingAfter")}</span>
                  <strong className={cn("font-admin-sans", remainingAfter > 0 ? "text-admin-danger" : "text-admin-success")}>
                    {formatMoney(remainingAfter)}
                  </strong>
                </div>
                <div className="flex justify-between items-center text-admin-ink-muted">
                  <span>{t("projStatusAfter")}</span>
                  <span className={cn("font-semibold", remainingAfter === 0 ? "text-admin-success" : "text-admin-warning")}>
                    {remainingAfter === 0 ? "ĐÃ TRẢ (Tất toán hoàn toàn)" : "ĐÃ TRẢ MỘT PHẦN (Còn các đợt tiếp theo)"}
                  </span>
                </div>
              </div>

              {/* Reference Code */}
              <div className="flex flex-col gap-1">
                <label htmlFor="pay-detail-ref" className="text-admin-label-md text-admin-ink font-medium">
                  {t("refCodeLabel")} <span className="text-admin-danger">*</span>
                </label>
                <input
                  id="pay-detail-ref"
                  name="referenceCode"
                  type="text"
                  value={refCode}
                  onChange={(e) => setRefCode(e.target.value)}
                  placeholder={t("refCodePlaceholder")}
                  required
                  className="h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-mono text-admin-code-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
                />
              </div>

              {/* Transferred At */}
              <div className="flex flex-col gap-1">
                <label htmlFor="pay-detail-time" className="text-admin-label-md text-admin-ink font-medium">
                  {t("paidAtLabel")} <span className="text-admin-danger">*</span>
                </label>
                <input
                  id="pay-detail-time"
                  name="transferredAt"
                  type="datetime-local"
                  value={transferredAt}
                  onChange={(e) => setTransferredAt(e.target.value)}
                  required
                  className="h-admin-control rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md font-admin-sans text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
                />
              </div>

              {/* Note */}
              <div className="flex flex-col gap-1">
                <label htmlFor="pay-detail-note" className="text-admin-label-md text-admin-ink font-medium">
                  {t("noteLabel")}
                </label>
                <textarea
                  id="pay-detail-note"
                  name="note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t("notePlaceholder")}
                  className="rounded-admin-sm border border-admin-border-strong bg-admin-surface p-admin-md text-admin-body-md text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="pay-detail-proof" className="text-admin-label-md text-admin-ink font-medium">
                  {t("proofLabel")}{" "}
                  {<span className="text-admin-danger">*</span>}
                </label>
                <input
                  id="pay-detail-proof"
                  name="proof"
                  type="file"
                  accept="image/png,image/jpeg,application/pdf"
                  onChange={(e) => setProof(e.target.files?.[0] ?? null)}
                  className="rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md py-2 text-admin-body-md text-admin-ink file:mr-3 file:rounded-admin-sm file:border-0 file:bg-admin-surface-sunken file:px-3 file:py-1.5 file:text-admin-label-md file:text-admin-ink focus:border-admin-primary focus:outline-none focus:ring-1 focus:ring-admin-primary"
                />
                <span className="text-admin-body-sm text-admin-ink-subtle">{t("proofHelper")}</span>
              </div>

              <div className="mt-admin-md flex justify-end gap-admin-sm">
                <button
                  type="button"
                  onClick={onClose}
                  className={adminButtonVariants({ variant: "secondary" })}
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  className={adminButtonVariants({ variant: "primary" })}
                >
                  Tiếp tục xác nhận
                </button>
              </div>
            </form>
          ) : (
            /* Confirmation Step with Real Figures */
            <div className="mt-admin-lg flex flex-col gap-admin-md">
              <div className="rounded-admin-sm bg-admin-warning/10 border border-admin-warning/30 p-admin-md text-admin-body-sm text-admin-ink">
                <p className="font-semibold text-admin-warning mb-1">
                  Xác nhận hệ quả tài chính:
                </p>
                <ul className="list-disc list-inside space-y-1 text-admin-ink-muted">
                  <li>
                    Hình thức:{" "}
                    <strong className="text-admin-ink font-semibold">
                      {mode === "FULL" ? "TẤT TOÁN TOÀN BỘ" : `TRẢ THEO ĐỢT (Đợt #${(debt.payments?.length ?? 0) + 1})`}
                    </strong>
                  </li>
                  <li>
                    Ghi nhận thanh toán:{" "}
                    <strong className="text-admin-ink font-admin-sans">
                      {formatMoney(paymentAmount)}
                    </strong>
                  </li>
                  <li>
                    Số nợ còn lại sau thanh toán:{" "}
                    <strong className="text-admin-danger font-admin-sans">
                      {formatMoney(remainingAfter)}
                    </strong>
                  </li>
                  <li>
                    Trạng thái mới:{" "}
                    <strong className={remainingAfter === 0 ? "text-admin-success" : "text-admin-warning"}>
                      {remainingAfter === 0 ? "ĐÃ TRẢ (PAID)" : "ĐÃ TRẢ MỘT PHẦN (PARTIALLY_PAID)"}
                    </strong>
                  </li>
                </ul>
              </div>

              <div className="flex justify-end gap-admin-sm pt-admin-sm">
                <button
                  type="button"
                  onClick={() => setIsConfirming(false)}
                  disabled={recordMutation.isPending}
                  className={adminButtonVariants({ variant: "secondary" })}
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  onClick={handleFinalConfirm}
                  disabled={recordMutation.isPending}
                  className={cn(
                    adminButtonVariants({ variant: "primary" }),
                    recordMutation.isPending && "opacity-50 cursor-not-allowed"
                  )}
                >
                  {recordMutation.isPending ? t("recordProcessing") : t("recordConfirm")}
                </button>
              </div>
            </div>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
