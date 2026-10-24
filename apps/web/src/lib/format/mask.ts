/**
 * Masks a phone like attendee lists do (FR32): 0901234567 becomes 090****567. Numbers too short to
 * hide anything stay as they are.
 */
export function maskPhone(phone: string): string {
  return phone.length < 7 ? phone : `${phone.slice(0, 3)}****${phone.slice(-3)}`;
}
