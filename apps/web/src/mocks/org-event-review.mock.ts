import type { EventDraftValues } from "@/lib/organization/event-draft";
import { emptyEventDraft } from "@/lib/organization/event-draft";
import type { OrgEventDto } from "@/types/organization";
import { CITIES } from "./catalog.mock";

interface ReviewRecord { event: OrgEventDto; values: EventDraftValues | null; deleted: boolean; assigned: boolean; submittedAt: string | null; changeValues?: EventDraftValues }
const STORAGE_KEY = "tickeasy-org-event-reviews-v1";

/** Browser-only mock mutations survive navigation and refresh, like the draft adapter. */
export function readReviewRecords(): Record<string, ReviewRecord> {
  const raw = typeof window === "undefined" ? null : localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) as Record<string, ReviewRecord> : {};
}

/** Store one mock lifecycle transition atomically; storage errors remain visible to the caller. */
export function writeReviewRecord(event: OrgEventDto, values: EventDraftValues | null, deleted = false, assignCreator = false, changeValues?: EventDraftValues) {
  const records = readReviewRecords();
  records[event.id] = { event, values, deleted, assigned: records[event.id]?.assigned ?? assignCreator, submittedAt: event.status === "PENDING_APPROVAL" ? new Date().toISOString() : null, changeValues: changeValues ?? records[event.id]?.changeValues };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

/** Existing fixtures contain only a projection: leave unknown fields empty for explicit completion. */
export function draftFromOrgEvent(event: OrgEventDto): EventDraftValues {
  const saved = readReviewRecords()[event.id]?.values;
  if (saved) return saved;
  const value = emptyEventDraft();
  value.name = event.name;
  value.venue.name = event.venue.name;
  value.venue.cityCode = event.venue.city.code;
  value.venue.cityName = event.venue.city.name;
  value.sessions = event.sessions.map((session) => ({ id: session.id, startsAt: session.starts_at, endsAt: null, checkinOpensAt: null, checkinClosesAt: null }));
  return value;
}

/** Catalog-shaped pending event, with no locked fees before the first approval. */
export function pendingEvent(id: string, value: EventDraftValues): OrgEventDto {
  return {
    id, slug: id, name: value.name, venue: { name: value.venue.name, city: Object.values(CITIES).find((city) => city.code === value.venue.cityCode) ?? { code: value.venue.cityCode, name: value.venue.cityName } },
    status: "PENDING_APPROVAL", is_sale_paused: false, paused_by_name: null, paused_at: null,
    sessions: value.sessions.map((session) => ({ id: session.id, starts_at: session.startsAt!, status: "SCHEDULED" })),
    fee_rate_bp: null, fee_locked_at: null, rejection_note: null, change_request: null, has_settlement: false,
  };
}
