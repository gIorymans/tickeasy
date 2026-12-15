"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { EVENT_SESSION_PARAM } from "@/config/routes";
import { useRefreshAt } from "@/hooks/use-refresh-at";
import { preQueueOpensAt, type PurchaseBlock, type SessionOption } from "@/lib/events/event-detail-state";

interface EventPurchaseValue {
  slug: string;
  sessions: SessionOption[];
  purchaseBlock: PurchaseBlock | null;
  /** Lowest price payable now, VND integer. */
  fromPrice: number;
  isWaitingRoomEnabled: boolean;
  selectedSessionId: string | null;
  selectSession: (sessionId: string) => void;
}

const EventPurchaseContext = createContext<EventPurchaseValue | null>(null);

interface EventPurchaseProviderProps {
  slug: string;
  sessions: SessionOption[];
  purchaseBlock: PurchaseBlock | null;
  fromPrice: number;
  isWaitingRoomEnabled: boolean;
  initialSessionId: string | null;
  children: ReactNode;
}

/**
 * Shares the selected session between the schedule and the purchase column or bar.
 * The selection is mirrored to `?session=` so a sign-in round trip comes back to it.
 */
export function EventPurchaseProvider({
  slug,
  sessions,
  purchaseBlock,
  fromPrice,
  isWaitingRoomEnabled,
  initialSessionId,
  children,
}: EventPurchaseProviderProps) {
  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId);

  // Re-render on the server when the button unlocks, without a manual reload: at the sale start,
  // or when an event with its own waiting room starts its pre-sale draw.
  let unlocksAt: string | null = null;
  if (purchaseBlock?.reason === "NOT_OPEN") {
    unlocksAt = isWaitingRoomEnabled ? preQueueOpensAt(purchaseBlock.opensAt) : purchaseBlock.opensAt;
  }
  useRefreshAt(unlocksAt);

  const selectSession = useCallback((sessionId: string) => {
    setSelectedSessionId(sessionId);
    const url = new URL(window.location.href);
    url.searchParams.set(EVENT_SESSION_PARAM, sessionId);
    window.history.replaceState(null, "", url);
  }, []);

  const value = useMemo(
    () => ({
      slug,
      sessions,
      purchaseBlock,
      fromPrice,
      isWaitingRoomEnabled,
      selectedSessionId,
      selectSession,
    }),
    [slug, sessions, purchaseBlock, fromPrice, isWaitingRoomEnabled, selectedSessionId, selectSession],
  );

  return <EventPurchaseContext value={value}>{children}</EventPurchaseContext>;
}

/** Reads the purchase state; only valid below `EventPurchaseProvider`. */
export function useEventPurchase(): EventPurchaseValue {
  const value = useContext(EventPurchaseContext);
  if (!value) throw new Error("useEventPurchase must be used inside EventPurchaseProvider");
  return value;
}
