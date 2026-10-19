/**
 * Compares two names the way a bank prints them: no accents, upper case, single spaces.
 * "Công ty TNHH Ánh Dương" matches "CONG TY TNHH ANH DUONG".
 */
export function namesMatch(first: string, second: string): boolean {
  return normalizeName(first) === normalizeName(second);
}

function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "D")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}
