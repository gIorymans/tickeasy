/**
 * Limits of the account forms. The project documents do not fix these values yet
 * (docs/02-business/account-authorization-business.md section 2.1 only requires email OTP), so
 * they are the defaults chosen for the UI and must follow the Identity service once it defines them.
 */

/** Digits of every verification code (email and SMS). */
export const OTP_LENGTH = 6;

/** Password policy checked before submitting: length range, at least one letter and one digit. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;

/** `accounts.full_name` is a varchar; the form keeps it to a readable length. */
export const FULL_NAME_MAX_LENGTH = 100;

/** RFC 5321 limit of an email address. */
export const EMAIL_MAX_LENGTH = 254;
