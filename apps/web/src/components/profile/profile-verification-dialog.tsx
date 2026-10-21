"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { EmailOtpField } from "@/components/auth/email-otp-field";
import { ResendCode } from "@/components/auth/resend-code";
import { OTP_LENGTH } from "@/config/auth";
import type { ProfileController } from "@/hooks/use-profile";
import { useProfileErrorMessages } from "@/hooks/use-profile-messages";
import { needsNewCode, toOtpFailure } from "@/lib/auth/otp-error";
import type { ProfileChallenge } from "@/types/profile";
import { ProfileButton as Button } from "./profile-button";
import { ProfileFeedback } from "./profile-section";

const CODE_PATTERN = new RegExp(`^\\d{${OTP_LENGTH}}$`);

/**
 * Focus-trapped code sheet (bottom sheet on phones, centred from 768px). Closing never commits an
 * unverified contact draft. For deletion the yellow button keeps the account, the safe choice, as
 * in the other buyer confirmations.
 */
export function ProfileVerificationDialog({
    challenge,
    controller,
    onSuccess,
}: {
    challenge: ProfileChallenge;
    controller: ProfileController;
    onSuccess: (purpose: ProfileChallenge["purpose"]) => void;
}) {
    const t = useTranslations("Profile");
    const { actionError, codeError } = useProfileErrorMessages();
    const [code, setCode] = useState("");
    const [validation, setValidation] = useState<string | null>(null);
    const { confirm, send } = controller;
    const isDelete = challenge.purpose === "DELETE_ACCOUNT";
    const busy = confirm.isPending || send.isPending;
    const invalidated = needsNewCode(
        confirm.error ? toOtpFailure(confirm.error) : null,
    );
    const close = () => {
        if (busy) return;
        controller.setChallenge(null);
        confirm.reset();
        send.reset();
    };
    const title = isDelete
        ? t("deletion.dialogTitle")
        : challenge.purpose === "PHONE"
          ? t("phone.dialogTitle")
          : t("email.dialogTitle");
    const submitLabel = confirm.isPending
        ? isDelete
            ? t("deletion.deleting")
            : t("otp.submitting")
        : isDelete
          ? t("deletion.confirm")
          : t("otp.submit");

    async function submit() {
        if (busy) return;
        if (!CODE_PATTERN.test(code)) {
            setValidation(t("otp.errors.incomplete", { length: OTP_LENGTH }));
            return;
        }
        try {
            await confirm.mutateAsync(code);
            onSuccess(challenge.purpose);
            controller.setChallenge(null);
            confirm.reset();
            send.reset();
        } catch {
            /* The mutation's error is rendered inline. */
        }
    }

    return (
        <ModalOverlay
            isOpen
            isDismissable={!busy}
            isKeyboardDismissDisabled={busy}
            onOpenChange={(open) => {
                if (!open) close();
            }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 data-[entering]:animate-overlay-in data-[exiting]:animate-overlay-out md:items-center md:p-xl"
        >
            <Modal className="flex max-h-[90dvh] w-full max-w-reading-max flex-col rounded-t-md bg-surface shadow-overlay outline-none data-[entering]:animate-sheet-in data-[exiting]:animate-sheet-out md:rounded-md md:data-[entering]:animate-none md:data-[exiting]:animate-none">
                <Dialog
                    role={isDelete ? "alertdialog" : "dialog"}
                    className="flex min-h-0 flex-1 flex-col outline-none"
                >
                    <form
                        noValidate
                        className="flex min-h-0 flex-1 flex-col"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void submit();
                        }}
                    >
                        <div className="flex min-h-0 flex-1 flex-col gap-lg overflow-y-auto p-xl">
                            <Heading slot="title" className="text-headline-sm">
                                {title}
                            </Heading>
                            {isDelete && (
                                <p className="text-body-sm text-danger">
                                    {t("deletion.dialogWarning")}
                                </p>
                            )}
                            <div className="space-y-xs">
                                <p className="break-words text-body-md">
                                    {t.rich("otp.sentTo", {
                                        length: OTP_LENGTH,
                                        target: challenge.target,
                                        minutes: Math.max(
                                            1,
                                            Math.ceil(challenge.expires_in_seconds / 60),
                                        ),
                                        strong: (chunks) => (
                                            <strong className="font-semibold">{chunks}</strong>
                                        ),
                                    })}
                                </p>
                                <p className="text-body-sm text-ink-subtle">
                                    {t("otp.doNotShare")}
                                </p>
                            </div>
                            <EmailOtpField
                                label={t("otp.label")}
                                value={code}
                                onChange={(value) => {
                                    setCode(value);
                                    setValidation(null);
                                    if (!invalidated) confirm.reset();
                                }}
                                isReadOnly={busy}
                                isDisabled={invalidated}
                                errorMessage={
                                    validation ||
                                    (confirm.error ? codeError(confirm.error) : null)
                                }
                            />
                            <ResendCode
                                key={challenge.id}
                                waitSeconds={challenge.resend_after_seconds}
                                isPending={busy}
                                onResend={() => {
                                    confirm.reset();
                                    send.mutate({
                                        purpose: challenge.purpose,
                                        target: challenge.target,
                                        previousId: challenge.id,
                                    });
                                }}
                            />
                            <ProfileFeedback
                                error={
                                    send.error
                                        ? actionError(send.error, "sendFailed")
                                        : null
                                }
                            />
                        </div>
                        <div className="flex flex-col gap-md border-t border-border p-lg pb-[calc(var(--spacing-lg)+env(safe-area-inset-bottom))] md:flex-row-reverse md:justify-start md:pb-lg">
                            {isDelete ? (
                                <>
                                    <Button disabled={busy} onClick={close}>
                                        {t("deletion.keep")}
                                    </Button>
                                    <Button
                                        type="submit"
                                        variant="secondary"
                                        disabled={busy || invalidated}
                                    >
                                        {submitLabel}
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Button type="submit" disabled={busy || invalidated}>
                                        {submitLabel}
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        disabled={busy}
                                        onClick={close}
                                    >
                                        {t("cancel")}
                                    </Button>
                                </>
                            )}
                        </div>
                    </form>
                </Dialog>
            </Modal>
        </ModalOverlay>
    );
}
