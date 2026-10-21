"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { splitSoonGroups } from "@/lib/tickets/ticket-groups";
import type { TicketGroup } from "@/types/ticket";
import { TicketCard } from "./ticket-card";

interface TicketSectionProps {
  title: string;
  /** Keeps the heading for screen readers only, when it would repeat what the tab already says. */
  isTitleHidden?: boolean;
  children: React.ReactNode;
}

function TicketSection({ title, isTitleHidden = false, children }: TicketSectionProps) {
  return (
    <section className="flex flex-col gap-lg">
      <h2 className={cn("text-headline-md text-ink", isTitleHidden && "sr-only")}>{title}</h2>
      <ul className="flex flex-col gap-xl">{children}</ul>
    </section>
  );
}

/**
 * Upcoming tickets in session order, one card each. Sessions within the next 24 hours with a QR code to open come
 * first, under their own heading and with the "Mở mã QR" shortcut.
 */
export function UpcomingTicketSections({ cards, now }: { cards: TicketGroup[]; now: number }) {
  const t = useTranslations("MyTickets.sections");
  const { soon, later } = splitSoonGroups(cards, now);

  return (
    <div className="flex flex-col gap-2xl">
      {soon.length > 0 && (
        <TicketSection title={t("soon")}>
          {soon.map((card) => (
            <li key={card.key}>
              <TicketCard card={card} now={now} hasQrShortcut />
            </li>
          ))}
        </TicketSection>
      )}
      {later.length > 0 && (
        <TicketSection title={t("later")} isTitleHidden={soon.length === 0}>
          {later.map((card) => (
            <li key={card.key}>
              <TicketCard card={card} now={now} />
            </li>
          ))}
        </TicketSection>
      )}
    </div>
  );
}

/** Tickets of sessions already over, newest first. */
export function PastTicketSection({ cards, now }: { cards: TicketGroup[]; now: number }) {
  const t = useTranslations("MyTickets.sections");

  return (
    <TicketSection title={t("past")} isTitleHidden>
      {cards.map((card) => (
        <li key={card.key}>
          <TicketCard card={card} now={now} />
        </li>
      ))}
    </TicketSection>
  );
}
