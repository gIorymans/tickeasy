"use client";

import { ArrowLeft } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminAuditLog } from "@/components/admin/ui/admin-audit-log";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime, AdminMoney } from "@/components/admin/ui/admin-cells";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { DetailField, DetailFields, DetailSection, DetailTable } from "@/components/admin/ui/admin-detail-section";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { ADMIN_ROUTES, adminPromotionEditPath } from "@/config/admin-routes";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { usePromotion, useSetPromotionPaused, useUpdatePromotion } from "@/hooks/use-admin-promotions";
import { Link } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import type { PromotionDetailDto, PromotionUsageDto } from "@/types/admin";
import { PromotionStatusTag, usePromotionText } from "./promotion-cells";
import { PROMOTION_SAVED_PARAM } from "./promotion-editor-page";

type Action = "pause" | "resume" | "publish";
const SAVED_OUTCOMES = ["created", "saved", "publish"] as const;

/** Screen Chi tiết mã giảm giá (TASK 17.3). */
export function PromotionDetailPage({ id }: { id: string }) {
  const t = useTranslations("AdminPromotionDetail");
  const query = usePromotion(id);
  const savedParam = useSearchParams().get(PROMOTION_SAVED_PARAM);

  const back = (
    <Link
      href={ADMIN_ROUTES.promotions}
      className="inline-flex w-fit items-center gap-admin-xs text-admin-body-sm text-admin-ink-muted hover:text-admin-ink"
    >
      <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
      {t("backToList")}
    </Link>
  );

  if (query.isPending) {
    return (
      <AdminPage>
        {back}
        <div role="status" className="flex flex-col gap-admin-md">
          <span className="sr-only">{t("loading")}</span>
          <span aria-hidden className="block h-admin-xl w-64 rounded-admin-sm bg-admin-table-header" />
          <span aria-hidden className="block h-64 rounded-admin-md bg-admin-table-header" />
        </div>
      </AdminPage>
    );
  }
  if (query.isError || !query.data) {
    return (
      <AdminPage>
        {back}
        <AdminNotice
          tone="danger"
          message={query.isError ? t("error") : t("notFound")}
          action={
            query.isError ? (
              <button type="button" onClick={() => void query.refetch()} className={adminButtonVariants({ variant: "secondary" })}>
                {t("retry")}
              </button>
            ) : undefined
          }
        />
      </AdminPage>
    );
  }
  return (
    <AdminPage>
      {back}
      {/* Next keeps a visited page mounted; a new "saved" flag must start a fresh notice. */}
      <PromotionDetail key={`${query.data.id}-${savedParam ?? ""}`} promotion={query.data} savedParam={savedParam} />
    </AdminPage>
  );
}

