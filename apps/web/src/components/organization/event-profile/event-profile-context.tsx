"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { OrgEvent } from "@/types/organization";

const EventProfileContext = createContext<OrgEvent | null>(null);

/** Shares the loaded event with the header and every tab of its profile. */
export function EventProfileProvider({ event, children }: { event: OrgEvent; children: ReactNode }) {
  return <EventProfileContext.Provider value={event}>{children}</EventProfileContext.Provider>;
}

/**
 * Event of the profile being viewed.
 * @throws Error when used outside an event profile, which is a programming error
 */
export function useProfileEvent(): OrgEvent {
  const event = useContext(EventProfileContext);
  if (!event) throw new Error("useProfileEvent must be used inside EventProfileProvider");
  return event;
}
