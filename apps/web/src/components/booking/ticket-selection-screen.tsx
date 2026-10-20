"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { InlineError } from "@/components/feedback/inline-error";
import { OutcomeMessage } from "@/components/feedback/outcome-message";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { eventDetailPath, ROUTES } from "@/config/routes";
import { useBookingMessages } from "@/hooks/use-booking-messages";
import { useHoldReservation } from "@/hooks/use-hold-reservation";
import { useSessionBooking } from "@/hooks/use-session-booking";
import { useTicketSelection } from "@/hooks/use-ticket-selection";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { accountAllowance } from "@/lib/booking/ticket-selection";
import { cn } from "@/lib/cn";
import type { SessionBooking } from "@/types/booking";
import { ActiveReservationDialog } from "./active-reservation-dialog";
import { BookingEventHeader } from "./booking-event-header";
import { BookingShell, useBookingFlowHold } from "./booking-shell";
import { BookingSkeleton } from "./booking-skeleton";
import { HoldActionPanel, HoldFailure, type HoldActionState } from "./hold-action";
import { OrderSummary, SubtotalStub } from "./order-summary";
import { OrderSummaryBar } from "./order-summary-bar";
import { SEAT_SECTION_ID, SeatSelection } from "./seat-selection";
import { TicketClassPicker } from "./ticket-class-picker";
import type { ZoneEntry } from "./zone-overview";

/** Why the session cannot be booked at all, most final first. */
type BookingBlocker = "CANCELLED" | "ENDED" | "SALE_PAUSED" | "SALE_PAUSED_NOW" | "SOLD_OUT" | "LIMIT_REACHED";

function resolveBlocker(booking: SessionBooking, now: number, justPaused: boolean): BookingBlocker | null {
  const { event, session } = booking;
  if (event.status === "CANCELLED" || session.status === "CANCELLED") return "CANCELLED";
  if (event.status === "COMPLETED" || session.status === "COMPLETED" || Date.parse(session.startsAt) <= now) {
    return "ENDED";
  }
  if (justPaused) return "SALE_PAUSED_NOW";
  if (event.isSalePaused) return "SALE_PAUSED";
  if (accountAllowance(booking) === 0) return "LIMIT_REACHED";
  return null;
}

function BlockerMessage({ blocker, booking }: { blocker: BookingBlocker; booking: SessionBooking }) {
  const t = useTranslations("Booking");
  return (
    <OutcomeMessage
      headingLevel={2}
      tone={blocker === "SALE_PAUSED" || blocker === "SALE_PAUSED_NOW" ? "warning" : "neutral"}
      title={t(`notice.${blocker}.title`)}
      body={t(`notice.${blocker}.body`, {
        max: booking.event.maxTicketsPerAccount,
        purchased: booking.purchasedTicketCount,
      })}
      actions={
        <>
          <ButtonLink href={eventDetailPath(booking.event.slug)} className="w-full sm:w-auto">
            {t("backToEvent")}
          </ButtonLink>
          {blocker === "LIMIT_REACHED" && (
            <ButtonLink href={ROUTES.myTickets} variant="tertiary" className="self-start">
              {t("myTickets")}
            </ButtonLink>
          )}
        </>
      }
    />
  );
}

