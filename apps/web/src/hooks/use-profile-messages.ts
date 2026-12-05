"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { AVATAR_MAX_MEGABYTES } from "@/config/profile";
import { toOtpFailure } from "@/lib/auth/otp-error";
import { toProfileErrorKey } from "@/lib/profile-errors";

/**
 * Translates refused profile changes into what happened and how to fix it, never showing the
 * gateway's own message.
 */
export function useProfileErrorMessages() {
    const t = useTranslations("Profile");
    const apiMessage = useApiErrorMessage();

    /** Saving names, avatar or password, or sending a code; `fallback` covers network failures. */
    const actionError = useCallback(
        (error: unknown, fallback: "saveFailed" | "sendFailed"): string => {
            const key = toProfileErrorKey(error);
            if (key === "personal.avatarInvalid") return t(key, { size: AVATAR_MAX_MEGABYTES });
            return key ? t(key) : (apiMessage(error) ?? t(fallback));
        },
        [t, apiMessage],
    );

    /** Confirming a code: wrong (with attempts left), expired, locked, or a profile rejection. */
    const codeError = useCallback(
        (error: unknown): string => {
            const failure = toOtpFailure(error);
            if (failure.kind === "invalid") {
                return failure.remainingAttempts === null
                    ? t("otp.errors.invalid")
                    : t("otp.errors.invalidWithAttempts", { count: failure.remainingAttempts });
            }
            if (failure.kind !== "failed") return t(`otp.errors.${failure.kind}`);
            const key = toProfileErrorKey(error);
            if (key === "personal.avatarInvalid") return t("otp.errors.failed");
            return key ? t(key) : (apiMessage(error) ?? t("otp.errors.failed"));
        },
        [t, apiMessage],
    );

    return { actionError, codeError };
}
