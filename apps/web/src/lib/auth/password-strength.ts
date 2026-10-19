import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/config/auth";

/** Advisory strength shown while typing a new password; the policy itself is in the form schema. */
export type PasswordStrength = "weak" | "fair" | "strong";

const CHARACTER_CLASSES = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u];
const LONG_PASSWORD_LENGTH = 12;
const PASSPHRASE_LENGTH = 16;

/**
 * Rates a password by length and variety of characters (lower case, upper case, digit, symbol).
 * A password that fails the minimum length is always weak.
 * @param password the raw password
 */
export function ratePasswordStrength(password: string): PasswordStrength {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) return "weak";
  const classes = CHARACTER_CLASSES.filter((pattern) => pattern.test(password)).length;
  if (password.length >= PASSPHRASE_LENGTH && classes >= 2) return "strong";
  if (password.length >= LONG_PASSWORD_LENGTH && classes >= 3) return "strong";
  if (classes >= 3 || (password.length >= LONG_PASSWORD_LENGTH && classes >= 2)) return "fair";
  return "weak";
}
