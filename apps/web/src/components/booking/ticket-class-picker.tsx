"use client";

import { useTranslations } from "next-intl";
import { TicketClassInfo, TicketClassPrice } from "@/components/events/ticket-class-info";
import { Button } from "@/components/ui/button";
import type { useBookingMessages } from "@/hooks/use-booking-messages";
import type { BookingClassOption } from "@/lib/booking/ticket-selection";
import { QuantityStepper } from "./quantity-stepper";

type BookingMessages = ReturnType<typeof useBookingMessages>;

interface TicketClassRowProps {
  option: BookingClassOption;
  messages: BookingMessages;
  onQuantityChange: (ticketClassId: string, quantity: number) => void;
  onChooseSeats: (zoneId: string) => void;
  isLocked: boolean;
}

/** Neutral status tag (`status-tag-used`): the class is a fact the buyer cannot change. */
function ClassStateTag({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center rounded-sm bg-neutral px-[6px] py-xs text-label-sm text-ink-muted">
      {text}
    </span>
  );
}

function TicketClassRow({ option, messages, onQuantityChange, onChooseSeats, isLocked }: TicketClassRowProps) {
  const t = useTranslations("Booking.classes");
  const { ticketClass } = option.offer;
  const limitId = `limit-${ticketClass.id}`;
  const stateText = messages.saleStateText(option);
  const limitText = messages.limitText(option);
  const firstZoneId = ticketClass.zoneIds[0];
  const isNumbered = ticketClass.seatType === "NUMBERED";

  let control = null;
  if (stateText) control = <ClassStateTag text={stateText} />;
  else if (isNumbered && firstZoneId) {
    control = (
      <Button variant="secondary" size="compact" disabled={isLocked} onClick={() => onChooseSeats(firstZoneId)}>
        {t("chooseSeats")}
      </Button>
    );
  } else if (!isNumbered) {
    control = (
      <QuantityStepper
        name={ticketClass.name}
        value={option.selectedCount}
        onChange={(quantity) => onQuantityChange(ticketClass.id, quantity)}
        canIncrease={option.limit === null}
        limitId={limitId}
        isDisabled={isLocked}
      />
    );
  }

  return (
    <li className="flex flex-col gap-md bg-surface p-lg sm:flex-row sm:items-start sm:justify-between sm:gap-lg">
      <div className="flex min-w-0 flex-1 items-start justify-between gap-lg">
        <TicketClassInfo offer={option.offer} />
        <TicketClassPrice offer={option.offer} />
      </div>
      {/* As wide as the stepper, but lets the limit sentence run on one line. */}
      <div className="flex flex-col items-start gap-xs sm:max-w-[200px] sm:min-w-[132px] sm:shrink-0 sm:items-end">
        {control}
        {isNumbered && option.selectedCount > 0 && (
          <p className="text-body-sm text-ink-muted">{t("seatsPicked", { count: option.selectedCount })}</p>
        )}
        {!stateText && limitText && (
          <p id={limitId} className="text-body-sm text-ink-muted sm:text-right">
            {limitText}
          </p>
        )}
      </div>
    </li>
  );
}

interface TicketClassPickerProps {
  options: BookingClassOption[];
  maxTicketsPerAccount: number;
  purchasedTicketCount: number;
  accountAllowance: number;
  messages: BookingMessages;
  onQuantityChange: (ticketClassId: string, quantity: number) => void;
  onChooseSeats: (zoneId: string) => void;
  /** True while a hold is being created; the selection cannot change meanwhile. */
  isLocked: boolean;
}

/**
 * Ticket classes of the session (`ticket-class-row`): GA classes get a quantity stepper, numbered
 * classes a "Chọn ghế" button that opens their zone on the seat map. Classes that cannot be bought
 * stay listed with their state. The account limit is shown up front, not hidden.
 */
export function TicketClassPicker({
  options,
  maxTicketsPerAccount,
  purchasedTicketCount,
  accountAllowance,
  messages,
  onQuantityChange,
  onChooseSeats,
  isLocked,
}: TicketClassPickerProps) {
  const t = useTranslations("Booking.classes");

  return (
    <section aria-labelledby="booking-classes-heading" className="flex flex-col gap-md">
      <div className="flex flex-col gap-xs">
        <h2 id="booking-classes-heading" className="text-headline-sm text-ink">
          {t("heading")}
        </h2>
        <p className="text-body-sm text-ink-muted">{t("accountLimit", { max: maxTicketsPerAccount })}</p>
        {purchasedTicketCount > 0 && (
          <p className="text-body-sm text-ink-muted">
            {t("purchased", { purchased: purchasedTicketCount, allowance: accountAllowance })}
          </p>
        )}
      </div>
      <ul className="-mx-margin-mobile divide-y divide-border md:mx-0">
        {options.map((option) => (
          <TicketClassRow
            key={option.offer.ticketClass.id}
            option={option}
            messages={messages}
            onQuantityChange={onQuantityChange}
            onChooseSeats={onChooseSeats}
            isLocked={isLocked}
          />
        ))}
      </ul>
    </section>
  );
}
