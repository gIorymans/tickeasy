"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { BookingClassOption } from "@/lib/booking/ticket-selection";
import { needsZoneOutline } from "@/lib/booking/zone-color";
import { cn } from "@/lib/cn";
import type { SeatMap, SeatZone } from "@/types/booking";
import { ZoneSwatch } from "./seat-legend";

/** Font size of zone names in map units; about 13px once the 600-unit map fits a phone. */
const ZONE_LABEL_SIZE = 22;
export interface ZoneEntry {
  zone: SeatZone;
  option: BookingClassOption | null;
  /** True when the buyer can open the zone's seat grid. */
  canOpen: boolean;
  /** Text shown instead of the availability when the zone's class cannot be bought. */
  closedText: string | null;
}

interface ZoneOverviewProps {
  seatMap: SeatMap;
  entries: ZoneEntry[];
  /** Draw the overview map; list mode shows the zone list only. */
  showMap: boolean;
  onOpenZone: (zoneId: string) => void;
}

function ZoneShape({ entry, onOpenZone }: { entry: ZoneEntry; onOpenZone: (zoneId: string) => void }) {
  const t = useTranslations("Booking.seats");
  const { zone, canOpen } = entry;
  const { x, y, width, height } = zone.shape;
  const isEmpty = zone.availableCount === 0 || entry.closedText !== null;
  // A grey zone also says why in words, so its state never rests on colour alone.
  const status = isEmpty
    ? (entry.closedText ??
      (zone.type === "SEATED" ? t("zoneSeatsLeft", { count: 0 }) : t("zoneTicketsLeft", { count: 0 })))
    : null;
  const labelWidth = Math.min(
    width - 16,
    Math.max(zone.name.length * 14 + 24, (status?.length ?? 0) * 12 + 24, 80),
  );
  const labelHeight = status ? 72 : 40;

  return (
    <g
      onClick={canOpen ? () => onOpenZone(zone.id) : undefined}
      className={cn(canOpen && "cursor-pointer")}
    >
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={4}
        className={cn(isEmpty && "fill-seat-unavailable", needsZoneOutline(zone.color) && !isEmpty && "stroke-ink-subtle")}
        strokeWidth={needsZoneOutline(zone.color) && !isEmpty ? 1 : 0}
        style={isEmpty ? undefined : { fill: zone.color }}
      />
      <rect
        x={x + width / 2 - labelWidth / 2}
        y={y + height / 2 - labelHeight / 2}
        width={labelWidth}
        height={labelHeight}
        rx={4}
        className="fill-surface"
      />
      <text
        x={x + width / 2}
        y={status ? y + height / 2 - 14 : y + height / 2}
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-ink font-semibold"
        style={{ fontSize: ZONE_LABEL_SIZE }}
      >
        {zone.name}
      </text>
      {status && (
        <text
          x={x + width / 2}
          y={y + height / 2 + 16}
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-ink-muted"
          style={{ fontSize: ZONE_LABEL_SIZE }}
        >
          {status}
        </text>
      )}
    </g>
  );
}

/**
 * Tier one of the seat map: the stage and the zones in the organizer's colours, plus a list with
 * colour, price and availability of each zone. Tapping a seated zone (on the map or in the list)
 * opens its seat grid. The map itself is an image for assistive technology; the list carries the
 * same information and the controls.
 */
export function ZoneOverview({ seatMap, entries, showMap, onOpenZone }: ZoneOverviewProps) {
  const t = useTranslations("Booking.seats");
  const { formatPrice } = useEventFormatters();
  const { stage } = seatMap;

  return (
    <div className="flex flex-col gap-lg">
      {showMap && (
        <svg
          role="img"
          aria-label={t("overviewLabel", { zones: entries.map((entry) => entry.zone.name).join(", ") })}
          viewBox={`0 0 ${seatMap.width} ${seatMap.height}`}
          // Capped so labels keep about the phone size on wide screens instead of growing with the column.
          className="h-auto max-h-[20rem] w-full rounded-sm bg-surface"
        >
          <rect x={stage.x} y={stage.y} width={stage.width} height={stage.height} rx={4} className="fill-ink" />
          <text
            x={stage.x + stage.width / 2}
            y={stage.y + stage.height / 2}
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-on-ink font-semibold"
            style={{ fontSize: ZONE_LABEL_SIZE }}
          >
            {t("stage")}
          </text>
          {entries.map((entry) => (
            <ZoneShape key={entry.zone.id} entry={entry} onOpenZone={onOpenZone} />
          ))}
        </svg>
      )}

      <div className="flex flex-col gap-sm">
        <h3 className="text-label-lg text-ink">{t("zonesHeading")}</h3>
        <ul className="-mx-margin-mobile divide-y divide-border md:mx-0">
          {entries.map(({ zone, option, canOpen, closedText }) => {
            const availability =
              closedText ??
              (zone.type === "SEATED"
                ? t("zoneSeatsLeft", { count: zone.availableCount })
                : t("zoneTicketsLeft", { count: zone.availableCount }));
            return (
              <li key={zone.id} className="flex items-center gap-md bg-surface p-lg">
                <ZoneSwatch color={zone.color} />
                <div className="flex min-w-0 flex-1 flex-col gap-xs">
                  <p className="text-label-lg break-words text-ink">
                    {zone.name}
                    {option && <span className="text-body-sm text-ink-subtle"> · {option.offer.ticketClass.name}</span>}
                  </p>
                  <p className="text-body-sm text-ink-muted">
                    {option && <span className="text-price-md text-ink">{formatPrice(option.offer.currentPrice)}</span>}
                    {option && " · "}
                    {availability}
                  </p>
                  {zone.type === "GA" && <p className="text-body-sm text-ink-subtle">{t("gaZoneHint")}</p>}
                </div>
                {zone.type === "SEATED" && (
                  <Button
                    variant="secondary"
                    size="compact"
                    disabled={!canOpen}
                    onClick={() => onOpenZone(zone.id)}
                    aria-label={`${t("openZone")} ${zone.name}`}
                    className="shrink-0"
                  >
                    {t("openZone")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
