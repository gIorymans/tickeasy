import { z } from "zod";
import { emailSchema, issue } from "./auth-form-issues";

/** Sign-in with email and password (business rule 2.1). Only presence and format are checked here. */
export const signInFormSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, issue("passwordRequired")),
});

export type SignInFormValues = z.infer<typeof signInFormSchema>;
