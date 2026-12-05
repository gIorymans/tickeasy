"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { AuthNotice } from "@/components/feedback/session-ended-notice";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/form-field";
import { OTP_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/config/auth";
import { useConfirmPasswordReset, useRequestPasswordReset } from "@/hooks/use-auth-flows";
import { useAuthIssueMessage } from "@/hooks/use-auth-issue-message";
import { useOtpFailureMessage } from "@/hooks/use-otp-failure-message";
import { needsNewCode, toOtpFailure } from "@/lib/auth/otp-error";
import { resetPasswordFormSchema, type ResetPasswordFormValues } from "@/lib/auth/password-reset-form";
import type { EmailCodeChallenge } from "@/types/account";
import { AuthCard } from "./auth-card";
import { EmailOtpField } from "./email-otp-field";
import { PasswordStrengthMeter } from "./password-strength-meter";
import { ResendCode } from "./resend-code";

interface ResetPasswordFormProps {
  /** The reset code just sent. */
  challenge: EmailCodeChallenge;
  /** Back to step 1 with the email filled in. */
  onChangeEmail: () => void;
  onDone: () => void;
}

/**
 * Step 2 of the password reset: the email code and the new password, typed twice. The code is
 * checked together with the password, so it is not submitted on its own when complete.
 */
export function ResetPasswordForm({ challenge: initialChallenge, onChangeEmail, onDone }: ResetPasswordFormProps) {
  const t = useTranslations("ForgotPassword");
  const tAuth = useTranslations("Auth");
  const issueMessage = useAuthIssueMessage();
  const otpFailureMessage = useOtpFailureMessage();
  const [challenge, setChallenge] = useState(initialChallenge);
  const [sendCount, setSendCount] = useState(0);
  const confirm = useConfirmPasswordReset();
  const resend = useRequestPasswordReset();
  const apiMessage = useApiErrorMessage();
  const {
    control,
    register,
    handleSubmit,
    setValue,
    trigger,
    getValues,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { code: "", password: "", confirmPassword: "" },
  });
  const password = useWatch({ control, name: "password" });
  const code = useWatch({ control, name: "code" });

  // Only a failure about the code itself is shown under the code; anything else is a notice.
  const failure = confirm.error ? toOtpFailure(confirm.error) : null;
  const codeFailure = failure && failure.kind !== "failed" ? failure : null;
  const codeIsVoid = needsNewCode(codeFailure);
  const isBusy = confirm.isPending || confirm.isSuccess;
  // Confirms the new send until the visitor starts typing the new code.
  const showResent = sendCount > 0 && code === "" && confirm.isIdle && resend.isSuccess;

  const sendNewCode = () =>
    resend.mutate(challenge.email, {
      onSuccess: (next) => {
        setChallenge(next);
        setSendCount((count) => count + 1);
        setValue("code", "");
        confirm.reset();
      },
    });

  const submit = (values: ResetPasswordFormValues) =>
    confirm.mutate(
      { email: challenge.email, code: values.code, newPassword: values.password },
      { onSuccess: onDone },
    );

  return (
    <AuthCard
      title={t("resetTitle")}
      focusTitle
      description={t("resetDescription", {
        email: challenge.email,
        length: OTP_LENGTH,
        minutes: Math.round(challenge.expiresInSeconds / 60),
      })}
    >
      {failure?.kind === "failed" && <AuthNotice tone="danger" message={apiMessage(confirm.error) ?? t("errors.resetFailed")} />}
      <form noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-xl">
        <div className="flex flex-col gap-sm">
          <Controller
            control={control}
            name="code"
            render={({ field, fieldState }) => (
              <EmailOtpField
                label={tAuth("otp.label")}
                value={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  // A retyped code clears the previous refusal.
                  if (confirm.isError) confirm.reset();
                }}
                errorMessage={issueMessage(fieldState.error?.message) ?? otpFailureMessage(codeFailure)}
                isDisabled={codeIsVoid}
                isReadOnly={isBusy}
              />
            )}
          />
          <ResendCode
            key={sendCount}
            waitSeconds={challenge.resendAfterSeconds}
            onResend={sendNewCode}
            isPending={resend.isPending}
          />
          <p aria-live="polite" className="text-body-sm text-ink-muted empty:hidden">
            {showResent ? tAuth("otp.resent", { email: challenge.email }) : ""}
          </p>
          {resend.isError && (
            <p role="alert" className="text-body-sm text-danger">
              {apiMessage(resend.error) ?? tAuth("otp.resendFailed")}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-sm">
          <PasswordField
            label={t("newPassword")}
            autoComplete="new-password"
            maxLength={PASSWORD_MAX_LENGTH}
            helper={tAuth("passwordPolicy", { min: PASSWORD_MIN_LENGTH })}
            showLabel={tAuth("showPassword")}
            hideLabel={tAuth("hidePassword")}
            error={issueMessage(errors.password?.message)}
            disabled={isBusy}
            {...register("password", {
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
        <Button type="submit" variant="primary" className="w-full" disabled={isBusy || codeIsVoid}>
          {isBusy ? t("resetSubmitting") : t("resetSubmit")}
        </Button>
      </form>
      <Button variant="tertiary" className="self-start px-0" disabled={isBusy} onClick={onChangeEmail}>
        {t("changeEmail")}
      </Button>
    </AuthCard>
  );
}
