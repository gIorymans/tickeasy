"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/lib/api/api-error";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

const KNOWN_CODES = [
  "IDENTITY_PLATFORM_STAFF_REQUIRED",
  "ADMIN_ORG_NOT_FOUND",
  "ADMIN_ORG_REASON_INVALID",
  "ADMIN_ORG_STATUS_INVALID",
  "ADMIN_ORG_ALREADY_SUSPENDED",
  "ADMIN_ORG_NOT_SUSPENDED",
  "ADMIN_ORG_REPRESENTATIVE_ACCOUNT_INVALID",
  "ADMIN_ORG_REPRESENTATIVE_NOTE_INVALID",
  "ADMIN_ORG_REPRESENTATIVE_NOT_ELIGIBLE",
  "ADMIN_ORG_REPRESENTATIVE_UNCHANGED",
  "ADMIN_ORG_CONTENT_FIELD_INVALID",
  "ADMIN_ORG_CONTENT_REASON_INVALID",
  "ADMIN_ORG_CONTENT_NOTHING_TO_REMOVE",
  "ADMIN_ORG_CONCURRENT_UPDATE",
] as const;

/** Turns a refused organization action into a message for the admin, by Identity error code. */
export function useOrganizationErrorMessage(): (error: unknown) => string {
  const t = useTranslations("AdminOrganizationDetail.errors");
  const describeAdminError = useAdminErrorMessage();
  return (error) => {
    const code = isApiError(error) ? KNOWN_CODES.find((item) => item === error.code) : undefined;
    return code ? t(code) : describeAdminError(error);
  };
}
