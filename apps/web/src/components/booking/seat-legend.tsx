import { useTranslations } from "next-intl";
import { needsZoneOutline } from "@/lib/booking/zone-color";
import { cn } from "@/lib/cn";
import { SeatGlyph } from "./seat-glyph";

/**
 * Seat states, always above the map (DESIGN.md seat map). Each state differs by shape or mark, not
 * by colour alone: solid zone colour, ink with a yellow number, grey with a cross, red outline.
 * @param zoneColor colour of the open zone; the overview uses a neutral sample
 */
export function SeatLegend({ zoneColor }: { zoneColor: string | null }) {
  const t = useTranslations("Booking.seats");
  const items = [
    { key: "available", glyph: <SeatGlyph state="available" color={zoneColor} /> },
    { key: "selected", glyph: <SeatGlyph state="selected" /> },
    { key: "unavailable", glyph: <SeatGlyph state="unavailable" /> },
    { key: "orphan", glyph: <SeatGlyph state="orphan" color={zoneColor} /> },
  ] as const;

  return (
    <div className="flex flex-col gap-xs">
      <h3 className="sr-only">{t("legendLabel")}</h3>
      <ul className="flex flex-wrap gap-x-lg gap-y-sm">
        {items.map((item) => (
          <li key={item.key} className="flex items-center gap-sm text-body-sm text-ink">
            {item.glyph}
            <span>{t(`legend.${item.key}`)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Square swatch of an organizer zone colour, outlined when it is too light on white. */
export function ZoneSwatch({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-lg shrink-0 rounded-sm", needsZoneOutline(color) && "border border-ink-subtle", className)}
      style={{ backgroundColor: color }}
    />
  );
}
