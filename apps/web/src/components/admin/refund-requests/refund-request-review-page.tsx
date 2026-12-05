"use client";

import { ArrowLeft } from "lucide-react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime, AdminEmptyValue } from "@/components/admin/ui/admin-cells";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { DetailField, DetailFields, DetailSection, DetailTable, type DetailColumn } from "@/components/admin/ui/admin-detail-section";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES, adminRefundBatchPath } from "@/config/admin-routes";
import { useAdminRefundRequest, useDecideRefundRequest } from "@/hooks/use-admin-refund-requests";
import { useRefundBatchByRequest } from "@/hooks/use-admin-refund-batches";
import { Link } from "@/i18n/navigation";
import { isApiError } from "@/lib/api/api-error";
import type { RefundRequestDto } from "@/types/refund-requests";
import { REFUND_REQUEST_TONE, refundEventName } from "./refund-request-labels";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

type Session = RefundRequestDto["sessions"][number];

/** Screen Duyệt yêu cầu hoàn tiền: one organizer refund request and the admin decision. */
export function RefundRequestReviewPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("AdminRefundRequests");
  const query = useAdminRefundRequest(id);

  if (query.isPending) {
    return <AdminPage><p role="status" className="text-admin-body-md text-admin-ink-muted">{t("loading")}</p></AdminPage>;
  }
  if (query.isError) {
    const missing = isApiError(query.error) && query.error.status === 404;
    return (
      <AdminPage>
        <AdminNotice
          tone={missing ? "warning" : "danger"}
          message={missing ? t("notFound") : t("loadError")}
          action={missing
            ? <Link href={ADMIN_ROUTES.refundRequests} className={adminButtonVariants({ variant: "secondary" })}>{t("backToList")}</Link>
            : <button type="button" onClick={() => void query.refetch()} className={adminButtonVariants({ variant: "secondary" })}>{t("retry")}</button>}
        />
      </AdminPage>
    );
  }
  return <RefundRequestReview request={query.data} />;
}

