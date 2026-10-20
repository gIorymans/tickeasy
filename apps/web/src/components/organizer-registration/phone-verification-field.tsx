"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { OtpInput, OTP_LENGTH, ResendCodeButton } from "@/components/organization/ui/otp-input";
import { StatusTag } from "@/components/organization/ui/status-tag";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-field";
import { useConfirmPhoneCode, useSendPhoneCode } from "@/hooks/use-organizer-application";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import type { ApplicationFormValues } from "@/lib/organizer/application-form";
import { PHONE_PATTERN } from "@/lib/validation/contact-patterns";
import { useApplicationField } from "./application-form-context";

/** Masks a phone like attendee lists do: 0901234567 becomes 090****567. */
function maskPhone(phone: string): string {
  return phone.length < 7 ? phone : `${phone.slice(0, 3)}****${phone.slice(-3)}`;
}

/**
 * Contact phone, verified by SMS code before the application can be submitted (rule 3.1).
 * Editing a verified number clears the verification.
 */
export function PhoneVerificationField() {
  const t = useTranslations("OrganizerRegistration");
  const { register, setValue, control, trigger } = useFormContext<ApplicationFormValues>();
  const phone = useWatch({ control, name: "phone" });
  const isVerified = useWatch({ control, name: "phoneVerified" });
  const { anchorId, error, isLocked, notice, scheduleSave } = useApplicationField("phone");
  const [sentTo, setSentTo] = useState<{ phone: string; waitSeconds: number } | null>(null);
  const [code, setCode] = useState("");
  const send = useSendPhoneCode();
  const confirm = useConfirmPhoneCode();

  const trimmed = phone.trim();
  const canSend = PHONE_PATTERN.test(trimmed) && !isVerified && !isLocked;
  const codeIsForCurrentPhone = sentTo?.phone === trimmed;

  const sendCode = () =>
    send.mutateAsync(trimmed).then((waitSeconds) => {
      setSentTo({ phone: trimmed, waitSeconds });
      setCode("");
      confirm.reset();
    });

  const verify = (value: string) =>
    confirm.mutate(
      { phone: trimmed, code: value },
      {
        onSuccess: () => {
          setValue("phoneVerified", true);
          setSentTo(null);
          void trigger("phone");
          scheduleSave();
        },
      },
    );

  const confirmError =
    confirm.error &&
    (isApiError(confirm.error) && confirm.error.code === API_ERROR_CODES.otpInvalid
      ? t("phone.codeInvalid")
      : t("phone.confirmFailed"));

  return (
    <div id={anchorId} className="flex flex-col gap-md">
      <TextField
        label={t("fields.phone")}
        size="compact"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        helper={t("phone.helper")}
        error={error}
        notice={notice}
        disabled={isLocked}
        labelAddon={isVerified ? <StatusTag tone="positive">{t("phone.verified")}</StatusTag> : undefined}
        {...register("phone", {
          onChange: () => {
            if (isVerified) setValue("phoneVerified", false);
          },
          onBlur: scheduleSave,
        })}
      />

      {!isVerified && !codeIsForCurrentPhone && (
        <div className="flex flex-col items-start gap-xs">
          <Button
            variant="secondary"
            size="compact"
            disabled={!canSend || send.isPending}
            onClick={() => void sendCode().catch(() => undefined)}
          >
            {send.isPending ? t("phone.sending") : t("phone.send")}
          </Button>
          {send.isError && <p className="text-body-sm text-danger">{t("phone.sendFailed")}</p>}
        </div>
      )}

      {!isVerified && codeIsForCurrentPhone && sentTo && (
        <div className="flex flex-col gap-sm bg-neutral p-lg">
          <OtpInput
            label={t("phone.codeLabel")}
            description={t("phone.codeSentTo", { phone: maskPhone(sentTo.phone) })}
            value={code}
            onChange={setCode}
            onComplete={verify}
            errorMessage={confirmError || null}
            isDisabled={confirm.isPending}
          />
          <div className="flex flex-wrap items-center gap-md">
            <Button
              size="compact"
              variant="secondary"
              disabled={code.length < OTP_LENGTH || confirm.isPending}
              onClick={() => verify(code)}
            >
              {confirm.isPending ? t("phone.verifying") : t("phone.verify")}
            </Button>
            <ResendCodeButton
              waitSeconds={sentTo.waitSeconds}
              isPending={send.isPending}
              onResend={() => sendCode().catch(() => undefined)}
            />
          </div>
          {send.isError && <p className="text-body-sm text-danger">{t("phone.sendFailed")}</p>}
        </div>
      )}
    </div>
  );
}
