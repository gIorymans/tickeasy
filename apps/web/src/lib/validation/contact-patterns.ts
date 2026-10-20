// Formats of contact and identity fields shared by every form (sign-up, organizer registration,
// ticket recipient), so each field is checked the same way everywhere.

/** Email address: something before and after a single `@`, with a dot in the domain. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Vietnamese phone number in national format: 10 digits starting with 0. */
export const PHONE_PATTERN = /^0\d{9}$/;

/** Digits of a citizen identity card (CCCD) number. */
export const ID_CARD_NUMBER_LENGTH = 12;

/** Citizen identity card (CCCD) number: 12 digits. */
export const ID_CARD_NUMBER_PATTERN = new RegExp(`^\\d{${ID_CARD_NUMBER_LENGTH}}$`);

/** Spaces, dots and dashes buyers type to group the digits of a phone number. */
const PHONE_SEPARATORS = /[\s.-]/g;

/**
 * Phone number without the separators buyers type to group digits ("0901 234 567").
 * @param value phone as typed
 */
export function normalizePhone(value: string): string {
  return value.replace(PHONE_SEPARATORS, "");
}
