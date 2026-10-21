"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { importQrKey, qrStepAt, qrStepStart, signQrPayload } from "@/lib/tickets/dynamic-qr";
import type { ActiveQrKey } from "@/lib/tickets/ticket-detail";

/** Often enough that the code and the countdown change on time even when a tick is late. */
const TICK_MS = 250;

function subscribeTicks(onTick: () => void): () => void {
  const timer = window.setInterval(onTick, TICK_MS);
  return () => window.clearInterval(timer);
}

export interface DynamicQr {
  /** Text of the current code, or null until the first one is signed. */
  payload: string | null;
  /** Current step on the gateway clock; null during server rendering. */
  step: number | null;
  /** Whole seconds until the code changes, 1 to `stepSeconds`. */
  secondsLeft: number | null;
  /** Signing failed (e.g. Web Crypto unavailable); no code can be shown. */
  isFailed: boolean;
}

interface SignedCodes {
  /** Key and ticket the codes were signed for, so a new key never shows an old code. */
  source: string;
  byStep: ReadonlyMap<number, string>;
}

/**
 * Signs the dynamic QR code of a ticket on the device every step (dynamic-qr-flow.md 1.2), on the
 * gateway clock. The next step is signed ahead, so the code changes the instant the step does,
 * with no blank frame in between (DESIGN.md Motion). Nothing here logs the key.
 */
export function useDynamicQr(ticketId: string, key: ActiveQrKey): DynamicQr {
  const { qrKey, stepSeconds, clockOffsetMs } = key;
  const source = `${ticketId}:${qrKey}`;

  const getStep = useCallback(
    () => qrStepAt(Date.now() + clockOffsetMs, stepSeconds),
    [clockOffsetMs, stepSeconds],
  );
  const step = useSyncExternalStore(subscribeTicks, getStep, () => null);
  const getSecondsLeft = useCallback(() => {
    const gatewayNow = Date.now() + clockOffsetMs;
    const nextStart = qrStepStart(qrStepAt(gatewayNow, stepSeconds) + 1, stepSeconds);
    return Math.max(1, Math.ceil((nextStart - gatewayNow) / 1_000));
  }, [clockOffsetMs, stepSeconds]);
  const secondsLeft = useSyncExternalStore(subscribeTicks, getSecondsLeft, () => null);

  const [signed, setSigned] = useState<SignedCodes>({ source, byStep: new Map() });
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const keyRef = useRef<{ source: string; key: Promise<CryptoKey> } | null>(null);

  useEffect(() => {
    if (step === null) return;
    if (keyRef.current?.source !== source) keyRef.current = { source, key: importQrKey(qrKey) };
    const cryptoKey = keyRef.current.key;
    let isCurrent = true;

    const steps = [step, step + 1];
    Promise.all(steps.map(async (item) => [item, await signQrPayload(await cryptoKey, ticketId, item)] as const))
      .then((codes) => {
        if (!isCurrent) return;
        // Only the current and next step are kept: older codes are no longer accepted.
        setSigned((previous) => {
          const byStep = new Map(previous.source === source ? previous.byStep : []);
          for (const [item, payload] of codes) byStep.set(item, payload);
          for (const item of byStep.keys()) if (item < step) byStep.delete(item);
          return { source, byStep };
        });
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        // Web Crypto errors never include the key material.
        console.error("The QR code could not be signed on this device", error instanceof Error ? error.name : "unknown");
        setFailedSource(source);
      });
    return () => {
      isCurrent = false;
    };
  }, [qrKey, source, step, ticketId]);

  const codes = signed.source === source ? signed.byStep : null;
  return {
    payload: step === null ? null : (codes?.get(step) ?? null),
    step,
    secondsLeft,
    isFailed: failedSource === source,
  };
}
