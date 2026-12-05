"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/lib/api/api-error";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

const KNOWN_CODES = [
  "IDENTITY_PLATFORM_STAFF_REQUIRED",
  "ADMIN_ACCOUNT_NOT_FOUND",
  "ADMIN_ACCOUNT_REASON_INVALID",
  "ADMIN_ACCOUNT_ALREADY_LOCKED",
  "ADMIN_ACCOUNT_NOT_LOCKED",
  "ADMIN_ACCOUNT_STATUS_NOT_LOCKABLE",
  "ADMIN_ACCOUNT_SELF_LOCK_FORBIDDEN",
  "ADMIN_ACCOUNT_PLATFORM_STAFF_PROTECTED",
] as const;

/** Turns a refused lock or unlock into a message for the admin, by Identity error code. */
export function useUserErrorMessage(): (error: unknown) => string {
  const t = useTranslations("AdminUserDetail.errors");
  const describeAdminError = useAdminErrorMessage();
  return (error) => {
    const code = isApiError(error) ? KNOWN_CODES.find((item) => item === error.code) : undefined;
    return code ? t(code) : describeAdminError(error);
  };
}
