import { z } from "zod";
import { emailSchema, issue, newPasswordSchema, otpCodeSchema } from "./auth-form-issues";

/** Step 1 of the password reset: the email that receives the code. */
export const resetRequestFormSchema = z.object({ email: emailSchema });

export type ResetRequestFormValues = z.infer<typeof resetRequestFormSchema>;

/** Step 2: the email code and the new password, confirmed. */
export const resetPasswordFormSchema = z
  .object({
    code: otpCodeSchema,
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, issue("confirmPasswordRequired")),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: issue("passwordMismatch"),
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordFormSchema>;
