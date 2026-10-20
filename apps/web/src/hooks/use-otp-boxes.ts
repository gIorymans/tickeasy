"use client";

import { useRef, type ChangeEvent, type ClipboardEvent, type FocusEvent, type KeyboardEvent } from "react";
import { OTP_LENGTH } from "@/config/auth";

function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

interface UseOtpBoxesOptions {
  /** Digits typed so far, at most `OTP_LENGTH`. */
  value: string;
  onChange: (value: string) => void;
  /** Called once all digits are present. */
  onComplete?: (code: string) => void;
}

/**
 * Behaviour of a one-box-per-digit verification code, without any styling: typing, deleting,
 * arrow keys, pasting the whole code into any box and the one-time-code autofill of iOS and
 * Android. The value is always a contiguous prefix of digits.
 * @returns the digit of each box and the props to spread on box `index`
 */
export function useOtpBoxes({ value, onChange, onComplete }: UseOtpBoxesOptions) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, index) => value[index] ?? "");

  const focusBox = (index: number) => {
    inputs.current[Math.min(Math.max(index, 0), OTP_LENGTH - 1)]?.focus();
  };

  // Writing past the first empty box starts at that box, so the value stays contiguous.
  const fillFrom = (index: number, incoming: string) => {
    const typed = onlyDigits(incoming);
    if (!typed) return;
    const start = Math.min(index, value.length);
    const code = (value.slice(0, start) + typed + value.slice(start + typed.length)).slice(
      0,
      OTP_LENGTH,
    );
    onChange(code);
    focusBox(start + typed.length);
    if (code.length === OTP_LENGTH) onComplete?.(code);
  };

  /** Clearing a box also clears the boxes after it. */
  const clearFrom = (index: number) => onChange(value.slice(0, index));

  const boxProps = (index: number) => ({
    ref: (element: HTMLInputElement | null) => {
      inputs.current[index] = element;
    },
    name: `otp-digit-${index + 1}`,
    type: "text" as const,
    inputMode: "numeric" as const,
    pattern: "[0-9]*",
    autoComplete: index === 0 ? "one-time-code" : "off",
    value: digits[index],
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      // Focus selects the box, so a key press replaces its digit; autofill brings every digit.
      if (event.target.value === "") clearFrom(index);
      else fillFrom(index, event.target.value);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Backspace" && event.currentTarget.readOnly) return;
      if (event.key === "Backspace" && !digits[index] && index > 0) {
        event.preventDefault();
        clearFrom(index - 1);
        focusBox(index - 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        focusBox(index - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        focusBox(index + 1);
      }
    },
    onPaste: (event: ClipboardEvent<HTMLInputElement>) => {
      event.preventDefault();
      if (event.currentTarget.readOnly) return;
      const pasted = onlyDigits(event.clipboardData.getData("text"));
      // A full code always fills from the first box, wherever it was pasted.
      fillFrom(pasted.length >= OTP_LENGTH ? 0 : index, pasted);
    },
    onFocus: (event: FocusEvent<HTMLInputElement>) => event.target.select(),
  });

  return { digits, boxProps };
}
