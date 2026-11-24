"use client";

import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { htmlToPlainText } from "@/lib/format/html-text";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { getSessionIssues } from "@/lib/organization/event-sessions";
import { getTicketingIssues, ticketingSummary } from "@/lib/organization/event-ticketing";
import { getPolicyIssues } from "@/lib/organization/event-policy";
import { useReviewCopy } from "./review-copy";
import { useSessionsCopy } from "./sessions-copy";
import { useTicketingCopy } from "./ticketing-copy";
import { usePolicyCopy } from "./policy-copy";
import { PolicyPreview } from "./policy-preview";
import { TranslationEditor } from "./translation-editor";

export interface ReviewIssue { step: number; field: string; label: string }

/** Reuses each step's validators so review never accepts a configuration that earlier steps reject. */
export function useReviewIssues(values: EventDraftValues, cap: number | null, information: { field: string; label: string }[]): ReviewIssue[] {
  const t = useReviewCopy();
  const s = useSessionsCopy();
  const ticket = useTicketingCopy();
  const p = usePolicyCopy();
  const issues = information.map((issue) => ({ ...issue, step: 0 }));
  if (!values.sessions.length) issues.push({ step: 1, field: "sessions", label: s.missing });
  values.sessions.forEach((session, index) => getSessionIssues(session).forEach((issue) => issues.push({ step: 1, field: `session-${session.id}-${issue.field}`, label: `${s.session} ${index + 1} · ${s[issue.field]}: ${s[issue.key]}` })));
  const labels: Record<string, string> = { name: ticket.name, price: ticket.price, totalQuantity: ticket.quantity, maxPerOrder: ticket.maxOrder, zones: ticket.applicable, capacity: ticket.capacity, saleEndAt: ticket.sale, endsAt: ticket.offerEnd, quantity: ticket.firstTickets };
  getTicketingIssues(values.ticketing, values.venue.maxCapacity, values.saleStartAt, values.saleEndAt).forEach((issue) => {
    const parts = issue.field.split(".");
    const subject = parts[0] === "ticketClasses" ? `${ticket.tiers}${parts[1] ? ` ${Number(parts[1]) + 1}` : ""}` : parts[0] === "zones" ? `${ticket.zones}${parts[1] ? ` ${Number(parts[1]) + 1}` : ""}` : ticket.venueCapacity;
    const field = parts[0] === "zones" ? (parts[2] === "name" ? ticket.zoneName : parts[2] ? ticket.capacity : undefined) : parts[2] ? labels[parts[2]] ?? ticket.offers : undefined;
    const label = `${subject}${field ? ` · ${field}` : ""}: ${ticket[issue.key]}`;
    issues.push({ step: issue.field === "capacity" && values.venue.maxCapacity === null ? 0 : 2, field: issue.field === "capacity" && values.venue.maxCapacity === null ? "venue.maxCapacity" : issue.field, label });
  });
  getPolicyIssues(values, cap).forEach((issue) => {
    const subject = issue.field.startsWith("refundPolicy") ? `${p.tiers}${issue.field.split(".")[2] ? ` ${Number(issue.field.split(".")[2]) + 1}` : ""}` : issue.field.startsWith("salesPolicy") ? p.accountLimit : issue.field === "saleStartAt" ? p.saleStartAt : p.saleEndAt;
    issues.push({ step: 3, field: issue.field, label: `${t.policy} · ${subject}: ${p[issue.key]}` });
  });
  return issues;
}

