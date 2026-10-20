"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { FULL_NAME_MAX_LENGTH, OTP_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/config/auth";
import { isAuthIssueKey, type AuthIssueKey } from "@/lib/auth/auth-form-issues";

const ISSUE_VALUES: Partial<Record<AuthIssueKey, Record<string, number>>> = {
  passwordTooShort: { min: PASSWORD_MIN_LENGTH },
  passwordTooLong: { max: PASSWORD_MAX_LENGTH },
  fullNameTooLong: { max: FULL_NAME_MAX_LENGTH },
  codeIncomplete: { length: OTP_LENGTH },
};

/**
 * Translates the issue key a form schema put in a field error.
 * @returns a function giving the message, or null when there is no (known) issue
 */
export function useAuthIssueMessage() {
  const t = useTranslations("Auth.errors");
  return useCallback(
    (message: string | undefined) => (isAuthIssueKey(message) ? t(message, ISSUE_VALUES[message] ?? {}) : null),
    [t],
  );
}
