"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { AuthNotice, SessionEndedNotice } from "@/components/feedback/session-ended-notice";
import { Button } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/form-field";
import { RETURN_URL_PARAM } from "@/config/routes";
import { useSignIn } from "@/hooks/use-sign-in";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import {
  isSignInIssueKey,
  signInFormSchema,
  type SignInFormValues,
} from "@/lib/auth/sign-in-form";

/**
 * Email and password sign-in. Wrong credentials never say which field is wrong; a locked account
 * gets the support contact. On success the account goes back to `returnUrl` or its default page.
 */
export function SignInForm() {
  const t = useTranslations("Login");
  const tSession = useTranslations("SessionEnded");
  const searchParams = useSearchParams();
  const signIn = useSignIn(searchParams.get(RETURN_URL_PARAM));
  const {
    register,
    handleSubmit,
    reset: resetForm,
    formState: { errors },
  } = useForm<SignInFormValues>({
    resolver: zodResolver(signInFormSchema),
    defaultValues: { email: "", password: "" },
  });
  const resetSignIn = signIn.reset;

  // Next keeps a visited page hidden and shows it again on a later visit (e.g. after signing
  // out), with its state. Hiding runs this cleanup, so the next visit starts with an empty,
  // usable form instead of the locked "redirecting" one.
  useEffect(
    () => () => {
      resetSignIn();
      resetForm();
    },
    [resetSignIn, resetForm],
  );

  const fieldError = (message: string | undefined) =>
    isSignInIssueKey(message) ? t(`errors.${message}`) : null;
  const failure = signIn.error;
  // After success the form stays locked while the next page loads.
  const isBusy = signIn.isPending || signIn.isSuccess;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => signIn.mutate(values))}
      className="flex flex-col gap-xl"
    >
      {failure ? (
        isApiError(failure) && failure.code === API_ERROR_CODES.accountLocked ? (
          <AuthNotice tone="danger" message={tSession("locked")} showSupport />
        ) : (
          <AuthNotice
            tone="danger"
            message={
              isApiError(failure) && failure.code === API_ERROR_CODES.invalidCredentials
                ? t("errors.invalidCredentials")
                : t("errors.failed")
            }
          />
        )
      ) : (
        <SessionEndedNotice />
      )}
      <TextField
        label={t("email")}
        type="email"
        autoComplete="email"
        inputMode="email"
        error={fieldError(errors.email?.message)}
        disabled={isBusy}
        {...register("email")}
      />
      <PasswordField
        label={t("password")}
        autoComplete="current-password"
        showLabel={t("showPassword")}
        hideLabel={t("hidePassword")}
        error={fieldError(errors.password?.message)}
        disabled={isBusy}
        {...register("password")}
      />
      <Button type="submit" variant="primary" disabled={isBusy} className="w-full">
        {signIn.isSuccess ? t("redirecting") : signIn.isPending ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
