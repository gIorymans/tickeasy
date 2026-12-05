"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { AuthNotice } from "@/components/feedback/session-ended-notice";
import { Button } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/form-field";
import { FULL_NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/config/auth";
import { ROUTES } from "@/config/routes";
import { useGoogleSignIn, useRegister } from "@/hooks/use-auth-flows";
import { useAuthIssueMessage } from "@/hooks/use-auth-issue-message";
import { Link } from "@/i18n/navigation";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { registerFormSchema, type RegisterFormValues } from "@/lib/auth/register-form";
import { buildAuthPath } from "@/lib/auth/return-url";
import type { EmailCodeChallenge } from "@/types/account";
import { AuthDivider } from "./auth-divider";
import { AuthSwitchLink } from "./auth-switch-link";
import { GoogleSignInButton } from "./google-sign-in-button";
import { PasswordStrengthMeter } from "./password-strength-meter";
import { TermsConsentField } from "./terms-consent-field";

/** What the form keeps when the visitor comes back from the code step to change the email. */
export interface RegisterDraft {
  fullName: string;
  email: string;
}

interface RegisterFormProps {
  returnUrl: string | null;
  draft: RegisterDraft;
  /** The account was created and the activation code sent. */
  onRegistered: (challenge: EmailCodeChallenge, draft: RegisterDraft) => void;
}

/**
 * Sign-up with full name, email and a password typed twice, or with Google (business rule 2.1).
 * Both ways need the terms of use and the personal data policy accepted first. An email that
 * already has an account is reported with a link to sign in.
 */
export function RegisterForm({ returnUrl, draft, onRegistered }: RegisterFormProps) {
  const t = useTranslations("Register");
  const tAuth = useTranslations("Auth");
  const issueMessage = useAuthIssueMessage();
  const registration = useRegister();
  const google = useGoogleSignIn(returnUrl);
  const termsInputRef = useRef<HTMLInputElement | null>(null);
  // The email the gateway reported as taken; the field error clears once the email changes.
  const [takenEmail, setTakenEmail] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { ...draft, password: "", confirmPassword: "", acceptedTerms: false },
  });
  const password = useWatch({ control, name: "password" });
  const apiMessage = useApiErrorMessage();
  const email = useWatch({ control, name: "email" });

  const submit = (values: RegisterFormValues) => {
    google.reset();
    registration.mutate(
      { fullName: values.fullName, email: values.email, password: values.password, acceptedTerms: true },
      {
        onSuccess: (challenge) => onRegistered(challenge, { fullName: values.fullName.trim(), email: values.email.trim() }),
        onError: (error) => {
          if (isApiError(error) && error.code === API_ERROR_CODES.emailTaken) setTakenEmail(values.email.trim());
        },
      },
    );
  };

  const startGoogle = async () => {
    // Google creates the account too, so the terms must be accepted before leaving.
    const accepted = await trigger("acceptedTerms", { shouldFocus: true });
    if (!accepted) return;
    registration.reset();
    google.mutate({ acceptedTerms: true });
  };

  const isEmailTaken = takenEmail !== null && takenEmail === email.trim();
  const isBusy = registration.isPending || google.isPending || google.isSuccess;
  const loginPath = buildAuthPath(ROUTES.login, returnUrl);

  const notice = (() => {
    if (registration.error) {
      if (isEmailTaken) {
        return (
          <AuthNotice tone="danger" message={t("errors.emailTaken", { email: takenEmail })}>
            <Link
              href={loginPath}
              className="mt-xs inline-flex min-h-tap-min items-center text-label-md text-ink underline underline-offset-4"
            >
              {t("errors.emailTakenAction")}
            </Link>
          </AuthNotice>
        );
      }
      if (!(isApiError(registration.error) && registration.error.code === API_ERROR_CODES.emailTaken)) {
        return <AuthNotice tone="danger" message={apiMessage(registration.error) ?? t("errors.failed")} />;
      }
    }
    if (google.isError) return <AuthNotice tone="danger" message={t("errors.googleFailed")} />;
    return null;
  })();

  return (
    <div className="flex flex-col gap-xl">
      {notice}
      <form noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-xl">
        <TextField
          label={t("fullName")}
          autoComplete="name"
          maxLength={FULL_NAME_MAX_LENGTH}
          error={issueMessage(errors.fullName?.message)}
          disabled={isBusy}
          {...register("fullName")}
        />
        <TextField
          label={t("email")}
          type="email"
          autoComplete="email"
          inputMode="email"
          helper={t("emailHelper")}
          error={isEmailTaken ? t("errors.emailTakenField") : issueMessage(errors.email?.message)}
          disabled={isBusy}
          {...register("email")}
        />
        <div className="flex flex-col gap-sm">
          <PasswordField
            label={t("password")}
            autoComplete="new-password"
            maxLength={PASSWORD_MAX_LENGTH}
            helper={tAuth("passwordPolicy", { min: PASSWORD_MIN_LENGTH })}
            showLabel={tAuth("showPassword")}
            hideLabel={tAuth("hidePassword")}
            error={issueMessage(errors.password?.message)}
            disabled={isBusy}
            {...register("password", {
              // Retyping the first password re-checks a confirmation already filled in.
              onChange: () => {
                if (getValues("confirmPassword")) void trigger("confirmPassword");
              },
            })}
          />
          <PasswordStrengthMeter password={password} />
        </div>
        <PasswordField
          label={t("confirmPassword")}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          showLabel={tAuth("showPassword")}
          hideLabel={tAuth("hidePassword")}
          error={issueMessage(errors.confirmPassword?.message)}
          disabled={isBusy}
          {...register("confirmPassword")}
        />
        <Controller
          control={control}
          name="acceptedTerms"
          render={({ field, fieldState }) => {
            // react-hook-form focuses the first invalid field through this handle.
            field.ref({ focus: () => termsInputRef.current?.focus() });
            return (
              <TermsConsentField
                isSelected={field.value}
                onChange={(selected) => {
                  field.onChange(selected);
                  field.onBlur();
                }}
                inputRef={termsInputRef}
                isDisabled={isBusy}
                errorMessage={issueMessage(fieldState.error?.message)}
              />
            );
          }}
        />
        <Button type="submit" variant="primary" disabled={isBusy} className="w-full">
          {registration.isPending ? t("submitting") : t("submit")}
        </Button>
      </form>
      <AuthDivider label={tAuth("or")} />
      <GoogleSignInButton
        label={t("google")}
        isPending={google.isPending || google.isSuccess}
        isDisabled={isBusy}
        onPress={() => void startGoogle()}
      />
      <AuthSwitchLink question={t("hasAccount")} linkLabel={t("loginLink")} href={loginPath} />
    </div>
  );
}
