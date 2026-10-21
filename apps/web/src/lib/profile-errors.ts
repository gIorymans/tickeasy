import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { PROFILE_ERROR_CODES } from "@/types/profile";

/** Keys of the `Profile` messages that explain a refused profile or security change. */
export type ProfileErrorKey =
    | "email.taken"
    | "email.same"
    | "password.currentInvalid"
    | "deletion.blocked"
    | "personal.avatarInvalid"
    | "otp.errors.resendTooSoon";

/**
 * Maps a gateway rejection of a profile change to the message that says how to fix it. Code
 * failures (wrong, expired, locked) are handled by `toOtpFailure`.
 * @returns the message key, or null for any other failure (network, unknown code)
 */
export function toProfileErrorKey(error: unknown): ProfileErrorKey | null {
    if (!isApiError(error)) return null;
    switch (error.code) {
        case API_ERROR_CODES.emailTaken:
            return "email.taken";
        case PROFILE_ERROR_CODES.sameEmail:
            return "email.same";
        case PROFILE_ERROR_CODES.currentPasswordInvalid:
            return "password.currentInvalid";
        case PROFILE_ERROR_CODES.deletionBlocked:
            return "deletion.blocked";
        case PROFILE_ERROR_CODES.avatarInvalid:
            return "personal.avatarInvalid";
        case PROFILE_ERROR_CODES.resendTooSoon:
            return "otp.errors.resendTooSoon";
        default:
            return null;
    }
}

/** True when the gateway refused the deletion because an obligation appeared after the check. */
export function isDeletionBlocked(error: unknown): boolean {
    return isApiError(error) && error.code === PROFILE_ERROR_CODES.deletionBlocked;
}
