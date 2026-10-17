/**
 * Support contact shown in the footer. Values come from the environment because
 * the official hotline and mailbox are not defined in the project documents yet.
 */
export const SUPPORT_CONTACT = {
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? null,
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? null,
} as const;
