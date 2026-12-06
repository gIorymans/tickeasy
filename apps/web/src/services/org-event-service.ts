import { API_PATHS } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { API_ERROR_CODES, ApiError, isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import { emptyEventDraft, type EventDraftValues } from "@/lib/organization/event-draft";
import type { DraftSession } from "@/lib/organization/event-sessions";
import { fetchCategories, fetchCities } from "@/services/catalog-service";
import { fetchEventPolicyValues } from "@/services/event-policy-service";
import { fetchOrgEventTicketing, type CustomZoneDto } from "@/services/org-event-ticketing-service";
import type { CityDto, LocalizedTextDto } from "@/types/catalog";
import { toEditableText, toTextBody, type ContentLocale } from "@/lib/i18n/localized-text";
import type { OrgEventDto, OrgEventListItemDto, OrgEventStatusDto, OrgSessionStatus } from "@/types/organization";

/** Largest page the catalog accepts (`PageRequest.MAX_SIZE`). */
const LEDGER_PAGE_SIZE = 100;
const JSON_HEADERS = { "Content-Type": "application/json" };

/** Gateway payload of `EventResponse`. */
interface EventDto {
  id: string;
  categoryId: string | null;
  slug: string;
  name: LocalizedTextDto;
  contentLocale: ContentLocale | null;
  venue: { name: LocalizedTextDto; city: CityDto; address: LocalizedTextDto; location: { coordinates: number[] } | null; maxCapacity: number | null };
  description: LocalizedTextDto | null;
  bannerUrl: string | null;
  seatMapTemplateId: string | null;
  customZones: CustomZoneDto[];
  rules: LocalizedTextDto | null;
  faqs: { question: LocalizedTextDto; answer: LocalizedTextDto }[];
  status: OrgEventStatusDto;
  salePaused: boolean;
  saleStartAt: string | null;
  saleEndAt: string | null;
  rejectionNote: string | null;
  contentRemoval: { removedFields: string[]; reason: string; removedAt: string } | null;
}

/** Gateway payload of `EventSessionResponse`. */
interface EventSessionDto {
  id: string;
  startsAt: string;
  endsAt: string;
  checkinOpensAt: string;
  checkinClosesAt: string;
  status: OrgSessionStatus;
}

/** Gateway payload of `EventSummaryResponse`. */
interface EventSummaryDto {
  id: string;
  slug: string;
  name: LocalizedTextDto;
  bannerUrl: string | null;
  status: OrgEventStatusDto;
  salePaused: boolean;
  categoryId: string | null;
  venue: { name: LocalizedTextDto; city: CityDto };
  sessions: { id: string; startsAt: string; status: OrgSessionStatus }[];
}

interface EventPageDto { content: EventSummaryDto[]; totalPages: number }

const eventPath = (eventId: string) => `${API_PATHS.orgEvents}/${encodeURIComponent(eventId)}`;

/** Fields the catalog does not expose to the workspace yet stay empty rather than invented. */
function toWorkspaceFields(status: OrgEventStatusDto, salePaused: boolean, sessions: EventSummaryDto["sessions"], rejectionNote: string | null) {
  return {
    status, is_sale_paused: salePaused,
    sessions: sessions.map((session) => ({ id: session.id, starts_at: session.startsAt, status: session.status })),
    paused_by_name: null, paused_at: null, fee_rate_bp: null, fee_locked_at: null,
    rejection_note: rejectionNote, change_request: null, has_settlement: false, content_removal: null,
  };
}

function toEventDto(event: EventDto, sessions: EventSessionDto[]): OrgEventDto {
  return { id: event.id, slug: event.slug, name: event.name, venue: { name: event.venue.name, city: event.venue.city }, ...toWorkspaceFields(event.status, event.salePaused, sessions, event.rejectionNote), content_removal: toContentRemoval(event) };
}

/** Removed fields the organizer has not filled again; the notice goes away once all are replaced. */
function toContentRemoval(event: EventDto): OrgEventDto["content_removal"] {
  const removal = event.contentRemoval;
  if (!removal) return null;
  const isEmpty: Record<string, boolean> = {
    bannerUrl: !event.bannerUrl,
    description: !event.description?.vi && !event.description?.en,
    rules: !event.rules?.vi && !event.rules?.en,
    faqs: event.faqs.length === 0,
  };
  const fields = removal.removedFields.filter((field) => isEmpty[field] ?? false);
  return fields.length === 0 ? null : { fields, reason: removal.reason, removed_at: removal.removedAt };
}

/** The catalog answers its generic codes where the workspace screens expect specific ones. */
function toWorkspaceError(error: unknown): unknown {
  if (!isApiError(error)) return error;
  if (error.status === 403) return new ApiError(API_ERROR_CODES.orgEventForbidden, error.message, 403);
  if (error.code === "CATALOG_EVENT_ID_INVALID") return new ApiError(API_ERROR_CODES.eventNotFound, error.message, 404);
  return error;
}

async function readEvent(eventId: string, signal?: AbortSignal): Promise<[EventDto, EventSessionDto[]]> {
  try {
    const [event, sessions] = await Promise.all([
      apiRequest<EventDto>(eventPath(eventId), { signal }),
      apiRequest<EventSessionDto[]>(`${eventPath(eventId)}/sessions`, { signal }),
    ]);
    return [event.data, sessions.data];
  } catch (error) { throw toWorkspaceError(error); }
}

/**
 * Reads one event with its sessions in the workspace shape.
 * @throws ApiError `ORG_EVENT_FORBIDDEN` when not assigned, `CATALOG_EVENT_NOT_FOUND` when absent
 */
export async function fetchOrgEventDetail(eventId: string, signal?: AbortSignal): Promise<OrgEventDto> {
  const [event, sessions] = await readEvent(eventId, signal);
  return toEventDto(event, sessions);
}

/**
 * Reads the whole ledger, because the screen has no pager and searches and groups on the client.
 * Sales and settlement figures stay null: the catalog does not own them.
 */
export async function fetchOrgEventLedger(locale: AppLocale, signal?: AbortSignal): Promise<OrgEventListItemDto[]> {
  const readPage = (page: number) => apiRequest<EventPageDto>(`${API_PATHS.orgEvents}?page=${page}&size=${LEDGER_PAGE_SIZE}`, { signal });
  const [first, categories] = await Promise.all([readPage(0), fetchCategories(locale)]);
  const rest = await Promise.all(Array.from({ length: Math.max(first.data.totalPages - 1, 0) }, (_, index) => readPage(index + 1)));
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  return [first, ...rest].flatMap((page) => page.data.content).map((event) => {
    const categoryName = (event.categoryId && categoryNames.get(event.categoryId)) || "";
    return {
      id: event.id, slug: event.slug, name: event.name, venue: event.venue,
      ...toWorkspaceFields(event.status, event.salePaused, event.sessions, null),
      banner_url: event.bannerUrl, category_name: { vi: categoryName, en: categoryName },
      tickets_sold: null, tickets_issued: null, gross_amount: null, currency: "VND" as const, settlement_status: null, next_action: null,
    };
  });
}

function splitRules(rules: LocalizedTextDto | null): EventDraftValues["rules"] {
  const vi = rules?.vi?.split("\n") ?? [];
  const en = rules?.en?.split("\n") ?? [];
  return Array.from({ length: Math.max(vi.length, en.length) }, (_, index) => ({ id: crypto.randomUUID(), text: { vi: vi[index] ?? "", en: en[index] ?? "" } }));
}

/**
 * Reads an event into the creator form.
 * @throws ApiError as {@link fetchOrgEventDetail}
 */
export async function loadOrgEventEditor(eventId: string): Promise<{ event: OrgEventDto; values: EventDraftValues }> {
  const [event, sessions] = await readEvent(eventId);
  const [ticketing, policies] = await Promise.all([fetchOrgEventTicketing(eventId, event.seatMapTemplateId, event.customZones), fetchEventPolicyValues(eventId)]).catch((error: unknown) => { throw toWorkspaceError(error); });
  const [longitude, latitude] = event.venue.location?.coordinates ?? [];
  return {
    event: toEventDto(event, sessions),
    values: {
      ...emptyEventDraft(),
      contentLocale: event.contentLocale ?? "vi",
      name: toEditableText(event.name), categoryId: event.categoryId ?? "",
      bannerUrl: event.bannerUrl ?? "", bannerName: event.bannerUrl ? (event.bannerUrl.split("/").at(-1) ?? "") : "",
      description: toEditableText(event.description), rules: splitRules(event.rules),
      faqs: event.faqs.map((faq) => ({ id: crypto.randomUUID(), question: toEditableText(faq.question), answer: toEditableText(faq.answer) })),
      ticketing, ...policies,
      venue: { name: toEditableText(event.venue.name), cityCode: event.venue.city.code, cityName: toEditableText(event.venue.city.name), address: toEditableText(event.venue.address), latitude: latitude ?? null, longitude: longitude ?? null, maxCapacity: event.venue.maxCapacity },
      sessions: sessions.map((session) => ({ id: session.id, startsAt: session.startsAt, endsAt: session.endsAt, checkinOpensAt: session.checkinOpensAt, checkinClosesAt: session.checkinClosesAt })),
    },
  };
}

/** The picker resets the stored names on change, but the catalog keeps a city in both languages. */
async function resolveCityName(values: EventDraftValues): Promise<LocalizedTextDto> {
  const { cityName, cityCode } = values.venue;
  if (cityName.vi && cityName.en) return cityName;
  const [vi, en] = await Promise.all([fetchCities("vi"), fetchCities("en")]);
  const name = (cities: typeof vi) => cities.find((city) => city.code === cityCode)?.name;
  return { vi: cityName.vi || name(vi) || cityCode, en: cityName.en || name(en) || cityCode };
}

/** Venue as the catalog takes it, in both language variants, with the coordinates of the picked place. */
export async function toVenueBody(values: EventDraftValues) {
  return {
    name: toTextBody(values.venue.name), address: toTextBody(values.venue.address), maxCapacity: values.venue.maxCapacity,
    city: { code: values.venue.cityCode, name: await resolveCityName(values) },
    location: { type: "Point", coordinates: [values.venue.longitude, values.venue.latitude] },
  };
}

async function toEventBody(values: EventDraftValues): Promise<string> {
  // An untranslated rule keeps an empty line, so the translated rules keep their numbering.
  const rules = (lang: ContentLocale) => values.rules.some((rule) => rule.text[lang].trim()) ? values.rules.map((rule) => rule.text[lang].trim()).join("\n") : "";
  return JSON.stringify({
    contentLocale: values.contentLocale,
    name: toTextBody(values.name), categoryId: values.categoryId, description: toTextBody(values.description),
    // The form edits rules one by one; the catalog stores one text per language.
    rules: toTextBody({ vi: rules("vi"), en: rules("en") }),
    faqs: values.faqs.map((faq) => ({ question: toTextBody(faq.question), answer: toTextBody(faq.answer) })),
    venue: await toVenueBody(values),
  });
}

/** Creates the draft event from the information step. Not retried: it is not idempotent. */
export async function createOrgEvent(values: EventDraftValues): Promise<string> {
  const response = await apiRequest<EventDto>(API_PATHS.orgEvents, { method: "POST", headers: JSON_HEADERS, body: await toEventBody(values) });
  return response.data.id;
}

export async function updateOrgEvent(eventId: string, values: EventDraftValues): Promise<void> {
  await apiRequest<EventDto>(eventPath(eventId), { method: "PATCH", headers: JSON_HEADERS, body: await toEventBody(values) });
}

export async function deleteOrgEvent(eventId: string): Promise<void> {
  await apiRequest<null>(eventPath(eventId), { method: "DELETE" });
}

/**
 * Uploads the cropped banner held by the form as a data URL.
 * @returns the public URL that now represents the event
 */
export async function replaceOrgEventBanner(eventId: string, dataUrl: string, fileName: string): Promise<string> {
  const [header, encoded] = dataUrl.split(",");
  const type = /^data:([^;]+)/.exec(header)?.[1] ?? "image/jpeg";
  const form = new FormData();
  form.append("file", new Blob([Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))], { type }), fileName || "banner.jpg");
  const response = await apiRequest<{ bannerUrl: string }>(`${eventPath(eventId)}/banner`, { method: "PUT", body: form });
  return response.data.bannerUrl;
}

