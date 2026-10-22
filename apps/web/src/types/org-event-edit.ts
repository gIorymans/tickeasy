import type { EventDraftValues } from "@/lib/organization/event-draft";

export type EventEditSection = "info" | "sessions" | "ticketClasses";

/** Authorized catalog editor plus per-performance inventory from the Gateway. */
export interface OrgEventEditData {
  values: EventDraftValues;
  inventory: { sessionId: string; ticketClassId: string; sold: number }[];
  seatMapLocked: boolean;
  maxRefundRateBp: number;
}

export interface EventEditChange {
  field: "name" | "venue" | "startsAt" | "endsAt" | "price" | "totalQuantity" | "newClass" | "refundPolicy";
  label: string;
  before: string | number | null;
  after: string | number | null;
}
