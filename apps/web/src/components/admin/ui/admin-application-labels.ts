"use client";

import { useTranslations } from "next-intl";
import type {
  LegalChangeSupplementField,
  OrganizerApplicationRejectionReason,
  OrganizerApplicationSupplementField,
} from "@/types/admin";

/** A field a reviewer can ask to fix, on an organizer application or a legal change request. */
type SupplementField = OrganizerApplicationSupplementField | LegalChangeSupplementField;

/** Names a field that a reviewer can ask to fix. */
export function useSupplementFieldLabel(): (field: SupplementField) => string {
  const t = useTranslations("AdminApplicationLabels.supplementFields");
  return (field) => t(field);
}

/**
 * Names a list of supplement fields once each; `bankCode` and `bankName` are both "Ngân hàng" and
 * are always asked for together.
 */
export function useSupplementFieldList(): (fields: readonly SupplementField[]) => string {
  const label = useSupplementFieldLabel();
  return (fields) => [...new Set(fields.map(label))].join(", ");
}

/** Names a rejection reason from the Identity catalog. */
export function useRejectionReasonLabel(): (reason: OrganizerApplicationRejectionReason) => string {
  const t = useTranslations("AdminApplicationLabels.rejectionReasons");
  return (reason) => t(reason);
}
