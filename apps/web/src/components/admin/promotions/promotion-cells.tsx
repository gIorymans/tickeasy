"use client";

import { localized } from "@/lib/i18n/localized-text";
import { useLocale, useTranslations } from "next-intl";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { PROMOTION_TONE } from "@/lib/admin/status";
import type { PromotionDto, PromotionStatus } from "@/types/admin";

/** Display texts of a voucher shared by the list and the detail page. */
export function usePromotionText() {
  const t = useTranslations("AdminPromotions");
  const locale = useLocale();
  const { formatMoney, formatDateTime } = useAdminFormatters();

  const discount = (promotion: PromotionDto) =>
    promotion.discount_type === "PERCENTAGE"
      ? t("percentValue", { percent: promotion.discount_value, cap: formatMoney(promotion.max_discount ?? 0) })
      : formatMoney(promotion.discount_value);

  const scope = (promotion: PromotionDto) => {
    if (promotion.scope_type === "ALL") return t("scopeAll");
    const names = promotion.scope_targets.map((target) => (localized(target.name, locale))).join(", ");
    const values = { count: promotion.scope_targets.length, names };
    return promotion.scope_type === "CATEGORY" ? t("scopeCategory", values) : t("scopeEvent", values);
  };

  const validity = (promotion: PromotionDto) =>
    t("validity", { from: formatDateTime(promotion.valid_from), until: formatDateTime(promotion.valid_until) });

  /** Maximum the code can cost: every use at the cap or at the fixed amount. */
  const maxBudget = (promotion: Pick<PromotionDto, "discount_type" | "discount_value" | "max_discount" | "max_usage">) =>
    promotion.max_usage * (promotion.discount_type === "PERCENTAGE" ? (promotion.max_discount ?? 0) : promotion.discount_value);

  return { discount, scope, validity, maxBudget, type: (promotion: PromotionDto) => t(`types.${promotion.discount_type}`) };
}

export function PromotionStatusTag({ status }: { status: PromotionStatus }) {
  const t = useTranslations("AdminStatus.promotion");
  return <AdminStatusTag tone={PROMOTION_TONE[status]} label={t(status)} />;
}
