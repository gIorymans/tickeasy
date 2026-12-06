"use client";

import { useTransition } from "react";
import { useEventPurchase } from "@/components/event-detail/event-purchase-context";
import { bookingTicketsPath, eventSessionPath, waitingRoomPath } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import { buildLoginPath } from "@/lib/auth/return-url";
import type { PurchaseBlock, SessionOption } from "@/lib/events/event-detail-state";
import { tryInstantAdmission } from "@/lib/waiting-room/instant-admission";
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
 * Joins the queue before leaving the event page, so a buyer the gateway admits at once goes
 * straight to step 1 with the queue pass and never sees the waiting room. A buyer who has to wait,
 * or a failed join, opens the waiting room, which resumes the stored entry or shows the failure.
 */
async function waitingRoomTarget(sessionId: string, slug: string): Promise<string> {
  return (await tryInstantAdmission(sessionId)) ? bookingTicketsPath(sessionId) : waitingRoomPath(sessionId, slug);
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
    if (isGuest || !isWaitingRoomEnabled) {
      const target = isGuest
        ? buildLoginPath(eventSessionPath(slug, selectedSession.id))
        : bookingTicketsPath(selectedSession.id);
      startTransition(() => router.push(target));
      return;
    }
    startTransition(async () => {
      const target = await waitingRoomTarget(selectedSession.id, slug);
      startTransition(() => router.push(target));
    });
  };

  return { selectedSession, disabledReason, isGuest, isWaitingRoomEnabled, isNavigating, start };
}
