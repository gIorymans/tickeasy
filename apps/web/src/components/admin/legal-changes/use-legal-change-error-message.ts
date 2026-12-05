"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/lib/api/api-error";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

const KNOWN_CODES = [
  "ADMIN_ORG_CHANGE_ALREADY_CLAIMED",
  "ADMIN_ORG_CHANGE_CLAIM_REQUIRED",
  "ADMIN_ORG_CHANGE_INVALID_STATE",
  "ADMIN_ORG_CHANGE_CONCURRENT_UPDATE",
  "ADMIN_ORG_CHANGE_ORGANIZATION_UNAVAILABLE",
  "ADMIN_ORG_CHANGE_REQUESTER_NOT_REPRESENTATIVE",
  "ADMIN_ORG_CHANGE_NOT_FOUND",
  "ADMIN_ORG_CHANGE_SUPPLEMENT_FIELDS_INVALID",
  "ADMIN_ORG_CHANGE_NOTE_INVALID",
  "ADMIN_ORG_CHANGE_REJECTION_REASON_INVALID",
  "ORG_TAX_CODE_CHANGE_FORBIDDEN",
  "IDENTITY_PLATFORM_STAFF_REQUIRED",
] as const;

type KnownCode = (typeof KNOWN_CODES)[number];

/** Refusals meaning someone else changed the record; the screen shows its new state right after. */
export const LEGAL_CHANGE_STALE_STATE_CODES: ReadonlySet<string> = new Set([
  "ADMIN_ORG_CHANGE_ALREADY_CLAIMED",
  "ADMIN_ORG_CHANGE_CLAIM_REQUIRED",
  "ADMIN_ORG_CHANGE_INVALID_STATE",
  "ADMIN_ORG_CHANGE_CONCURRENT_UPDATE",
]);

function knownCode(error: unknown): KnownCode | null {
  if (!isApiError(error)) return null;
  return KNOWN_CODES.find((code) => code === error.code) ?? null;
}

/** Turns a refused review decision on a legal change request into a message, by Identity error code. */
export function useLegalChangeErrorMessage(): (error: unknown) => string {
  const t = useTranslations("AdminLegalChangeReview.errors");
  const describeAdminError = useAdminErrorMessage();
  return (error) => {
    const code = knownCode(error);
    return code ? t(code) : describeAdminError(error);
  };
}
