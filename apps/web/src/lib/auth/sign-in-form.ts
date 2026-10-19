import { z } from "zod";

/** Issue messages are keys of the `Login.errors` messages, translated by the UI. */
export type SignInIssueKey = "emailRequired" | "emailFormat" | "passwordRequired";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const issue = (key: SignInIssueKey) => key;

/** Sign-in with email and password (business rule 2.1). Only presence and format are checked here. */
export const signInFormSchema = z.object({
  email: z.string().trim().min(1, issue("emailRequired")).regex(EMAIL_PATTERN, issue("emailFormat")),
  password: z.string().min(1, issue("passwordRequired")),
});

export type SignInFormValues = z.infer<typeof signInFormSchema>;

export function isSignInIssueKey(value: string | undefined): value is SignInIssueKey {
  return value === "emailRequired" || value === "emailFormat" || value === "passwordRequired";
}
