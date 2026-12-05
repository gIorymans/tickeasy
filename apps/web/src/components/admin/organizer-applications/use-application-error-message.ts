"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/lib/api/api-error";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

const KNOWN_CODES = [
  "ADMIN_ORG_APP_ALREADY_CLAIMED",
  "ADMIN_ORG_APP_CLAIM_REQUIRED",
  "ADMIN_ORG_APP_INVALID_STATE",
  "ADMIN_ORG_APP_CONCURRENT_UPDATE",
  "ADMIN_ORG_APP_APPLICANT_UNAVAILABLE",
  "ADMIN_ORG_APP_APPLICANT_IN_ORGANIZATION",
  "ADMIN_ORG_APP_APPLICANT_PLATFORM_STAFF",
  "ADMIN_ORG_APP_NOT_FOUND",
  "ADMIN_ORG_APP_SUPPLEMENT_FIELDS_INVALID",
  "ADMIN_ORG_APP_NOTE_INVALID",
  "ADMIN_ORG_APP_REJECTION_REASON_INVALID",
  "IDENTITY_PLATFORM_STAFF_REQUIRED",
] as const;

type KnownCode = (typeof KNOWN_CODES)[number];

function knownCode(error: unknown): KnownCode | null {
  if (!isApiError(error)) return null;
  return KNOWN_CODES.find((code) => code === error.code) ?? null;
}

/** Turns a refused review decision into a message for the admin, by Identity error code. */
export function useApplicationErrorMessage(): (error: unknown) => string {
  const t = useTranslations("AdminOrganizerApplicationReview.errors");
  const describeAdminError = useAdminErrorMessage();
  return (error) => {
    const code = knownCode(error);
    return code ? t(code) : describeAdminError(error);
  };
}
