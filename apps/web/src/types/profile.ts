import type { AccountDto } from "./account";

/** Profile contract proposal until Identity publishes the FR01/FR02 gateway endpoints. */
export interface ProfileDto {
    account: AccountDto;
    preferred_language: "vi" | "en";
    phone_verified: boolean;
    has_password: boolean;
    linked_methods: ("EMAIL" | "GOOGLE")[];
}

export interface ProfileInput {
    display_name?: string | null;
    full_name?: string | null;
    phone?: string | null;
    preferred_language?: "vi" | "en";
}

export type VerificationPurpose = "PHONE" | "EMAIL" | "DELETE_ACCOUNT";

export interface ProfileChallenge {
    id: string;
    target: string;
    purpose: VerificationPurpose;
    resend_after_seconds: number;
    expires_in_seconds: number;
}

export interface DeletionEligibility {
    upcoming_valid_tickets: number;
    pending_refunds: number;
    is_organization_representative: boolean;
}

export interface IdentityDeletionEligibilityDto {
    eligible: boolean;
    reasons: { code: string; message: string }[];
}

export const PROFILE_ERROR_CODES = {
    currentPasswordInvalid: "IDENTITY_CURRENT_PASSWORD_INVALID",
    deletionBlocked: "ACCOUNT_DELETION_NOT_ELIGIBLE",
    avatarInvalid: "VALIDATION_ERROR",
    sameEmail: "IDENTITY_EMAIL_UNCHANGED",
    /** A new code was requested before `resend_after_seconds` passed. */
    resendTooSoon: "IDENTITY_OTP_RESEND_TOO_SOON",
} as const;
