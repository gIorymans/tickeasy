import { z } from "zod";
import { FULL_NAME_MAX_LENGTH } from "@/config/auth";
import { emailSchema, issue, newPasswordSchema } from "./auth-form-issues";

/**
 * Sign-up with email and password (business rule 2.1). The terms of use and the personal data
 * policy must be accepted before the account is created.
 */
export const registerFormSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, issue("fullNameRequired"))
      .max(FULL_NAME_MAX_LENGTH, issue("fullNameTooLong")),
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, issue("confirmPasswordRequired")),
    acceptedTerms: z.boolean().refine((value) => value, issue("termsRequired")),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: issue("passwordMismatch"),
  });

export type RegisterFormValues = z.infer<typeof registerFormSchema>;
