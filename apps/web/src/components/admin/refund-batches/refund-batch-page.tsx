"use client";

import { ArrowLeft } from "lucide-react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime, AdminMoney } from "@/components/admin/ui/admin-cells";
import {
  DetailField,
  DetailFields,
  DetailSection,
  DetailTable,
  type DetailColumn,
} from "@/components/admin/ui/admin-detail-section";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useRefundBatch, useRetryRefundBatchItem } from "@/hooks/use-admin-refund-batches";
import { Link } from "@/i18n/navigation";
import { formatDisplayCode } from "@/lib/format/display-code";
import type { AdminStatusTone } from "@/lib/admin/status";
import type { RefundBatchItemView, RefundBatchView } from "@/types/admin-refund-batches";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

const BATCH_TONE: Record<RefundBatchView["status"], AdminStatusTone> = {
  PREPARING: "neutral",
  AWAITING_FUNDING: "warning",
  PROCESSING: "info",
  ACTION_REQUIRED: "danger",
  COMPLETED: "success",
};

const ITEM_TONE: Record<RefundBatchItemView["status"], AdminStatusTone> = {
  PENDING: "neutral",
  WAITING_EXISTING_REFUND: "warning",
  PROCESSING: "info",
  WAITING_PROVIDER_CONFIRMATION: "info",
  RETRY_SCHEDULED: "warning",
  ACTION_REQUIRED: "danger",
  SUCCEEDED: "success",
};

export function RefundBatchPage() {
  const { batchId } = useParams<{ batchId: string }>();
  const t = useTranslations("AdminRefundBatches");
  const query = useRefundBatch(batchId);

  if (query.isPending) {
    return (
      <AdminPage>
        <p role="status" className="text-admin-body-md text-admin-ink-muted">
          {t("loading")}
        </p>
      </AdminPage>
    );
  }

  if (query.isError) {
    return (
      <AdminPage>
        <AdminNotice
          tone="danger"
          message={t("loadError")}
          action={
            <button
              type="button"
              onClick={() => void query.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("retry")}
            </button>
          }
        />
      </AdminPage>
    );
  }

  if (!query.data) {
    return (
      <AdminPage>
        <AdminNotice tone="warning" message={t("notFound")} />
      </AdminPage>
    );
  }

  return <RefundBatchDetail batch={query.data} />;
}

function RefundBatchDetail({ batch }: { batch: RefundBatchView }) {
  const describeError = useAdminErrorMessage();
  const t = useTranslations("AdminRefundBatches");
  const { formatMoney } = useAdminFormatters();
  const retry = useRetryRefundBatchItem(batch.refundBatchId);

  const columns: DetailColumn<RefundBatchItemView>[] = [
    {
      id: "order",
      header: t("columns.order"),
      cell: (item) => (
        <span className="font-admin-mono text-admin-code-md">
          {formatDisplayCode("order", item.orderId)}
        </span>
      ),
    },
    {
      id: "session",
      header: t("columns.session"),
      cell: (item) => formatDisplayCode("session", item.sessionId),
    },
    {
      id: "status",
      header: t("columns.status"),
      cell: (item) => (
        <AdminStatusTag tone={ITEM_TONE[item.status]} label={t(`itemStatus.${item.status}`)} />
      ),
    },
    {
      id: "target",
      header: t("columns.target"),
      align: "end",
      cell: (item) => <AdminMoney amount={item.targetRefundAmount} />,
    },
    {
      id: "refund",
      header: t("columns.refund"),
      align: "end",
      cell: (item) => <AdminMoney amount={item.refundAmount} />,
    },
    {
      id: "attempts",
      header: t("columns.attempts"),
      align: "end",
      cell: (item) => `${item.paymentAttemptCount} / ${item.manualRetryCount}`,
    },
    {
      id: "reason",
      header: t("columns.reason"),
      cell: (item) => item.actionRequiredReason ?? item.lastErrorMessage ?? item.lastErrorCode ?? "-",
    },
    {
      id: "action",
      header: t("columns.action"),
      cell: (item) =>
        item.retryable ? (
          <button
            type="button"
            disabled={retry.isPending}
            onClick={() => retry.mutate(item.itemId)}
            className={adminButtonVariants({ variant: "secondary" })}
          >
            {retry.isPending ? t("retrying") : t("retryItem")}
          </button>
        ) : (
          "-"
        ),
    },
  ];

  return (
    <AdminPage>
      <div>
        <Link
          href={ADMIN_ROUTES.settlements}
          className="inline-flex items-center gap-1.5 text-admin-body-sm text-admin-ink-muted transition-colors hover:text-admin-ink"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
          <span>{t("backToSettlements")}</span>
        </Link>
      </div>

      <AdminPageHeader
        title={t("title")}
        description={formatDisplayCode("refundBatch", batch.refundBatchId)}
      />
      <div className="flex flex-wrap items-center gap-admin-sm">
        <AdminStatusTag tone={BATCH_TONE[batch.status]} label={t(`status.${batch.status}`)} />
        <span className="text-admin-body-sm text-admin-ink-muted">
          {t("reasonType")}: {batch.reasonType}
        </span>
      </div>

      {retry.isError && <AdminNotice tone="danger" message={describeError(retry.error, t("retryError"))} />}

      <DetailSection title={t("sections.progress")}>
        <DetailFields>
          <DetailField label={t("fields.total")}>{batch.totalItems}</DetailField>
          <DetailField label={t("fields.succeeded")}>{batch.succeededItems}</DetailField>
          <DetailField label={t("fields.actionRequired")}>{batch.actionRequiredItems}</DetailField>
          <DetailField label={t("fields.processing")}>
            {batch.processingItems + batch.waitingProviderConfirmationItems}
          </DetailField>
          <DetailField label={t("fields.pending")}>
            {batch.pendingItems + batch.waitingExistingRefundItems + batch.retryScheduledItems}
          </DetailField>
          <DetailField label={t("fields.targetAmount")}>
            {formatMoney(batch.totalTargetRefundAmount)}
          </DetailField>
          <DetailField label={t("fields.succeededAmount")}>
            {formatMoney(batch.succeededTargetRefundAmount)}
          </DetailField>
          <DetailField label={t("fields.startedAt")}>
            <AdminDateTime value={batch.startedAt} />
          </DetailField>
          <DetailField label={t("fields.completedAt")}>
            <AdminDateTime value={batch.completedAt} />
          </DetailField>
        </DetailFields>
      </DetailSection>

      <DetailSection
        title={t("sections.items")}
        meta={t("itemsCount", { count: batch.items.length })}
        flush
      >
        <DetailTable
          caption={t("sections.items")}
          columns={columns}
          rows={batch.items}
          getRowKey={(item) => item.itemId}
          emptyMessage={t("emptyItems")}
        />
      </DetailSection>
    </AdminPage>
  );
}
