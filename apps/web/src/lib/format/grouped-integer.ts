/** Digits of a typed or pasted amount; grouping separators, spaces and currency signs are dropped. */
export function integerDigits(text: string): string {
  return text.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
}

/** Thousands grouping on the digit string itself, so long entries keep every digit. */
export function groupDigits(digits: string, separator: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/** Caret position in the grouped text that has `count` digits before it. */
export function caretAfterDigits(grouped: string, count: number): number {
  let position = 0;
  for (let seen = 0; position < grouped.length && seen < count; position += 1) if (/\d/.test(grouped[position])) seen += 1;
  return position;
}
