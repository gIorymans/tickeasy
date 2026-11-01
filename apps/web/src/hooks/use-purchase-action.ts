"use client";

import { useTransition } from "react";
import { useEventPurchase } from "@/components/event-detail/event-purchase-context";
import { bookingTicketsPath, eventSessionPath, waitingRoomPath } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { buildLoginPath } from "@/lib/auth/return-url";
import type { PurchaseBlock, SessionOption } from "@/lib/events/event-detail-state";
import { useSession } from "./use-session";

/** Why the "Chọn vé" button is disabled right now. */
export type PurchaseDisabledReason =
  | PurchaseBlock
  | { reason: "chooseSession" }
  | { reason: "checkingSession" };

export interface PurchaseAction {
  /** The selected session when it can still be booked. */
  selectedSession: SessionOption | null;
  disabledReason: PurchaseDisabledReason | null;
  isGuest: boolean;
  isWaitingRoomEnabled: boolean;
  isNavigating: boolean;
  /** Continues to sign-in (guest), the waiting room or booking step 1. */
  start: () => void;
}

/**
 * State and handler of the "Chọn vé" action shared by the desktop column and the phone bar.
 * Guests go through sign-in with a `returnUrl` back to the same session (no guest checkout,
 * account-authorization rule); signed-in buyers enter the waiting room when the event uses it.
 */
export function usePurchaseAction(): PurchaseAction {
  const { slug, sessions, purchaseBlock, selectedSessionId, isWaitingRoomEnabled } =
    useEventPurchase();
  const session = useSession();
  const router = useRouter();
  const [isNavigating, startTransition] = useTransition();

  const selectedSession =
    sessions.find((item) => item.id === selectedSessionId && item.isSelectable) ?? null;

  let disabledReason: PurchaseDisabledReason | null = null;
  if (purchaseBlock) disabledReason = purchaseBlock;
  else if (!selectedSession) disabledReason = { reason: "chooseSession" };
  else if (session.status === "loading") disabledReason = { reason: "checkingSession" };

  const isGuest = session.status === "guest";

  const start = () => {
    if (disabledReason || !selectedSession || isNavigating) return;
    const target = isGuest
      ? buildLoginPath(eventSessionPath(slug, selectedSession.id))
      : isWaitingRoomEnabled
        ? waitingRoomPath(selectedSession.id, slug)
        : bookingTicketsPath(selectedSession.id);
    startTransition(() => router.push(target));
  };

  return { selectedSession, disabledReason, isGuest, isWaitingRoomEnabled, isNavigating, start };
}