/** Readable ledger of all four creation regions with real links back to their editing step. */
export function ReviewEditor({ values, issues, cap, categoryName, cityName, editorPath, onEdit }: { values: EventDraftValues; issues: ReviewIssue[]; cap: number | null; categoryName: string; cityName: string; editorPath: string; onEdit: (step: number, field?: string) => void }) {
  const t = useReviewCopy();
  const ticket = useTicketingCopy();
  const policy = usePolicyCopy();
  const sessions = useSessionsCopy();
  // The organizer reviews their own words, in the language they wrote them.
  const locale = values.contentLocale;
  const { formatCount, formatMoney, formatTableDateTime } = useOrgFormatters();
  const date = (value: string | null) => value ? formatTableDateTime(value) : "—";
  const summary = ticketingSummary(values.ticketing);
  const edit = (step: number, title: string) => <Link href={`${editorPath}?step=${step + 1}`} aria-label={`${t.edit} ${title}`} title={`${t.edit} ${title}`} className="inline-flex size-tap-min items-center justify-center rounded-sm text-ink-muted hover:bg-neutral hover:text-ink" onClick={(event) => { event.preventDefault(); onEdit(step); }}><Pencil className="size-5" strokeWidth={1.75} aria-hidden="true" /></Link>;
  const region = (title: string, step: number, children: ReactNode) => <section className="flex min-w-0 flex-col gap-lg border-t border-border pt-xl"><header className="flex items-center justify-between gap-lg"><h3 className="text-headline-sm">{title}</h3>{edit(step, title)}</header>{children}</section>;
  const row = (label: string, value: ReactNode) => <div className="grid min-w-0 gap-xs border-b border-border py-md sm:grid-cols-3 sm:gap-lg"><dt className="text-ink-subtle">{label}</dt><dd className="min-w-0 whitespace-pre-line break-words tabular-nums sm:col-span-2">{value || <><span aria-hidden="true">—</span><span className="sr-only">{t.missing}</span></>}</dd></div>;
  return <div className="flex min-w-0 flex-col gap-xl">
    <header className="flex flex-col gap-xs"><h2 className="text-headline-sm">{t.title}</h2><p className="text-body-sm text-ink-subtle">{t.intro}</p></header>
    {issues.length > 0 ? <section id="review-issues" aria-labelledby="review-issues-title" className="bg-danger-surface p-lg"><h3 id="review-issues-title" className="text-label-md text-danger">{t.errors}</h3><ul className="mt-sm list-disc pl-xl text-body-sm text-danger">{issues.map((issue, index) => <li key={`${issue.step}-${issue.field}-${index}`}><Link href={`${editorPath}?step=${issue.step + 1}&field=${encodeURIComponent(issue.field)}#${issue.field.startsWith("session-") ? issue.field : `draft-${issue.field}`}`} className="inline-flex min-h-tap-min items-center underline underline-offset-4" onClick={(event) => { event.preventDefault(); onEdit(issue.step, issue.field); }}>{issue.label}</Link></li>)}</ul></section> : <p className="text-body-sm text-ink-muted">{t.ready}</p>}
    {region(t.information, 0, <dl className="text-body-sm">{row(t.name, values.name[locale])}{row(t.category, values.categoryId ? categoryName : null)}{row(t.banner, values.bannerName || (values.bannerUrl ? t.enabled : null))}{row(t.description, htmlToPlainText(values.description[locale]))}{row(t.rules, values.rules.map((rule) => rule.text[locale]).join("\n"))}{row(t.venue, [values.venue.name[locale], values.venue.address[locale], cityName].filter(Boolean).join(" · "))}{row(t.capacity, values.venue.maxCapacity === null ? null : formatCount(values.venue.maxCapacity))}{values.faqs.map((faq) => <div key={faq.id}>{row(faq.question[locale] || t.faqs, faq.answer[locale])}</div>)}</dl>)}
    {region(t.sessions, 1, <div className="flex flex-col gap-lg text-body-sm"><p className="text-ink-subtle">{sessions.timezone}</p>{values.sessions.length === 0 ? <p>{t.missing}</p> : <ol className="divide-y divide-border">{values.sessions.map((session, index) => <li key={session.id} className="flex flex-col gap-xs py-md"><h4 className="text-label-md">{sessions.session} {index + 1}</h4><p className="tabular-nums">{date(session.startsAt)} – {date(session.endsAt)}</p><p className="text-ink-muted">{sessions.checkin}: {date(session.checkinOpensAt)} – {date(session.checkinClosesAt)}</p></li>)}</ol>}</div>)}
    {region(t.tickets, 2, <div className="flex flex-col gap-lg"><dl className="text-body-sm">{row(ticket.zones, formatCount(summary.zones))}{row(ticket.totalSeats, formatCount(summary.seats))}{row(ticket.totalGa, formatCount(summary.general))}{row(t.issued, formatCount(summary.issued))}</dl>{values.ticketing.ticketClasses.map((item) => <section key={item.id} className="border-t border-border pt-lg"><h4 className="text-label-md">{item.name[locale] || t.missing}</h4><dl className="text-body-sm">{row(ticket.type, item.seatType === "NUMBERED" ? ticket.seated : ticket.ga)}{row(ticket.applicable, values.ticketing.zones.filter((zone) => item.zones.includes(zone.id)).map((zone) => zone.name).join(", "))}{row(ticket.price, item.price === null ? null : formatMoney(item.price))}{row(ticket.quantity, item.totalQuantity === null ? null : formatCount(item.totalQuantity))}{item.offers.map((offer) => <div key={offer.id}>{row(ticket.offers, `${offer.price === null ? t.missing : formatMoney(offer.price)} · ${offer.type === "QUANTITY" ? `${ticket.forFirst} ${offer.quantity ?? t.missing} ${ticket.first}` : `${date(offer.startsAt)} – ${date(offer.endsAt)}`}`)}</div>)}</dl></section>)}</div>)}
    {region(t.policy, 3, <><dl className="text-body-sm">{row(policy.saleStartAt, date(values.saleStartAt))}{row(policy.saleEndAt, date(values.saleEndAt))}{row(policy.accountLimit, values.salesPolicy.maxTicketsPerAccount ?? t.noLimit)}{row(policy.waitingRoom, values.salesPolicy.waitingRoomEnabled ? t.enabled : t.disabled)}{row(policy.identity, values.salesPolicy.recipientIdentityRequired ? t.enabled : t.disabled)}</dl><PolicyPreview values={values} cap={cap} /></>)}
    <TranslationEditor values={values} />
  </div>;
}
