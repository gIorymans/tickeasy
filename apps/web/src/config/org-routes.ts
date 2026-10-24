/** Organization workspace paths (without locale prefix). */
export const ORG_ROUTES = {
  root: "/org",
  events: "/org/events",
  seatMaps: "/org/seat-maps",
  members: "/org/members",
  settlements: "/org/settlements",
  profile: "/org/profile",
  /** Prefix of the event creator; see `orgEventEditorPath`. */
  eventEditor: "/org/event-editor",
} as const;

/** Standalone statement route, also linked from the organization settlement ledger. */
export function orgSettlementPath(settlementId: string): string {
  return `${ORG_ROUTES.settlements}/${encodeURIComponent(settlementId)}`;
}

/** Tabs of one event profile, in display order (ORGANIZATION_DESIGN.md Layout). */
export const EVENT_TAB_KEYS = [
  "overview",
  "info",
  "sessions",
  "ticketClasses",
  "promotions",
  "attendees",
  "notifications",
  "staff",
  "settlement",
] as const;

export type EventTabKey = (typeof EVENT_TAB_KEYS)[number];

const EVENT_TAB_SEGMENTS: Record<EventTabKey, string> = {
  overview: "",
  info: "info",
  sessions: "sessions",
  ticketClasses: "ticket-classes",
  promotions: "promotions",
  attendees: "attendees",
  notifications: "notifications",
  staff: "staff",
  settlement: "settlement",
};

/**
 * Path of one tab of an event profile.
 * @param eventId catalog `events` id
 * @param tab tab key; the overview tab is the profile root
 */
export function orgEventPath(eventId: string, tab: EventTabKey = "overview"): string {
  const base = `${ORG_ROUTES.events}/${encodeURIComponent(eventId)}`;
  const segment = EVENT_TAB_SEGMENTS[tab];
  return segment ? `${base}/${segment}` : base;
}

/**
 * Tab shown for a locale-free pathname inside an event profile.
 * @returns the tab key, or null when the path is not an event profile tab
 */
export function eventTabFromPath(pathname: string, eventId: string): EventTabKey | null {
  const base = orgEventPath(eventId);
  if (pathname === base) return "overview";
  const segment = pathname.startsWith(`${base}/`) ? pathname.slice(base.length + 1) : null;
  if (segment === null) return null;
  const entry = Object.entries(EVENT_TAB_SEGMENTS).find(([, value]) => value === segment || (value === "promotions" && segment.startsWith("promotions/")));
  return entry ? (entry[0] as EventTabKey) : null;
}

/**
 * Event creator for a draft or rejected event (TASK 04 to 08), target of "Gửi duyệt"
 * and "Sửa và gửi lại".
 * @param eventId catalog `events` id
 */
export function orgEventEditorPath(eventId: string): string {
  return `${ORG_ROUTES.eventEditor}/${encodeURIComponent(eventId)}`;
}
