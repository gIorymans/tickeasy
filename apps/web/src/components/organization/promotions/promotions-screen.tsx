"use client";
import { useLocale } from "next-intl";
import { ButtonLink } from "@/components/ui/button-link";
import { Link } from "@/i18n/navigation";
import { orgEventEditorPath, orgEventPath } from "@/config/org-routes";
import { useOrgPromotions } from "@/hooks/use-org-promotions";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useProfileEvent } from "../event-profile/event-profile-context";
import { PromotionsState } from "./promotions-state";
import { VoucherTable } from "./voucher-table";
import { GroupOffers } from "./group-offers";
import { usePromotionsCopy } from "./promotions-copy";

/** Event-scoped ledger, automatic ticket prices and organizer-funded group discounts. */
export function PromotionsScreen() {
  const event = useProfileEvent(); const query = useOrgPromotions(event.id); const t = usePromotionsCopy();
  const locale = useLocale() === "en" ? "en" : "vi"; const f = useOrgFormatters();
  if (!query.data) return <PromotionsState loading={query.isPending} retry={() => void query.refetch()} retrying={query.isFetching} />;
  const data = query.data.data; const readOnly = ["COMPLETED", "CANCELLED"].includes(event.state);
  const ticketPath = ["DRAFT", "REJECTED"].includes(event.state) ? `${orgEventEditorPath(event.id)}?step=3` : orgEventPath(event.id, "ticketClasses");
  const offers = data.ticket_classes.flatMap((ticket, index) => ticket.offers.map((offer) => ({ ticket, index, offer })));
  return <div className="flex min-w-0 flex-col gap-2xl"><header className="flex flex-wrap items-start justify-between gap-lg"><div className="flex flex-col gap-sm"><h2 className="text-headline-md">{t.title}</h2><p className="text-body-sm text-ink-muted">{t.intro}</p></div>{!readOnly && data.ticket_classes.length > 0 && <ButtonLink href={`${orgEventPath(event.id, "promotions")}/new`} size="compact">{t.create}</ButtonLink>}</header>
    {readOnly && <p className="bg-neutral text-body-sm text-ink-muted">{t.readOnly}</p>}{["SALE_PAUSED", "CANCELLED"].includes(event.state) && <p id="promotions-paused" className="bg-warning-surface p-lg text-body-sm">{t.paused}</p>}
    <section aria-labelledby="voucher-ledger-title" className="min-w-0"><h3 id="voucher-ledger-title" className="mb-lg text-headline-sm">{t.codes}</h3>{data.vouchers.length ? <VoucherTable data={data} event={event} readOnly={readOnly} /> : <div className="flex flex-col items-start gap-lg bg-surface p-xl"><p className="text-body-sm">{data.ticket_classes.length ? t.empty : t.noClasses}</p>{!data.ticket_classes.length && !readOnly && <Link href={ticketPath} className="inline-flex min-h-tap-min items-center text-label-md underline underline-offset-4">{t.editPrices}</Link>}</div>}</section>
    <section aria-labelledby="automatic-offers-title" className="flex flex-col gap-lg bg-surface p-lg sm:p-xl"><div className="flex flex-wrap items-start justify-between gap-lg"><div className="flex flex-col gap-sm"><h3 id="automatic-offers-title" className="text-headline-sm">{t.automatic}</h3><p className="text-body-sm text-ink-muted">{t.automaticIntro}</p></div>{!readOnly && <Link href={ticketPath} className="inline-flex min-h-tap-min items-center text-label-md underline underline-offset-4">{t.editPrices}</Link>}</div>{!offers.length && <p className="text-body-sm text-ink-subtle">{t.noAutomatic}</p>}<ul className="divide-y divide-border">{offers.map(({ ticket, index, offer }) => <li key={`${ticket.id}-${offer.id}`} className="flex flex-wrap items-start justify-between gap-lg py-lg"><div className="flex flex-col gap-sm"><p className="text-label-md">{ticket.name[locale]}</p><p className="text-body-sm tabular-nums"><strong>{f.formatMoney(offer.price ?? 0)}</strong> · {t.originalPrice} {f.formatMoney(ticket.price ?? 0)}</p><p className="text-body-sm text-ink-muted">{offer.type === "QUANTITY" ? `${f.formatCount(offer.quantity ?? 0)} ${t.first}` : `${offer.startsAt ? f.formatTableDateTime(offer.startsAt) : ""} ${t.toWord} ${offer.endsAt ? f.formatTableDateTime(offer.endsAt) : ""}`}</p></div>{!readOnly && <Link className="inline-flex min-h-tap-min items-center text-label-md underline underline-offset-4" href={`${ticketPath}#ticket-class-${index}`}>{t.edit}</Link>}</li>)}</ul></section>
    <GroupOffers data={data} eventId={event.id} readOnly={readOnly} />
  </div>;
}
