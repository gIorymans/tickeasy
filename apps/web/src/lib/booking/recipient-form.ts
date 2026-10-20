import { z } from "zod";
import { EMAIL_MAX_LENGTH, FULL_NAME_MAX_LENGTH } from "@/config/auth";
import { EMAIL_PATTERN, ID_CARD_NUMBER_PATTERN, normalizePhone, PHONE_PATTERN } from "@/lib/validation/contact-patterns";
import type { Account } from "@/types/account";
import type { Recipient } from "@/types/checkout";

/** Issue messages are keys of the `Booking.recipient.errors` messages, translated by the UI. */
export const RECIPIENT_ISSUE_KEYS = [
  "fullNameTooLong",
  "emailRequired",
  "emailFormat",
  "emailTooLong",
  "phoneRequired",
  "phoneFormat",
  "idCardRequired",
  "idCardFormat",
] as const;

export type RecipientIssueKey = (typeof RECIPIENT_ISSUE_KEYS)[number];

export function isRecipientIssueKey(value: string | undefined): value is RecipientIssueKey {
  return RECIPIENT_ISSUE_KEYS.some((key) => key === value);
}

const issue = (key: RecipientIssueKey) => key;

export interface RecipientFormValues {
  fullName: string;
  email: string;
  phone: string;
  idCardNumber: string;
  /** Suggested in TASKS 08: copy the name and phone into the account profile. */
  updateProfile: boolean;
}

/**
 * Ticket recipient (account-authorization-business 2.2: email and phone are required, prefilled
 * from the profile and editable). The CCCD number is asked only when the event requires strict
 * identity control (booking-reservation-business 2.3).
 * @param requiresIdCard the event's `is_identity_check_required`
 */
export function recipientFormSchema(requiresIdCard: boolean) {
  return z.object({
    fullName: z.string().trim().max(FULL_NAME_MAX_LENGTH, issue("fullNameTooLong")),
    email: z
      .string()
      .trim()
      .min(1, issue("emailRequired"))
      .max(EMAIL_MAX_LENGTH, issue("emailTooLong"))
      .regex(EMAIL_PATTERN, issue("emailFormat")),
    phone: z
      .string()
      .trim()
      .min(1, issue("phoneRequired"))
      .refine((value) => PHONE_PATTERN.test(normalizePhone(value)), issue("phoneFormat")),
    idCardNumber: requiresIdCard
      ? z.string().trim().min(1, issue("idCardRequired")).regex(ID_CARD_NUMBER_PATTERN, issue("idCardFormat"))
      : z.string(),
    updateProfile: z.boolean(),
  }) satisfies z.ZodType<RecipientFormValues>;
}

/**
 * Starting values: the recipient already saved on this hold (the buyer came back from step 3),
 * otherwise the account profile.
 */
export function initialRecipientValues(saved: Recipient | null, account: Account | null): RecipientFormValues {
  if (saved) {
    return {
      fullName: saved.fullName ?? "",
      email: saved.email,
      phone: saved.phone,
      idCardNumber: saved.idCardNumber ?? "",
      updateProfile: false,
    };
  }
  return {
    fullName: account?.fullName ?? account?.displayName ?? "",
    email: account?.email ?? "",
    phone: account?.phone ?? "",
    idCardNumber: "",
    updateProfile: false,
  };
}

/** The recipient to save, with the phone stripped of grouping spaces and dots. */
export function recipientFromForm(values: RecipientFormValues, requiresIdCard: boolean): Recipient {
  const fullName = values.fullName.trim();
  return {
    fullName: fullName === "" ? null : fullName,
    email: values.email.trim(),
    phone: normalizePhone(values.phone.trim()),
    idCardNumber: requiresIdCard ? values.idCardNumber.trim() : null,
  };
}

/**
 * Whether the name or phone differ from the profile, so "Cập nhật vào hồ sơ của tôi" has
 * something to update. The email is not part of it: it identifies the account.
 */
export function differsFromProfile(
  values: Pick<RecipientFormValues, "fullName" | "phone">,
  account: Account | null,
): boolean {
  if (!account) return false;
  const fullName = values.fullName.trim();
  const phone = normalizePhone(values.phone.trim());
  return (fullName !== "" && fullName !== (account.fullName ?? "")) || (phone !== "" && phone !== (account.phone ?? ""));
}
