"use client";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { ADMIN_ROUTES, adminPromotionPath } from "@/config/admin-routes";
import { useCreatePromotion, usePromotion, useUpdatePromotion } from "@/hooks/use-admin-promotions";
import { Link, useRouter } from "@/i18n/navigation";
import { PromotionForm } from "./promotion-form";

/** Query flag the detail page reads to say what was just saved. */
export const PROMOTION_SAVED_PARAM = "saved";

/** Screens Tạo mã and Sửa mã (TASK 17.2); `id` null creates a new code. */
export function PromotionEditorPage({ id }: { id: string | null }) {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminPromotionForm");
  const router = useRouter();
  const query = usePromotion(id);
  const create = useCreatePromotion();
  const update = useUpdatePromotion();
  const backHref = id ? adminPromotionPath(id) : ADMIN_ROUTES.promotions;

  const back = (
    <Link
      href={backHref}
      className="inline-flex w-fit items-center gap-admin-xs text-admin-body-sm text-admin-ink-muted hover:text-admin-ink"
    >
      <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
      {id ? query.data?.code ?? tPages("promotionDetail") : tPages("promotions")}
    </Link>
  );

  if (id && (query.isPending || query.isError || !query.data)) {
    return (
      <AdminPage>
        {back}
        <AdminPageHeader title={tPages("promotionEdit")} />
        {query.isPending ? (
          <p role="status" className="text-admin-body-md text-admin-ink-muted">
            {t("loading")}
          </p>
        ) : (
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
        )}
      </AdminPage>
    );
  }

  const promotion = id ? (query.data ?? null) : null;

  return (
    <AdminPage>
      {back}
      <AdminPageHeader title={promotion ? `${tPages("promotionEdit")} ${promotion.code}` : tPages("promotionNew")} />
      <PromotionForm
        // Remount on a different record so the form starts from its values.
        key={promotion?.id ?? "new"}
        promotion={promotion}
        cancelHref={backHref}
        onSubmit={async (input, publish) => {
          const saved = promotion
            ? await update.mutateAsync({ id: promotion.id, input, publish })
            : await create.mutateAsync({ input, publish });
          const outcome = saved.publishFailed
            ? "publishFailed"
            : promotion
              ? publish && promotion.status === "DRAFT"
                ? "publish"
                : "saved"
              : "created";
          router.push(`${adminPromotionPath(saved.promotion.id)}?${PROMOTION_SAVED_PARAM}=${outcome}`);
        }}
      />
    </AdminPage>
  );
}