/** Step 1 once the booking context is loaded. */
function TicketSelectionReady({ booking, now }: { booking: SessionBooking; now: number }) {
  const { state: holdState } = useBookingFlowHold();
  const messages = useBookingMessages(booking);
  const hasOtherHold = booking.activeReservation !== null;
  const isHeld = holdState.kind === "active";
  const selection = useTicketSelection(booking, now, !isHeld && !hasOtherHold);
  const hold = useHoldReservation(booking, selection.selection);
  const { summary } = selection;

  const justPaused = hold.failure?.kind === "salePaused";
  const allSoldOut = summary.options.length > 0 && summary.options.every((option) => option.saleState === "SOLD_OUT");
  const blocker = resolveBlocker(booking, now, justPaused) ?? (allSoldOut ? "SOLD_OUT" : null);
  const isLocked = hold.isHolding;

  const failureMessage = hold.failure ? messages.failureText(hold.failure) : null;
  const action: HoldActionState = {
    hold: hold.hold,
    isHolding: hold.isHolding,
    blockedReason: summary.issue ? messages.issueText(summary.issue) : null,
    failureMessage,
  };

  const seatMap = booking.seatMap;
  const zoneEntries: ZoneEntry[] = (seatMap?.zones ?? []).map((zone) => {
    const option = selection.optionOfZone(zone.id);
    const closedText = option ? messages.saleStateText(option) : null;
    return {
      zone,
      option,
      closedText,
      canOpen: zone.type === "SEATED" && !isLocked && closedText === null && zone.availableCount > 0,
    };
  });
  const openZone = seatMap?.zones.find((zone) => zone.id === selection.openZoneId) ?? null;
  const limitMessage = selection.limitOption ? messages.limitText(selection.limitOption) : null;
  const seatNotice =
    selection.takenSeatLabels.length > 0 ? messages.takenText(selection.takenSeatLabels) : limitMessage;

  const chooseSeats = (zoneId: string) => {
    selection.openZone(zoneId);
    document.getElementById(SEAT_SECTION_ID)?.scrollIntoView({ block: "start" });
  };

  const changeQuantity = (ticketClassId: string, quantity: number) => {
    hold.dismissFailure();
    selection.setQuantity(ticketClassId, quantity);
  };

  const header = (
    <BookingEventHeader
      eventSlug={booking.event.slug}
      eventName={booking.event.name}
      venueName={booking.event.venueName}
      sessionId={booking.session.id}
      sessionStartsAt={booking.session.startsAt}
    />
  );

  if (blocker) {
    return (
      <>
        {header}
        <BlockerMessage blocker={blocker} booking={booking} />
      </>
    );
  }

  return (
    <>
      {header}
      <div className="grid gap-2xl lg:grid-cols-12 lg:gap-gutter-desktop">
        <div className="flex min-w-0 flex-col gap-2xl lg:col-span-8">
          <HoldFailure message={failureMessage} className="lg:hidden" />
          <TicketClassPicker
            options={summary.options}
            maxTicketsPerAccount={booking.event.maxTicketsPerAccount}
            purchasedTicketCount={booking.purchasedTicketCount}
            accountAllowance={summary.accountAllowance}
            messages={messages}
            onQuantityChange={changeQuantity}
            onChooseSeats={chooseSeats}
            isLocked={isLocked}
          />
          {seatMap && (
            <SeatSelection
              seatMap={seatMap}
              zoneEntries={zoneEntries}
              openZone={openZone}
              openZoneSeats={selection.openZoneSeats}
              openZonePrice={openZone ? (selection.optionOfZone(openZone.id)?.offer.currentPrice ?? 0) : 0}
              selectedIds={selection.selectedIds}
              orphanIds={selection.orphanIds}
              orphanMessage={selection.orphans.length > 0 ? messages.orphanText(selection.orphans.map((seat) => seat.label)) : null}
              notice={seatNotice}
              seatLines={summary.lines.filter((line) => line.seatLabel !== null)}
              onOpenZone={chooseSeats}
              onCloseZone={selection.closeZone}
              onToggleSeat={(seat) => {
                hold.dismissFailure();
                selection.toggleSeat(seat);
              }}
              onRemoveSeat={(seatId) => {
                hold.dismissFailure();
                selection.removeSeat(seatId);
              }}
              isLocked={isLocked}
            />
          )}
        </div>
        <aside className="hidden lg:col-span-4 lg:block">
          {/* Sticks below the header, and below the hold timer when one runs. */}
          <div
            className={cn(
              "sticky",
              isHeld
                ? "top-[calc(var(--spacing-4xl)+56px+var(--spacing-xl))]"
                : "top-[calc(var(--spacing-4xl)+var(--spacing-xl))]",
            )}
          >
            <OrderSummary
              headingId="order-summary-heading"
              eventName={booking.event.name}
              sessionStartsAt={booking.session.startsAt}
              lines={summary.lines}
            >
              <SubtotalStub subtotal={summary.subtotal} footer={<HoldActionPanel action={action} />} />
            </OrderSummary>
          </div>
        </aside>
      </div>
      <OrderSummaryBar
        eventName={booking.event.name}
        sessionStartsAt={booking.session.startsAt}
        lines={summary.lines}
        subtotal={summary.subtotal}
        totalCount={summary.totalCount}
        action={action}
      />
      <ActiveReservationDialog booking={booking} />
    </>
  );
}

/** Loads the booking context and shows its loading, missing and failed states. */
function TicketSelectionContent({ sessionId }: { sessionId: string }) {
  const t = useTranslations("Booking");
  const tPages = useTranslations("Pages");
  const query = useSessionBooking(sessionId);
  const { error } = query;

  if (query.isPending || (isApiError(error) && error.code === API_ERROR_CODES.admissionRequired)) {
    return <BookingSkeleton />;
  }
  if (query.isError && !query.data) {
    if (isApiError(error) && error.code === API_ERROR_CODES.sessionNotFound) {
      return (
        <OutcomeMessage
          headingLevel={1}
          title={t("notFound.title")}
          body={t("notFound.body")}
          actions={
            <ButtonLink href={ROUTES.home} className="w-full sm:w-auto">
              {t("backHome")}
            </ButtonLink>
          }
        />
      );
    }
    return (
      <>
        <h1 className="sr-only">{tPages("bookingTickets")}</h1>
        <InlineError
          message={t("loadError")}
          action={
            <Button variant="secondary" onClick={() => void query.refetch()} disabled={query.isFetching}>
              {query.isFetching ? t("retrying") : t("retry")}
            </Button>
          }
        />
      </>
    );
  }
  // Sale windows and early-bird prices are judged at the gateway time of the last refresh.
  return <TicketSelectionReady booking={query.data} now={query.dataUpdatedAt + query.data.clockOffsetMs} />;
}

/**
 * Booking step 1 "Chọn vé" (TASK 07): GA quantities, seat picking and the hold. Reads the session
 * from the URL, so it renders inside a `<Suspense>` boundary.
 */
export function TicketSelectionScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return (
    <BookingShell sessionId={sessionId} step="tickets">
      <TicketSelectionContent sessionId={sessionId} />
    </BookingShell>
  );
}