const isSameInstant = (a: string | null, b: string) => a !== null && Date.parse(a) === Date.parse(b);
const SESSION_FIELDS = ["startsAt", "endsAt", "checkinOpensAt", "checkinClosesAt"] as const;

/**
 * Makes the server sessions match the form, one request at a time. Each created session is reported
 * right away, so a retry after a partial failure does not create it twice.
 * @param onCreated receives the local id and the id assigned by the server
 */
export async function syncOrgEventSessions(eventId: string, sessions: DraftSession[], onCreated: (localId: string, serverId: string) => void): Promise<void> {
  const path = `${eventPath(eventId)}/sessions`;
  const stored = (await apiRequest<EventSessionDto[]>(path)).data;
  for (const session of sessions) {
    const current = stored.find((item) => item.id === session.id);
    const body = JSON.stringify(Object.fromEntries(SESSION_FIELDS.map((field) => [field, session[field]])));
    if (!current) {
      const created = await apiRequest<EventSessionDto>(path, { method: "POST", headers: JSON_HEADERS, body });
      onCreated(session.id, created.data.id);
    } else if (SESSION_FIELDS.some((field) => !isSameInstant(session[field], current[field]))) {
      await apiRequest<EventSessionDto>(`${path}/${encodeURIComponent(session.id)}`, { method: "PATCH", headers: JSON_HEADERS, body });
    }
  }
  for (const item of stored) {
    if (!sessions.some((session) => session.id === item.id)) await apiRequest<null>(`${path}/${encodeURIComponent(item.id)}`, { method: "DELETE" });
  }
}
