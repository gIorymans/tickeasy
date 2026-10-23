"use client";

import { useTranslations } from "next-intl";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";

/** Own fee rate of an organization, or "Mức chung" when the platform rate applies. */
export function OrganizationFeeRate({ basisPoints }: { basisPoints: number | null }) {
  const t = useTranslations("AdminOrganizations");
  const { formatFeeRate } = useAdminFormatters();
  if (basisPoints === null) return <span className="text-admin-ink-muted">{t("defaultFeeRate")}</span>;
  return <span className="text-admin-number-md">{formatFeeRate(basisPoints)}</span>;
}
