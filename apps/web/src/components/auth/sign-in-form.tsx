"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { AuthNotice, SessionEndedNotice } from "@/components/feedback/session-ended-notice";
import { Button } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/form-field";
import { AUTH_ERROR_PARAM, AUTH_ERRORS, RETURN_URL_PARAM, ROUTES } from "@/config/routes";
import { useGoogleSignIn, useSendEmailCode } from "@/hooks/use-auth-flows";
import { useAuthIssueMessage } from "@/hooks/use-auth-issue-message";
import { useSignIn } from "@/hooks/use-sign-in";
import { Link } from "@/i18n/navigation";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { buildAuthPath } from "@/lib/auth/return-url";
import { signInFormSchema, type SignInFormValues } from "@/lib/auth/sign-in-form";
import type { EmailCodeChallenge } from "@/types/account";
import { AuthDivider } from "./auth-divider";
import { AuthSwitchLink } from "./auth-switch-link";
import { CaptchaChallenge } from "./captcha-challenge";
import { GoogleSignInButton } from "./google-sign-in-button";
import { GoogleTermsNotice } from "./terms-consent-field";

interface SignInFormProps {
  /** The account exists but never confirmed its email: a new code was sent, continue with it. */
  onEmailNotVerified: (challenge: EmailCodeChallenge) => void;
}

const errorCodeOf = (error: unknown) => (isApiError(error) ? error.code : null);

/**
 * Email and password sign-in, plus Google. Wrong credentials never say which field is wrong; a
 * locked account gets the support contact (rule 2.3); an account whose email is not verified is
 * sent a code and moves to the OTP step (rule 2.1). A CAPTCHA appears only once the gateway asks
 * for one (NFR06). On success the account goes back to `returnUrl` or its default page.
 */
export function SignInForm({ onEmailNotVerified }: SignInFormProps) {
  const t = useTranslations("Login");
  const tAuth = useTranslations("Auth");
  const tSession = useTranslations("SessionEnded");
  const issueMessage = useAuthIssueMessage();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get(RETURN_URL_PARAM);
  const returnError = searchParams.get(AUTH_ERROR_PARAM);
  const googleFailedOnReturn = returnError === AUTH_ERRORS.google;
  const googleLockedOnReturn = returnError === AUTH_ERRORS.googleLocked;
  const signIn = useSignIn(returnUrl);
  const sendCode = useSendEmailCode();
  const google = useGoogleSignIn(returnUrl);
  const [captcha, setCaptcha] = useState({ isRequired: false, token: null as string | null, attempt: 0 });
  const [showCaptchaError, setShowCaptchaError] = useState(false);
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

  const submit = (values: SignInFormValues) => {
    if (captcha.isRequired && !captcha.token) {
      setShowCaptchaError(true);
      return;
    }
    google.reset();
    sendCode.reset();
    signIn.mutate(
      { ...values, captchaToken: captcha.token },
      {
        onError: (error) => {
          const code = errorCodeOf(error);
          // A token is good for one attempt; a new challenge replaces the used one.
          setCaptcha((current) => ({
            isRequired: current.isRequired || code === API_ERROR_CODES.captchaRequired,
            token: null,
            attempt: current.attempt + 1,
          }));
          if (code === API_ERROR_CODES.emailNotVerified) {
            sendCode.mutate(values.email.trim(), { onSuccess: onEmailNotVerified });
          }
        },
      },
    );
  };

  const failureCode = errorCodeOf(signIn.error);
  const isBusy = signIn.isPending || signIn.isSuccess || sendCode.isPending || google.isPending || google.isSuccess;

  const notice = (() => {
    if (signIn.error) {
      if (failureCode === API_ERROR_CODES.accountLocked) {
        return <AuthNotice tone="danger" message={tSession("locked")} showSupport />;
      }
      if (failureCode === API_ERROR_CODES.captchaRequired) {
        return <AuthNotice tone="info" message={tAuth("captcha.notice")} />;
      }
      if (failureCode === API_ERROR_CODES.emailNotVerified) {
        return sendCode.isError ? <AuthNotice tone="danger" message={t("errors.sendCodeFailed")} /> : null;
      }
      return (
        <AuthNotice
          tone="danger"
          message={failureCode === API_ERROR_CODES.invalidCredentials ? t("errors.invalidCredentials") : t("errors.failed")}
        />
      );
    }
    const isUntouched = google.isIdle && signIn.isIdle;
    if (googleLockedOnReturn && isUntouched) {
      return <AuthNotice tone="danger" message={tSession("locked")} showSupport />;
    }
    if (google.isError || (googleFailedOnReturn && isUntouched)) {
      return <AuthNotice tone="danger" message={t("errors.googleFailed")} />;
    }
    return <SessionEndedNotice />;
  })();

  const submitLabel = signIn.isSuccess
    ? t("redirecting")
    : sendCode.isPending
      ? t("sendingCode")
      : signIn.isPending
        ? t("submitting")
        : t("submit");

  return (
    <div className="flex flex-col gap-xl">
      {notice}
      <form noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-xl">
        <TextField
          label={t("email")}
          type="email"
          autoComplete="email"
          inputMode="email"
          error={issueMessage(errors.email?.message)}
          disabled={isBusy}
          {...register("email")}
        />
        <div className="flex flex-col gap-xs">
          <PasswordField
            label={t("password")}
            autoComplete="current-password"
            showLabel={tAuth("showPassword")}
            hideLabel={tAuth("hidePassword")}
            error={issueMessage(errors.password?.message)}
            disabled={isBusy}
            {...register("password")}
          />
          <Link
            href={buildAuthPath(ROUTES.forgotPassword, returnUrl)}
            className="inline-flex min-h-tap-min items-center self-start text-label-md text-ink underline underline-offset-4"
          >
            {t("forgotPassword")}
          </Link>
        </div>
        {captcha.isRequired && (
          <CaptchaChallenge
            key={captcha.attempt}
            isDisabled={isBusy}
            errorMessage={showCaptchaError && !captcha.token ? tAuth("captcha.required") : null}
            onTokenChange={(token) => {
              setCaptcha((current) => ({ ...current, token }));
              setShowCaptchaError(false);
            }}
          />
        )}
        <Button type="submit" variant="primary" disabled={isBusy} className="w-full">
          {submitLabel}
        </Button>
      </form>
      <AuthDivider label={tAuth("or")} />
      <GoogleSignInButton
        label={t("google")}
        isPending={google.isPending || google.isSuccess}
        isDisabled={isBusy}
        onPress={() => {
          signIn.reset();
          google.mutate({ acceptedTerms: false });
        }}
      />
      <GoogleTermsNotice />
      <AuthSwitchLink
        question={t("noAccount")}
        linkLabel={t("registerLink")}
        href={buildAuthPath(ROUTES.register, returnUrl)}
      />
    </div>
  );
}
