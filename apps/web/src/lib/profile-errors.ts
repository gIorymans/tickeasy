import type { ProfileCopy } from "@/components/profile/profile-copy";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { PROFILE_ERROR_CODES } from "@/types/profile";

/** Maps account failures to actionable copy without displaying gateway/internal messages. */
export function profileErrorMessage(error: unknown, copy: ProfileCopy): string {
    if (!isApiError(error)) return copy.actionError;
    switch (error.code) {
        case API_ERROR_CODES.otpInvalid:
            return copy.codeInvalid;
        case API_ERROR_CODES.otpExpired:
            return copy.codeExpired;
        case API_ERROR_CODES.otpAttemptsExceeded:
            return copy.codeLocked;
        case API_ERROR_CODES.emailTaken:
            return copy.emailTaken;
        case PROFILE_ERROR_CODES.sameEmail:
            return copy.sameEmail;
        case PROFILE_ERROR_CODES.currentPasswordInvalid:
            return copy.currentPasswordInvalid;
        case PROFILE_ERROR_CODES.deletionBlocked:
            return copy.deletionBlocked;
        default:
            return copy.actionError;
    }
}
