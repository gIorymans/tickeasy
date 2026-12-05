"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextField } from "@/components/ui/form-field";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useOrgDebtPayments, useSubmitDebtPayment } from "@/hooks/use-org-settlements";
import { fromVenueDateTimeInput } from "@/lib/admin/venue-datetime";
import {
  canReportDebtPayment, DEBT_PAYMENT_STATUS, DEBT_PROOF_MAX_BYTES, DEBT_PROOF_TYPES, debtPaymentErrorMessage,
  debtPaymentSchema, type DebtPaymentFormValues,
} from "@/lib/organization/debt-payment";
import type { OrgDebtPaymentDto, OrgSettlementDebtDto } from "@/types/org-settlements";
import { DataTable } from "../ui/data-table";
import { FileDropZone } from "../ui/file-drop-zone";
import { SkeletonBlock } from "../ui/skeleton-block";
import { StatusTag } from "../ui/status-tag";

/** Transfers reported for the debt and, while it is unpaid, the form to report a new one. */
export function DebtPayments({ debt }: { debt: OrgSettlementDebtDto }) {
  const query = useOrgDebtPayments(debt.id);
  if (query.isPending) return <div role="status" className="flex flex-col gap-sm"><span className="sr-only">Đang tải các lần báo chuyển khoản...</span><SkeletonBlock className="h-table-row w-full" /><SkeletonBlock className="h-table-row w-full" /></div>;
  if (query.isError) return <InlineError message="Không tải được các lần báo chuyển khoản." action={<Button variant="secondary" size="compact" onClick={() => void query.refetch()}>Thử lại</Button>} />;
  const payments = query.data;
  const pending = payments.find((payment) => payment.status === "PENDING_VERIFICATION");
  return <div className="flex flex-col gap-lg border-t border-border pt-lg">
    <DebtPaymentHistory payments={payments} />
    {pending && <p className="bg-info-surface p-md text-body-sm">Đã gửi xác nhận chuyển khoản mã <span className="text-code-md">{pending.bank_trans_ref}</span>. Tickeasy đang đối chiếu sao kê; công nợ chỉ giảm sau khi được xác minh.</p>}
    {canReportDebtPayment(debt.remaining_amount, debt.status, payments) && <DebtPaymentForm debtId={debt.id} amount={debt.remaining_amount} />}
  </div>;
}

function DebtPaymentHistory({ payments }: { payments: OrgDebtPaymentDto[] }) {
  const f = useOrgFormatters();
  return <section aria-labelledby="debt-payments-title" className="flex min-w-0 flex-col gap-md">
    <h3 id="debt-payments-title" className="text-headline-sm">Các lần báo chuyển khoản</h3>
    {payments.length ? <DataTable caption="Các lần báo chuyển khoản cho công nợ" rows={payments} getRowKey={(row) => row.id}
      columns={[
        { id: "paidAt", header: "Thời điểm chuyển", cell: (row) => <time dateTime={row.paid_at}>{f.formatTableDateTime(row.paid_at)}</time> },
        { id: "amount", header: "Số tiền", align: "end", cell: (row) => f.formatMoney(row.amount) },
        { id: "reference", header: "Mã giao dịch", cell: (row) => <span className="text-code-md break-all">{row.bank_trans_ref}</span> },
        { id: "status", header: "Trạng thái", cell: (row) => <div className="flex flex-col gap-xs">
          <StatusTag tone={DEBT_PAYMENT_STATUS[row.status].tone}>{DEBT_PAYMENT_STATUS[row.status].label}</StatusTag>
          {row.rejected_reason && <span className="text-body-sm text-ink-muted">Lý do: {row.rejected_reason}</span>}
        </div> },
      ]} phoneLayout={{ type: "scroll" }} stickyTopClassName="top-0" />
      : <p className="text-body-sm text-ink-muted">Chưa có lần báo chuyển khoản nào.</p>}
  </section>;
}

function DebtPaymentForm({ debtId, amount }: { debtId: string; amount: number }) {
  const f = useOrgFormatters();
  const submit = useSubmitDebtPayment(debtId);
  const apiMessage = useApiErrorMessage();
  const [proof, setProof] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const form = useForm<DebtPaymentFormValues>({
    defaultValues: { bankTransRef: "", paidAt: "", note: "" },
    resolver: zodResolver(debtPaymentSchema),
    mode: "onBlur",
  });
  const pending = submit.isPending;
  const requireProof = () => { if (!proof) setProofError("Đính kèm ảnh chụp hoặc tệp PDF chứng từ chuyển khoản."); };
  const onSubmit = form.handleSubmit((values) => {
    if (!proof) { requireProof(); return; }
    submit.mutate(
      { amount, bankTransRef: values.bankTransRef, paidAt: fromVenueDateTimeInput(values.paidAt), note: values.note, proof },
      { onSuccess: () => { form.reset(); setProof(null); } },
    );
  }, requireProof);
  const errors = form.formState.errors;
  return <form noValidate onSubmit={onSubmit} aria-busy={pending} aria-labelledby="debt-payment-form-title" className="flex flex-col gap-lg">
    <div>
      <h3 id="debt-payment-form-title" className="text-headline-sm">Báo đã chuyển khoản</h3>
      <p className="mt-xs text-body-sm text-ink-muted">Chuyển đúng {f.formatMoney(amount)} vào tài khoản Tickeasy ghi trong hợp đồng, rồi gửi chứng từ để đối chiếu. Mỗi lần báo phải trả đủ số còn lại.</p>
    </div>
    <dl className="text-body-sm"><dt className="text-ink-muted">Số tiền chuyển</dt><dd className="mt-xs text-price-md tabular-nums">{f.formatMoney(amount)}</dd></dl>
    <div className="grid gap-lg md:grid-cols-2">
      <TextField label="Mã giao dịch ngân hàng" size="compact" maxLength={100} autoComplete="off" inputClassName="font-mono"
        helper="Mã in trên chứng từ hoặc sao kê." disabled={pending} error={errors.bankTransRef?.message} {...form.register("bankTransRef")} />
      <TextField label="Thời điểm chuyển khoản" type="datetime-local" size="compact" helper="Giờ Việt Nam, GMT+7."
        disabled={pending} error={errors.paidAt?.message} {...form.register("paidAt")} />
    </div>
    <FileDropZone label="Chứng từ chuyển khoản" acceptedTypes={DEBT_PROOF_TYPES} formatsLabel="PNG, JPG, PDF"
      maxBytes={DEBT_PROOF_MAX_BYTES} file={proof} onFileChange={(file) => { setProof(file); setProofError(null); }}
      errorMessage={proofError} isDisabled={pending} />
    <TextAreaField label="Ghi chú" optionalText="(không bắt buộc)" rows={3} maxLength={2000} disabled={pending}
      error={errors.note?.message} {...form.register("note")} />
    {submit.isError && <p role="alert" className="text-body-sm text-danger">{debtPaymentErrorMessage(submit.error, apiMessage(submit.error))}</p>}
    <Button type="submit" size="compact" disabled={pending} className="self-start">{pending ? "Đang gửi..." : "Gửi xác nhận chuyển khoản"}</Button>
  </form>;
}
