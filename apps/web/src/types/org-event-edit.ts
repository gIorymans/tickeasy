import type { EventDraftValues } from "@/lib/organization/event-draft";

export type EventEditSection = "info" | "sessions" | "ticketClasses";

/** Authorized catalog editor plus per-performance inventory from the Gateway. */
export interface OrgEventEditData {
  values: EventDraftValues;
  inventory: { sessionId: string; ticketClassId: string; sold: number }[];
  seatMapLocked: boolean;
  /** The change request waiting for review, which blocks sending another one. */
  pendingChange: { status: "PENDING" | "IN_REVIEW"; reason: string; submittedAt: string } | null;
}

export interface EventEditChange {
  field: "name" | "venue" | "startsAt" | "endsAt" | "price" | "totalQuantity" | "newClass";
  label: string;
  before: string | number | null;
  after: string | number | null;
}
