"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { OrderCode } from "@/components/orders/order-code";
import { TicketStatusTag } from "@/components/tickets/ticket-status-tag";
import { useTicketFormatters } from "@/hooks/use-ticket-formatters";
import { cn } from "@/lib/cn";
import { maskPhone } from "@/lib/format/mask";
import { venueLine } from "@/lib/tickets/ticket-groups";
import type { TicketDetail, TicketDisplayStatus } from "@/types/ticket";

interface FieldProps {
  label: string;
  children: ReactNode;
  className?: string;
}

/** One term of the ticket: small label above, value below. */
function Field({ label, children, className }: FieldProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-xs", className)}>
      <dt className="text-label-sm text-ink-subtle">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** Values "printed on the ticket" (DESIGN.md `stub-meta`): times, zone, row, seat, gate. */
const STUB_VALUE = "text-stub-meta text-ink";

interface TicketInfoProps {
  detail: TicketDetail;
  status: TicketDisplayStatus;
  /** The ticket can still be used at the gate (valid or QR not open yet). */
  isUsable: boolean;
}

/**
 * Body of the ticket: class and status, session, venue, zone, row, seat, gate, then the recipient
 * (phone masked) and the order code to copy. Fields the device does not hold offline are left out
 * and a line says when they come back.
 */
export function TicketInfo({ detail, status, isUsable }: TicketInfoProps) {
  const t = useTranslations("TicketDetail.info");
  const { describeDate, formatTime } = useTicketFormatters();
  const { group, ticket } = detail;
  const startDate = describeDate(group.session.startsAt);

  return (
    <div className="flex min-w-0 flex-col gap-xl">
      <div className="flex flex-wrap items-center gap-x-md gap-y-xs">
        <p className="text-headline-sm break-words text-ink">{ticket.className}</p>
        {/* Other states carry their tag in the QR stub already. */}
        {status === "valid" && <TicketStatusTag status={status} />}
      </div>

      {/* Zone, row and seat share one line on phones (2 of 6 columns each), a quarter each from sm. */}
      <dl className="grid grid-cols-6 gap-x-lg gap-y-lg sm:grid-cols-12">
        <Field label={t("session")} className="col-span-6">
          {/* Date and time wrap as whole pieces: "7:30" never splits from "PM". */}
          <span className={STUB_VALUE}>
            <span className="whitespace-nowrap">{startDate.longDate}</span> ·{" "}
            <span className="whitespace-nowrap">{formatTime(group.session.startsAt)}</span>
          </span>
        </Field>
        <Field label={t("venue")} className="col-span-6">
          <span className="text-body-sm text-ink">
            {venueLine(group.event)}
          </span>
          {detail.venueAddress && <span className="block text-body-sm text-ink-subtle">{detail.venueAddress}</span>}
        </Field>
        {ticket.zoneName && (
          <Field
            label={t("zone")}
            className={ticket.zoneName.length > 12 ? "col-span-6 sm:col-span-3" : "col-span-2 sm:col-span-3"}
          >
            <span className={STUB_VALUE}>{ticket.zoneName}</span>
          </Field>
        )}
        {ticket.seatRow && (
          <Field label={t("row")} className="col-span-2 sm:col-span-3">
            <span className={STUB_VALUE}>{ticket.seatRow}</span>
          </Field>
        )}
        {ticket.seatNumber && (
          <Field label={t("seat")} className="col-span-2 sm:col-span-3">
            <span className={STUB_VALUE}>{ticket.seatNumber}</span>
          </Field>
        )}
        {detail.isComplete && (isUsable || detail.gateName) && (
          <Field label={t("gate")} className="col-span-6 sm:col-span-3">
            {detail.gateName ? (
              <span className={STUB_VALUE}>{detail.gateName}</span>
            ) : (
              <span className="text-body-sm text-ink-subtle">{t("gateNotAssigned")}</span>
            )}
          </Field>
        )}
      </dl>

      <div className="h-px bg-border" aria-hidden />

      <dl className="grid grid-cols-1 gap-y-lg sm:grid-cols-2 sm:gap-x-lg">
        {detail.recipient && (
          <>
            {detail.recipient.name && (
              <Field label={t("recipient")}>
                <span className="text-body-md text-ink">{detail.recipient.name}</span>
              </Field>
            )}
            <Field label={t("phone")}>
              <span className="text-body-md text-ink tabular-nums">{maskPhone(detail.recipient.phone)}</span>
            </Field>
          </>
        )}
        <Field label={t("orderCode")} className="sm:col-span-2">
          <OrderCode code={ticket.orderId} />
        </Field>
      </dl>

      {!detail.isComplete && <p className="bg-info-surface p-md text-body-sm text-ink">{t("incomplete")}</p>}
    </div>
  );
}
