/** UI defaults, to be aligned with the eventual Identity upload contract. */
export const AVATAR_MAX_MEGABYTES = 5;
export const AVATAR_MAX_BYTES = AVATAR_MAX_MEGABYTES * 1024 * 1024;
export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Proposed FR01/FR02 paths; all requests go through the configured gateway. */
export const PROFILE_PATHS = {
    profile: "/api/v1/accounts/me/profile",
    avatar: "/api/v1/accounts/me/avatar",
    password: "/api/v1/accounts/me/password",
    verifications: "/api/v1/accounts/me/verifications",
    eligibility: "/api/v1/accounts/me/deletion-eligibility",
} as const;

/** Smallest organization logo side, in pixels: matches the "tối thiểu 400 x 400" asked at registration. */
export const LOGO_MIN_SIZE = 400;
