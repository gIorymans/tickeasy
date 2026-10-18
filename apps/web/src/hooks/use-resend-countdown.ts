"use client";

import { useCallback, useEffect, useState } from "react";

const TICK_MS = 1_000;

/**
 * Seconds left before a verification code may be sent again. Counts from a deadline rather than
 * decrementing, so a throttled background tab still shows the right value when it wakes up.
 * @param durationSeconds wait after each send, starting from the first render (code just sent)
 * @returns seconds left and `restart` to call after sending a new code
 */
export function useResendCountdown(durationSeconds: number) {
  const [deadline, setDeadline] = useState(() => Date.now() + durationSeconds * 1_000);
  const [now, setNow] = useState(() => Date.now());
  const secondsLeft = Math.max(Math.ceil((deadline - now) / 1_000), 0);

  useEffect(() => {
    if (secondsLeft === 0) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const restart = useCallback(() => {
    const current = Date.now();
    setNow(current);
    setDeadline(current + durationSeconds * 1_000);
  }, [durationSeconds]);

  return { secondsLeft, restart };
}
