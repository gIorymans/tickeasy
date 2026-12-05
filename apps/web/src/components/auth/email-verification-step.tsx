"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { AuthNotice } from "@/components/feedback/session-ended-notice";
import { Button } from "@/components/ui/button";
import { OTP_LENGTH } from "@/config/auth";
import { useConfirmEmailCode, useSendEmailCode } from "@/hooks/use-auth-flows";
import { useAuthIssueMessage } from "@/hooks/use-auth-issue-message";
import { useOtpFailureMessage } from "@/hooks/use-otp-failure-message";
import { needsNewCode, toOtpFailure } from "@/lib/auth/otp-error";
import type { EmailCodeChallenge } from "@/types/account";
import { AuthCard } from "./auth-card";
import { EmailOtpField } from "./email-otp-field";
import { ResendCode } from "./resend-code";

interface EmailVerificationStepProps {
  /** The activation code just sent. */
  challenge: EmailCodeChallenge;
  /** `register` right after sign-up; `login` when signing in to an account that was never activated. */
  origin: "register" | "login";
  returnUrl: string | null;
  /** Back to the form this step came from ("Đổi email đăng ký" or "Quay lại đăng nhập"). */
  onBack: () => void;
}

/**
 * Email OTP that activates an account registered with email (business rule 2.1). A complete code
 * is checked at once; a wrong code can be retyped, an expired or exhausted one needs a new code.
 * On success the account is signed in and goes back to `returnUrl`.
 */
export function EmailVerificationStep({ challenge: initialChallenge, origin, returnUrl, onBack }: EmailVerificationStepProps) {
  const t = useTranslations("EmailVerification");
  const tOtp = useTranslations("Auth.otp");
  const tLogin = useTranslations("Login");
  const issueMessage = useAuthIssueMessage();
  const otpFailureMessage = useOtpFailureMessage();
  const [challenge, setChallenge] = useState(initialChallenge);
  // Bumped after each send so the resend countdown starts over.
  const [sendCount, setSendCount] = useState(0);
  const [code, setCode] = useState("");
  const [showIncomplete, setShowIncomplete] = useState(false);
  const confirm = useConfirmEmailCode(returnUrl);
  const resend = useSendEmailCode();
  const apiMessage = useApiErrorMessage();

  const failure = confirm.error ? toOtpFailure(confirm.error) : null;
  const codeIsVoid = needsNewCode(failure);
  const isActivated = confirm.isSuccess;
  const isBusy = confirm.isPending || isActivated;

  const verify = (value: string) => {
    if (value.length < OTP_LENGTH) {
      setShowIncomplete(true);
      return;
    }
    setShowIncomplete(false);
    confirm.mutate({ email: challenge.email, code: value });
  };

  const sendNewCode = () =>
    resend.mutate(challenge.email, {
      onSuccess: (next) => {
        setChallenge(next);
        setSendCount((count) => count + 1);
        setCode("");
        setShowIncomplete(false);
        confirm.reset();
      },
    });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    verify(code);
  };

  // Confirms the new send until the visitor starts typing the new code.
  const showResent = sendCount > 0 && code === "" && confirm.isIdle && resend.isSuccess;
  const codeError = showIncomplete ? issueMessage("codeIncomplete") : otpFailureMessage(failure);

  return (
    <AuthCard
      title={t("title")}
      focusTitle
      description={t("description", {
        length: OTP_LENGTH,
        email: challenge.email,
        minutes: Math.round(challenge.expiresInSeconds / 60),
      })}
    >
      {origin === "login" && !isActivated && <AuthNotice tone="info" message={t("unverifiedNotice")} />}
      {isActivated && <AuthNotice tone="success" message={t("success")} />}
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-xl">
        <div className="flex flex-col gap-sm">
          <EmailOtpField
            label={tOtp("label")}
            value={code}
            onChange={(value) => {
              setCode(value);
              setShowIncomplete(false);
            }}
            onComplete={verify}
            errorMessage={codeError}
            isDisabled={codeIsVoid}
            isReadOnly={isBusy}
          />
          <p className="text-body-sm text-ink-subtle">{t("spamHint")}</p>
          <ResendCode
            key={sendCount}
            waitSeconds={challenge.resendAfterSeconds}
            onResend={sendNewCode}
            isPending={resend.isPending}
          />
          <p aria-live="polite" className="text-body-sm text-ink-muted empty:hidden">
            {showResent ? tOtp("resent", { email: challenge.email }) : ""}
          </p>
          {resend.isError && (
            <p role="alert" className="text-body-sm text-danger">
              {apiMessage(resend.error) ?? tOtp("resendFailed")}
            </p>
          )}
        </div>
        <Button type="submit" variant="primary" className="w-full" disabled={isBusy || codeIsVoid}>
          {isActivated ? tLogin("redirecting") : confirm.isPending ? t("submitting") : t("submit")}
        </Button>
      </form>
      <Button variant="tertiary" className="self-start px-0" disabled={isBusy} onClick={onBack}>
        {origin === "register" ? t("changeEmail") : t("backToLogin")}
      </Button>
    </AuthCard>
  );
}