function PromotionDetail({ promotion, savedParam }: { promotion: PromotionDetailDto; savedParam: string | null }) {
  const t = useTranslations("AdminPromotionDetail");
  const tList = useTranslations("AdminPromotions");
  const locale = useLocale();
  const { formatMoney, formatDateTime, formatCount } = useAdminFormatters();
  const text = usePromotionText();
  const setPaused = useSetPromotionPaused();
  const update = useUpdatePromotion();
  const [action, setAction] = useState<Action | null>(null);
  const saved = SAVED_OUTCOMES.find((item) => item === savedParam);
  const [doneMessage, setDoneMessage] = useState<string | null>(() =>
    saved ? (saved === "publish" ? t("done.publish") : t(`done.${saved}`, { code: promotion.code })) : null,
  );

  const remaining = Math.max(0, promotion.max_usage - promotion.used_count);
  const average = promotion.used_count > 0 ? Math.round(promotion.budget_spent / promotion.used_count) : 0;
  const until = formatDateTime(promotion.valid_until);
  const canEdit = promotion.status !== "EXPIRED" && promotion.status !== "EXHAUSTED";

  const run = async (next: Action) => {
    if (next === "publish") {
      await update.mutateAsync({
        id: promotion.id,
        publish: true,
        input: {
          code: promotion.code,
          discount_type: promotion.discount_type,
          discount_value: promotion.discount_value,
          max_discount: promotion.max_discount,
          scope_type: promotion.scope_type,
          scope_target_ids: promotion.scope_targets.map((target) => target.id),
          valid_from: promotion.valid_from,
          valid_until: promotion.valid_until,
          max_usage: promotion.max_usage,
          per_account_limit: promotion.per_account_limit,
          min_order_value: promotion.min_order_value,
        },
      });
    } else {
      await setPaused.mutateAsync({ id: promotion.id, paused: next === "pause" });
    }
    setDoneMessage(t(`done.${next}`));
  };

  return (
    <>
      <header className="flex flex-col gap-admin-md border-b border-admin-border pb-admin-lg lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-admin-xs">
          <h1 className="font-admin-mono text-admin-title-lg break-all text-admin-ink">{promotion.code}</h1>
          <p className="text-admin-body-md text-admin-ink-muted">{text.discount(promotion)} · {text.scope(promotion)}</p>
          <div>
            <PromotionStatusTag status={promotion.status} />
          </div>
        </div>
        <div className="flex flex-wrap gap-admin-sm">
          {canEdit && (
            <Link href={adminPromotionEditPath(promotion.id)} className={adminButtonVariants({ variant: "secondary" })}>
              {t("edit")}
            </Link>
          )}
          {promotion.status === "ACTIVE" && (
            <button type="button" onClick={() => setAction("pause")} className={adminButtonVariants({ variant: "secondary" })}>
              {t("pause")}
            </button>
          )}
          {promotion.status === "PAUSED" && (
            <button type="button" onClick={() => setAction("resume")} className={adminButtonVariants({ variant: "primary" })}>
              {t("resume")}
            </button>
          )}
          {promotion.status === "DRAFT" && (
            <button type="button" onClick={() => setAction("publish")} className={adminButtonVariants({ variant: "primary" })}>
              {t("publish")}
            </button>
          )}
        </div>
      </header>

      {doneMessage && (
        <AdminNotice
          tone="success"
          message={doneMessage}
          action={
            <button type="button" onClick={() => setDoneMessage(null)} className={adminButtonVariants({ variant: "ghost" })}>
              {t("done.dismiss")}
            </button>
          }
        />
      )}

      <div className="grid gap-admin-xl xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <div className="flex min-w-0 flex-col gap-admin-xl">
          <DetailSection title={t("configTitle")}>
            <DetailFields>
              <DetailField label={t("type")}>{text.type(promotion)}</DetailField>
              <DetailField label={t("value")}>
                {promotion.discount_type === "PERCENTAGE" ? `${promotion.discount_value}%` : formatMoney(promotion.discount_value)}
              </DetailField>
              {promotion.max_discount !== null && (
                <DetailField label={t("cap")}>
                  <AdminMoney amount={promotion.max_discount} />
                </DetailField>
              )}
              <DetailField label={t("scope")}>{text.scope(promotion)}</DetailField>
              <DetailField label={t("validity")}>{text.validity(promotion)}</DetailField>
              <DetailField label={t("perAccount")}>{t("perAccountValue", { count: promotion.per_account_limit })}</DetailField>
              <DetailField label={t("minOrder")}>
                {promotion.min_order_value > 0 ? <AdminMoney amount={promotion.min_order_value} /> : t("noMinOrder")}
              </DetailField>
            </DetailFields>
          </DetailSection>

          <DetailSection
            title={t("historyTitle")}
            meta={
              promotion.used_count > promotion.usages.length
                ? t("historyLatest", { shown: promotion.usages.length, total: promotion.used_count })
                : undefined
            }
            flush
          >
            <DetailTable<PromotionUsageDto>
              caption={t("historyCaption")}
              rows={promotion.usages}
              getRowKey={(row) => row.id}
              emptyMessage={t("historyEmpty")}
              columns={[
                { id: "order", header: t("order"), cell: (row) => <span className="font-admin-mono">{row.order_code}</span> },
                {
                  id: "event",
                  header: t("event"),
                  cell: (row) => <span className="break-words">{locale === "en" ? row.event_name.en : row.event_name.vi}</span>,
                },
                { id: "discount", header: t("discount"), align: "end", cell: (row) => <AdminMoney amount={row.discount_amount} /> },
                { id: "usedAt", header: t("usedAt"), align: "end", cell: (row) => <AdminDateTime value={row.used_at} /> },
              ]}
            />
          </DetailSection>
        </div>

        <DetailSection title={t("usageTitle")}>
          <DetailFields>
            <DetailField label={t("used")}>
              <span className="text-admin-number-md">{tList("usage", { used: promotion.used_count, max: promotion.max_usage })}</span>
            </DetailField>
            <DetailField label={t("remaining")}>
              <span className="text-admin-number-md">{formatCount(remaining)}</span>
            </DetailField>
            <DetailField label={t("budget")}>
              <span className="flex flex-col gap-admin-xs">
                <AdminMoney amount={promotion.budget_spent} emphasis />
                <span className="text-admin-body-sm text-admin-ink-muted">{t("budgetHelp")}</span>
              </span>
            </DetailField>
            <DetailField label={t("averageDiscount")}>
              <AdminMoney amount={average} />
            </DetailField>
          </DetailFields>
        </DetailSection>
      </div>

      <AdminAuditLog recordId={promotion.id} />

      <AdminConfirmDialog
        isOpen={action === "pause"}
        onClose={() => setAction(null)}
        title={t("pauseDialog.title", { code: promotion.code })}
        consequences={[
          t("pauseDialog.used", { used: promotion.used_count, max: promotion.max_usage }),
          t("pauseDialog.effect"),
          t("pauseDialog.resumeLater", { until }),
        ]}
        confirmLabel={t("pauseDialog.confirm")}
        pendingLabel={t("pauseDialog.pending")}
        tone="danger"
        onConfirm={() => run("pause")}
      />
      <AdminConfirmDialog
        isOpen={action === "resume"}
        onClose={() => setAction(null)}
        title={t("resumeDialog.title", { code: promotion.code })}
        consequences={[
          t("resumeDialog.used", { used: promotion.used_count, max: promotion.max_usage, remaining }),
          t("resumeDialog.effect", { until }),
        ]}
        confirmLabel={t("resumeDialog.confirm")}
        pendingLabel={t("resumeDialog.pending")}
        tone="primary"
        onConfirm={() => run("resume")}
      />
      <AdminConfirmDialog
        isOpen={action === "publish"}
        onClose={() => setAction(null)}
        title={t("publishDialog.title", { code: promotion.code })}
        consequences={[
          t("publishDialog.effect", { from: formatDateTime(promotion.valid_from), until }),
          t("publishDialog.budget", { budget: formatMoney(text.maxBudget(promotion)) }),
        ]}
        confirmLabel={t("publishDialog.confirm")}
        pendingLabel={t("publishDialog.pending")}
        tone="primary"
        onConfirm={() => run("publish")}
      />
    </>
  );
}
