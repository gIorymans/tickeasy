import { localized } from "@/lib/i18n/localized-text";
import type { EventDraftValues } from "./event-draft";
import { getSessionOrderIssues } from "./event-sessions";
import { getTicketingIssues } from "./event-ticketing";
import type { EventEditChange, EventEditSection, OrgEventEditData } from "@/types/org-event-edit";

const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

/** Split an edit into changes that need review; quantities are per performance. */
export function eventEditChanges(current: EventDraftValues, next: EventDraftValues, section: EventEditSection, lang: "vi" | "en"): EventEditChange[] {
  const result: EventEditChange[] = [];
  const add = (field: EventEditChange["field"], label: string, before: EventEditChange["before"], after: EventEditChange["after"]) => { if (before !== after) result.push({ field, label, before, after }); };
  if (section === "info") {
    for (const language of ["vi", "en"] as const) {
      add("name", language, current.name[language], next.name[language]);
      add("venue", language, `${current.venue.name[language]} · ${current.venue.address[language]}`, `${next.venue.name[language]} · ${next.venue.address[language]}`);
    }
  }
  if (section === "sessions") next.sessions.forEach((session, index) => {
    const previous = current.sessions.find((item) => item.id === session.id);
    if (!previous) return;
    for (const field of ["startsAt", "endsAt"] as const) add(field, String(index + 1), previous[field], session[field]);
  });
  if (section === "ticketClasses") next.ticketing.ticketClasses.forEach((ticket) => {
    const previous = current.ticketing.ticketClasses.find((item) => item.id === ticket.id);
    if (!previous) result.push({ field: "newClass", label: localized(ticket.name, lang), before: null, after: localized(ticket.name, lang) });
    else {
      if ((ticket.price ?? 0) > (previous.price ?? 0)) add("price", localized(ticket.name, lang), previous.price, ticket.price);
      if ((ticket.totalQuantity ?? 0) < (previous.totalQuantity ?? 0)) add("totalQuantity", localized(ticket.name, lang), previous.totalQuantity, ticket.totalQuantity);
    }
  });
  return result;
}

/** Apply only the explicitly allowed immediate subset; pending values never replace public data. */
export function immediateEventEdit(current: EventDraftValues, next: EventDraftValues, section: EventEditSection): EventDraftValues {
  const result = structuredClone(current);
  if (section === "info") { result.description = next.description; result.bannerUrl = next.bannerUrl; result.bannerName = next.bannerName; result.faqs = next.faqs; }
  if (section === "ticketClasses") result.ticketing.ticketClasses = current.ticketing.ticketClasses.map((ticket) => {
    const edited = next.ticketing.ticketClasses.find((item) => item.id === ticket.id);
    return edited ? { ...ticket, offers: edited.offers, totalQuantity: (edited.totalQuantity ?? 0) > (ticket.totalQuantity ?? 0) ? edited.totalQuantity : ticket.totalQuantity } : ticket;
  });
  return result;
}

/** Aggregate sold tickets for changed sessions; a venue change affects every active performance. */
export function affectedEditTickets(data: OrgEventEditData, next: EventDraftValues, section: EventEditSection): number {
  const venueChanged = section === "info" && changed(data.values.venue, next.venue);
  const ids = new Set(data.values.sessions.filter((session) => {
    const edited = next.sessions.find((entry) => entry.id === session.id);
    return venueChanged || (section === "sessions" && edited && (session.startsAt !== edited.startsAt || session.endsAt !== edited.endsAt));
  }).map((session) => session.id));
  return data.inventory.filter((row) => ids.has(row.sessionId)).reduce((sum, row) => sum + row.sold, 0);
}

/** Validate the active section, including sold lower bounds and shared zone capacities. */
export function eventEditIssues(data: OrgEventEditData, values: EventDraftValues, section: EventEditSection): { field: string; key: "required" | "session" | "sold" | "capacity" | "ticket" }[] {
  const issues: ReturnType<typeof eventEditIssues> = [];
  if (section === "info") {
    // Only the content language is required; the translation stays optional.
    const lang = values.contentLocale;
    for (const [field, value] of [[`name.${lang}`, values.name[lang]], [`venue.name.${lang}`, values.venue.name[lang]], [`venue.address.${lang}`, values.venue.address[lang]]] as const) if (!value.trim()) issues.push({ field, key: "required" });
    values.faqs.forEach((faq, index) => { for (const key of ["question", "answer"] as const) if (!faq[key][lang].trim()) issues.push({ field: `faqs.${index}.${key}.${lang}`, key: "required" }); });
  }
  if (section === "sessions") values.sessions.forEach((session, index) => getSessionOrderIssues(session).forEach((issue) => issues.push({ field: `sessions.${index}.${issue.field}`, key: "session" })));
  if (section === "ticketClasses") {
    getTicketingIssues(values.ticketing, values.venue.maxCapacity, values.saleStartAt, values.saleEndAt).forEach((issue) => issues.push({ field: `ticketing.${issue.field}`, key: issue.key === "capacityExceeded" || issue.key === "zoneCapacity" ? "capacity" : "ticket" }));
    values.ticketing.ticketClasses.forEach((ticket, index) => {
      const previous = data.values.ticketing.ticketClasses.find((item) => item.id === ticket.id);
      if (previous && ticket.price !== null && ticket.price < (previous.price ?? 0)) issues.push({ field: `ticketing.ticketClasses.${index}.price`, key: "ticket" });
      const sold = Math.max(0, ...data.inventory.filter((row) => row.ticketClassId === ticket.id).map((row) => row.sold));
      if ((ticket.totalQuantity ?? 0) < sold) issues.push({ field: `ticketing.ticketClasses.${index}.totalQuantity`, key: "sold" });
    });
  }
  return issues;
}
