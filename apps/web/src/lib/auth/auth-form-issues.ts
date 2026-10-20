import { z } from "zod";
import { EMAIL_PATTERN } from "@/lib/validation/contact-patterns";
import { EMAIL_MAX_LENGTH, OTP_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/config/auth";

/** Issue messages of the account forms are keys of the `Auth.errors` messages, translated by the UI. */
export const AUTH_ISSUE_KEYS = [
  "emailRequired",
  "emailFormat",
  "emailTooLong",
  "passwordRequired",
  "passwordTooShort",
  "passwordTooLong",
  "passwordLetterAndDigit",
  "confirmPasswordRequired",
  "passwordMismatch",
  "fullNameRequired",
  "fullNameTooLong",
  "termsRequired",
  "codeIncomplete",
] as const;

export type AuthIssueKey = (typeof AUTH_ISSUE_KEYS)[number];

export function isAuthIssueKey(value: string | undefined): value is AuthIssueKey {
  return AUTH_ISSUE_KEYS.some((key) => key === value);
}

export const issue = (key: AuthIssueKey) => key;

const LETTER_PATTERN = /\p{L}/u;
const DIGIT_PATTERN = /\d/;

/** Email of an account (business rule 2.1: the account is identified by its email). */
export const emailSchema = z
  .string()
  .trim()
  .min(1, issue("emailRequired"))
  .max(EMAIL_MAX_LENGTH, issue("emailTooLong"))
  .regex(EMAIL_PATTERN, issue("emailFormat"));

/** A new password: the policy in `config/auth.ts`. */
export const newPasswordSchema = z
  .string()
  .min(1, issue("passwordRequired"))
  .min(PASSWORD_MIN_LENGTH, issue("passwordTooShort"))
  .max(PASSWORD_MAX_LENGTH, issue("passwordTooLong"))
  .refine((value) => LETTER_PATTERN.test(value) && DIGIT_PATTERN.test(value), issue("passwordLetterAndDigit"));

/** A complete verification code. */
export const otpCodeSchema = z
  .string()
  .length(OTP_LENGTH, issue("codeIncomplete"))
  .regex(/^\d+$/, issue("codeIncomplete"));
