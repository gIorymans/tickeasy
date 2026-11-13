"use client";

import { useTranslations } from "next-intl";
import type { OrganizerApplicationRejectionReason, OrganizerApplicationSupplementField } from "@/types/admin";

/** Names an organizer application field that a reviewer can ask to fix. */
export function useSupplementFieldLabel(): (field: OrganizerApplicationSupplementField) => string {
  const t = useTranslations("AdminApplicationLabels.supplementFields");
  return (field) => t(field);
}

/**
 * Names a list of supplement fields once each; `bankCode` and `bankName` are both "Ngân hàng" and
 * are always asked for together.
 */
export function useSupplementFieldList(): (fields: readonly OrganizerApplicationSupplementField[]) => string {
  const label = useSupplementFieldLabel();
  return (fields) => [...new Set(fields.map(label))].join(", ");
}

/** Names a rejection reason from the Identity catalog. */
export function useRejectionReasonLabel(): (reason: OrganizerApplicationRejectionReason) => string {
  const t = useTranslations("AdminApplicationLabels.rejectionReasons");
  return (reason) => t(reason);
}
