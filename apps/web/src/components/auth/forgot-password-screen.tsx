"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AuthNotice } from "@/components/feedback/session-ended-notice";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { TextField } from "@/components/ui/form-field";
import { RETURN_URL_PARAM, ROUTES } from "@/config/routes";
import { useRequestPasswordReset } from "@/hooks/use-auth-flows";
import { useAuthIssueMessage } from "@/hooks/use-auth-issue-message";
import { Link } from "@/i18n/navigation";
import { resetRequestFormSchema, type ResetRequestFormValues } from "@/lib/auth/password-reset-form";
import { buildAuthPath } from "@/lib/auth/return-url";
import type { EmailCodeChallenge } from "@/types/account";
import { AuthCard } from "./auth-card";
import { ResetPasswordForm } from "./reset-password-form";

type Step =
  | { name: "request"; email: string }
  | { name: "reset"; challenge: EmailCodeChallenge }
  | { name: "done" };

/**
 * Forgot password (TASK 05.4): email, then the email code with the new password, then the
 * confirmation that every other session was signed out (business rule 2.1).
 */
export function ForgotPasswordScreen() {
  const t = useTranslations("ForgotPassword");
  const returnUrl = useSearchParams().get(RETURN_URL_PARAM);
  const loginPath = buildAuthPath(ROUTES.login, returnUrl);
  const [step, setStep] = useState<Step>({ name: "request", email: "" });

  if (step.name === "done") {
    return (
      <AuthCard title={t("doneTitle")} focusTitle>
        <AuthNotice tone="success" message={t("doneBody")}>
          <p className="mt-xs">{t("sessionsRevoked")}</p>
        </AuthNotice>
        <ButtonLink href={loginPath} variant="primary" className="w-full">
          {t("doneAction")}
        </ButtonLink>
      </AuthCard>
    );
  }

  if (step.name === "reset") {
    return (
      <ResetPasswordForm
        challenge={step.challenge}
        onChangeEmail={() => setStep({ name: "request", email: step.challenge.email })}
        onDone={() => setStep({ name: "done" })}
      />
    );
  }

  return (
    <AuthCard title={t("title")} description={t("description")} focusTitle={step.email !== ""}>
      <ResetRequestForm
        defaultEmail={step.email}
        loginPath={loginPath}
        onSent={(challenge) => setStep({ name: "reset", challenge })}
      />
    </AuthCard>
  );
}

interface ResetRequestFormProps {
  defaultEmail: string;
  loginPath: string;
  onSent: (challenge: EmailCodeChallenge) => void;
}

/** Step 1: the email that receives the reset code. */
function ResetRequestForm({ defaultEmail, loginPath, onSent }: ResetRequestFormProps) {
  const t = useTranslations("ForgotPassword");
  const issueMessage = useAuthIssueMessage();
  const request = useRequestPasswordReset();
  const apiMessage = useApiErrorMessage();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetRequestFormValues>({
    resolver: zodResolver(resetRequestFormSchema),
    defaultValues: { email: defaultEmail },
  });

  return (
    <div className="flex flex-col gap-xl">
      {request.isError && <AuthNotice tone="danger" message={apiMessage(request.error) ?? t("errors.requestFailed")} />}
      <form
        noValidate
        onSubmit={handleSubmit((values) => request.mutate(values.email, { onSuccess: onSent }))}
        className="flex flex-col gap-xl"
      >
        <TextField
          label={t("email")}
          type="email"
          autoComplete="email"
          inputMode="email"
          error={issueMessage(errors.email?.message)}
          disabled={request.isPending}
          {...register("email")}
        />
        <Button type="submit" variant="primary" className="w-full" disabled={request.isPending}>
          {request.isPending ? t("submitting") : t("submit")}
        </Button>
      </form>
      <Link
        href={loginPath}
        className="inline-flex min-h-tap-min items-center self-start text-label-md text-ink underline underline-offset-4"
      >
        {t("backToLogin")}
      </Link>
    </div>
  );
}
