"use client";

import { useState } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { EmailOtpField } from "@/components/auth/email-otp-field";
import { ResendCode } from "@/components/auth/resend-code";
import { ProfileButton as Button } from "./profile-button";
import type { ProfileController } from "@/hooks/use-profile";
import { needsNewCode, toOtpFailure } from "@/lib/auth/otp-error";
import { profileErrorMessage } from "@/lib/profile-errors";
import type { ProfileChallenge } from "@/types/profile";
import type { ProfileCopy } from "./profile-copy";
import { ProfileFeedback } from "./profile-section";

/** Focus-trapped OTP sheet; closing never commits unverified contact drafts. */
export function ProfileVerificationDialog({
    challenge,
    controller,
    copy,
    onSuccess,
}: {
    challenge: ProfileChallenge;
    controller: ProfileController;
    copy: ProfileCopy;
    onSuccess: (purpose: ProfileChallenge["purpose"]) => void;
}) {
    const [code, setCode] = useState("");
    const [validation, setValidation] = useState<string | null>(null);
    const { confirm, send } = controller;
    const isDelete = challenge.purpose === "DELETE_ACCOUNT";
    const busy = confirm.isPending || send.isPending;
    const invalidated = needsNewCode(
        confirm.error ? toOtpFailure(confirm.error) : null,
    );
    const close = () => {
        if (!busy) {
            controller.setChallenge(null);
            confirm.reset();
            send.reset();
        }
    };
    const title = isDelete
        ? copy.deleteDialog
        : challenge.purpose === "PHONE"
          ? copy.phoneDialog
          : copy.emailDialog;
    return (
        <ModalOverlay
            isOpen
            isDismissable={!busy}
            isKeyboardDismissDisabled={busy}
            onOpenChange={(open) => {
                if (!open) close();
            }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 md:items-center md:p-xl"
        >
            <Modal className="max-h-[90dvh] w-full max-w-reading-max overflow-auto rounded-t-md bg-surface p-lg shadow-overlay outline-none md:rounded-md md:p-2xl">
                <Dialog className="outline-none">
                    <Heading slot="title" className="text-headline-md">
                        {title}
                    </Heading>
                    <form
                        className="mt-xl space-y-lg"
                        noValidate
                        onSubmit={async (event) => {
                            event.preventDefault();
                            if (busy) return;
                            if (!/^\d{6}$/.test(code)) {
                                setValidation(copy.codeIncomplete);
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
                        }}
                    >
                        {isDelete && (
                            <p className="text-body-sm text-danger">
                                {copy.deletionConsequence} {copy.deletionHint}
                            </p>
                        )}
                        <p className="break-words text-body-md">
                            {copy.codeSent}{" "}
                            <strong className="font-semibold">
                                {challenge.target}
                            </strong>
                            .
                        </p>
                        <p className="text-body-sm text-ink-subtle">
                            {copy.codeHint}
                        </p>
                        <EmailOtpField
                            label={copy.code}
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
                                (confirm.error
                                    ? profileErrorMessage(confirm.error, copy)
                                    : null)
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
                                    ? profileErrorMessage(send.error, copy)
                                    : null
                            }
                        />
                        <div className="flex flex-col gap-md sm:flex-row sm:flex-wrap sm:justify-end">
                            <Button
                                variant={isDelete ? "primary" : "secondary"}
                                disabled={busy}
                                onClick={close}
                            >
                                {copy.cancel}
                            </Button>
                            <Button
                                type="submit"
                                variant={isDelete ? "secondary" : "primary"}
                                className={
                                    isDelete
                                        ? "whitespace-normal border-danger text-danger"
                                        : ""
                                }
                                disabled={busy || invalidated}
                            >
                                {confirm.isPending
                                    ? isDelete
                                        ? copy.deleting
                                        : copy.verifying
                                    : isDelete
                                      ? copy.confirmDelete
                                      : copy.confirm}
                            </Button>
                        </div>
                    </form>
                </Dialog>
            </Modal>
        </ModalOverlay>
    );
}