function RefundRequestReview({ request }: { request: RefundRequestDto }) {
  const t = useTranslations("AdminRefundRequests");
  const tBatch = useTranslations("AdminRefundBatches");
  const locale = useLocale();
  const decide = useDecideRefundRequest(request.refundRequestId);
  const describeAdminError = useAdminErrorMessage();
  const batchQuery = useRefundBatchByRequest(request.refundRequestId);
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const eventName = refundEventName(request, locale) ?? t("unknownEvent");
  const pending = request.status === "PENDING_APPROVAL";
  const cancels = request.reasonType !== "ORGANIZER_COMPENSATION";

  const describeError = (error: unknown) => {
    if (!isApiError(error)) return describeAdminError(error);
    if (error.code === "CATALOG_REFUND_REQUEST_STATUS_INVALID") return t("errors.statusChanged");
    if (error.code === "CATALOG_REFUND_REQUEST_NOT_FOUND") return t("errors.notFound");
    if (error.code === "CATALOG_FINANCE_CONFIG_UNAVAILABLE") return t("errors.financeConfig");
    return describeAdminError(error);
  };

  const sessionColumns: DetailColumn<Session>[] = [
    { id: "sessionNo", header: t("sessionColumns.sessionNo"), cell: (session) => session.sessionNo ?? t("sessionDeleted") },
    { id: "startsAt", header: t("sessionColumns.startsAt"), cell: (session) => <AdminDateTime value={session.startsAt} /> },
    {
      id: "status",
      header: t("sessionColumns.status"),
      cell: (session) => (session.status ? t(`sessionStatus.${session.status}`) : <AdminEmptyValue />),
    },
    {
      id: "paused",
      header: t("sessionColumns.paused"),
      cell: (session) => (request.pausedSessionIds.includes(session.sessionId) ? t("paused") : t("notPaused")),
    },
  ];

  return (
    <AdminPage>
      <div>
        <Link href={ADMIN_ROUTES.refundRequests} className="inline-flex items-center gap-1.5 text-admin-body-sm text-admin-ink-muted transition-colors hover:text-admin-ink focus:outline-2 focus:outline-admin-info">
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
          <span>{t("backToList")}</span>
        </Link>
      </div>
      <header className="flex flex-wrap items-center gap-admin-sm">
        <h1 className="min-w-0 break-words text-admin-title-lg text-admin-ink">{eventName}</h1>
        <AdminStatusTag tone={REFUND_REQUEST_TONE[request.status]} label={t(`status.${request.status}`)} />
      </header>
      {done && <AdminNotice tone="success" message={done} />}

      <DetailSection title={t("sections.request")}>
        <DetailFields>
          <DetailField label={t("fields.organization")}>{request.organizationName ?? t("unknownOrganization")}</DetailField>
          <DetailField label={t("fields.reasonType")}>{t(`reasonType.${request.reasonType}`)}</DetailField>
          <DetailField label={t("fields.submittedAt")}><AdminDateTime value={request.submittedAt} /></DetailField>
          <DetailField label={t("fields.reason")}><span className="whitespace-pre-wrap">{request.reason}</span></DetailField>
          <DetailField label={t("fields.announcement")}><span className="whitespace-pre-wrap">{request.announcementText}</span></DetailField>
        </DetailFields>
      </DetailSection>

      <DetailSection title={t("sections.sessions")} meta={request.scope === "EVENT" ? t("scope.EVENT") : t("scope.SESSIONS", { count: request.sessions.length })} flush>
        <DetailTable caption={t("sections.sessions")} columns={sessionColumns} rows={request.sessions} getRowKey={(session) => session.sessionId} emptyMessage={t("noSessions")} />
      </DetailSection>

      <DetailSection title={t("sections.settlement")}>
        {request.settlement?.settlementExists ? (
          <DetailFields>
            <DetailField label={t("fields.settlementStatus")}>{request.settlement.settlementStatus ?? <AdminEmptyValue />}</DetailField>
            <DetailField label={t("fields.hold")}>{request.settlement.holdId ? t("holdActive") : <AdminEmptyValue />}</DetailField>
            {request.settlement.approvalRevoked && <DetailField label={t("fields.note")}>{t("approvalRevoked")}</DetailField>}
          </DetailFields>
        ) : (
          <p className="text-admin-body-md text-admin-ink-muted">{t("noSettlement")}</p>
        )}
      </DetailSection>

      {batchQuery.data && (
        <DetailSection title={t("refundBatch.title")}>
          <div className="flex flex-wrap items-center justify-between gap-admin-md">
            <p className="text-admin-body-md text-admin-ink">
              {t("refundBatch.progress", {
                succeeded: batchQuery.data.succeededItems,
                total: batchQuery.data.totalItems,
              })}
              <span className="mt-1 block text-admin-body-sm text-admin-ink-muted">
                {t("refundBatch.status", { status: tBatch(`status.${batchQuery.data.status}`) })}
              </span>
            </p>
            <Link
              href={adminRefundBatchPath(batchQuery.data.refundBatchId)}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("refundBatch.view")}
            </Link>
          </div>
        </DetailSection>
      )}

      <DetailSection title={t("sections.decision")}>
        {pending ? (
          <div className="flex flex-col gap-admin-md">
            <p className="text-admin-body-md text-admin-ink">{t("pendingHint")}</p>
            <div className="flex flex-wrap gap-admin-sm">
              <button type="button" onClick={() => { setDone(null); setDialog("approve"); }} className={adminButtonVariants({ variant: "primary" })}>{t("approve")}</button>
              <button type="button" onClick={() => { setDone(null); setDialog("reject"); }} className={adminButtonVariants({ variant: "danger-outline" })}>{t("reject")}</button>
            </div>
          </div>
        ) : (
          <DetailFields>
            <DetailField label={t("fields.status")}>{t(`status.${request.status}`)}</DetailField>
            <DetailField label={t("fields.reviewedAt")}><AdminDateTime value={request.review?.reviewedAt ?? null} /></DetailField>
            <DetailField label={t("fields.note")}>{request.review?.note ? <span className="whitespace-pre-wrap">{request.review.note}</span> : <AdminEmptyValue />}</DetailField>
            {request.feeConfigVersion && <DetailField label={t("fields.feeConfigVersion")}>{request.feeConfigVersion}</DetailField>}
          </DetailFields>
        )}
      </DetailSection>

      <AdminConfirmDialog
        isOpen={dialog === "approve"}
        onClose={() => setDialog(null)}
        title={t("approveTitle", { event: eventName })}
        consequences={[
          t("approveConsequences.refund", { count: request.sessions.length }),
          cancels ? t("approveConsequences.cancel") : t("approveConsequences.keep"),
          t("approveConsequences.notify"),
        ]}
        note={{ label: t("approveNote"), required: false }}
        confirmLabel={t("approve")}
        pendingLabel={t("approving")}
        tone="primary"
        describeError={describeError}
        onConfirm={async ({ note }) => {
          await decide.mutateAsync({ kind: "approve", note });
          setDialog(null);
          setDone(t("approved"));
        }}
      />
      <AdminConfirmDialog
        isOpen={dialog === "reject"}
        onClose={() => setDialog(null)}
        title={t("rejectTitle", { event: eventName })}
        consequences={[t("rejectConsequences.release"), t("rejectConsequences.paused"), t("rejectConsequences.visible")]}
        note={{ label: t("rejectNote"), required: true }}
        confirmLabel={t("reject")}
        pendingLabel={t("rejecting")}
        tone="danger"
        describeError={describeError}
        onConfirm={async ({ note }) => {
          await decide.mutateAsync({ kind: "reject", reason: note });
          setDialog(null);
          setDone(t("rejected"));
        }}
      />
    </AdminPage>
  );
}
