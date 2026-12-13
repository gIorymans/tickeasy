"use client";

import { Maximize, ZoomIn, ZoomOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, type MouseEvent } from "react";
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { layoutVenue } from "@/lib/booking/venue-layout";
import { needsZoneOutline } from "@/lib/booking/zone-color";
import { STAGE_RECT } from "@/lib/seat-layout";
import type { Seat, SeatZone } from "@/types/booking";
import { SeatShape, type SeatGlyphState } from "./seat-glyph";

/** Pointer travel (px) after which a press counts as a drag, not a seat tap. */
const DRAG_THRESHOLD = 4;
const MAX_SCALE = 3;

interface SeatMapProps {
  zones: SeatZone[];
  /** Seats of every seated zone. */
  seats: Seat[];
  /** Zones whose seats can be picked; seats of the others are drawn as unavailable. */
  openZoneIds: ReadonlySet<string>;
  selectedIds: ReadonlySet<string>;
  orphanIds: ReadonlySet<string>;
  onToggleSeat: (seat: Seat) => void;
  isLocked: boolean;
}

function seatState(
  seat: Seat,
  isOpen: boolean,
  selectedIds: ReadonlySet<string>,
  orphanIds: ReadonlySet<string>,
): SeatGlyphState {
  if (selectedIds.has(seat.id)) return "selected";
  if (!seat.isAvailable || !isOpen) return "unavailable";
  return orphanIds.has(seat.id) ? "orphan" : "available";
}

const CONTROL_CLASS =
  "inline-flex size-tap-min items-center justify-center rounded-sm border border-border-strong bg-surface text-ink transition-colors duration-120 ease-out hover:bg-neutral";

/**
 * The whole venue in one frame, laid out like the organizer's seat template: stage, every zone and
 * its seats. Zoomable (buttons, pinch, Ctrl + wheel) and draggable. 100% zoom draws seats at 28px and is also the smallest zoom, so seats never shrink
 * below the touch minimum on phones. Unavailable seats ignore taps. The grid is an image for
 * assistive technology, which uses the list mode instead.
 */
export function SeatMap({ zones, seats, openZoneIds, selectedIds, orphanIds, onToggleSeat, isLocked }: SeatMapProps) {
  const t = useTranslations("Booking.seats");
  const transformRef = useRef<ReactZoomPanPinchRef>(null);
  const pressStart = useRef<{ x: number; y: number } | null>(null);

  const layout = useMemo(() => layoutVenue(zones, seats), [zones, seats]);
  const colorOfZone = useMemo(() => new Map(zones.map((zone) => [zone.id, zone.color])), [zones]);
  const byId = useMemo(() => new Map(seats.map((seat) => [seat.id, seat])), [seats]);
  const availableCount = seats.filter((seat) => seat.isAvailable && openZoneIds.has(seat.zoneId)).length;

  const onPointerDown = (event: MouseEvent) => {
    pressStart.current = { x: event.clientX, y: event.clientY };
  };

  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    const start = pressStart.current;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRAG_THRESHOLD) return;
    const target = event.target instanceof Element ? event.target.closest("[data-seat-id]") : null;
    const seat = target ? byId.get(target.getAttribute("data-seat-id") ?? "") : undefined;
    if (!seat || isLocked) return;
    if ((!seat.isAvailable || !openZoneIds.has(seat.zoneId)) && !selectedIds.has(seat.id)) return;
    onToggleSeat(seat);
  };

  return (
    <div className="flex flex-col gap-sm">
      <div className="relative overflow-hidden rounded-sm border border-border bg-surface">
        <TransformWrapper
          ref={transformRef}
          initialScale={1}
          minScale={1}
          maxScale={MAX_SCALE}
          // Start at the stage and the first row; centre only when the venue fits the frame.
          centerZoomedOut
          limitToBounds
          doubleClick={{ disabled: true }}
          wheel={{ activationKeys: ["Control", "Meta"], step: 0.2 }}
          panning={{ velocityDisabled: true }}
        >
          <TransformComponent
            // Tall enough to show a usual venue whole; a short one gets a short frame.
            wrapperStyle={{ width: "100%", height: `min(80vh, 48rem, calc(${layout.height}px + 2 * var(--spacing-lg)))` }}
            contentStyle={{ padding: "var(--spacing-lg)", minWidth: "100%", justifyContent: "center" }}
          >
            <svg
              role="img"
              aria-label={t("mapLabel", { zones: zones.map((zone) => zone.name).join(", "), available: availableCount, total: seats.length })}
              width={layout.width}
              height={layout.height}
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              onPointerDown={onPointerDown}
              onClick={onClick}
              className="block select-none"
            >
              <rect {...STAGE_RECT} rx={4} className="fill-ink" />
              <text
                x={STAGE_RECT.x + STAGE_RECT.width / 2}
                y={STAGE_RECT.y + STAGE_RECT.height / 2}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-on-ink text-label-sm"
              >
                {t("stage")}
              </text>
              {layout.zones.map((zone) => {
                const maxLength = zone.type === "SEATED" ? 52 : 26;
                return (
                  <g key={zone.id}>
                    <rect x={zone.x} y={zone.y} width={zone.width} height={zone.height} rx={4} className="fill-surface stroke-border" />
                    <rect
                      x={zone.x + 12}
                      y={zone.y + 12}
                      width={16}
                      height={16}
                      rx={4}
                      fill={zone.color}
                      className={needsZoneOutline(zone.color) ? "stroke-ink-subtle" : undefined}
                    />
                    <text x={zone.x + 36} y={zone.y + 25} className="fill-ink text-label-sm">
                      {zone.name.length > maxLength ? `${zone.name.slice(0, maxLength)}…` : zone.name}
                    </text>
                    {zone.type === "GA" && (
                      <text x={zone.x + zone.width / 2} y={zone.y + 72} textAnchor="middle" className="fill-ink-muted text-body-sm">
                        {t("zoneTicketsLeft", { count: zone.availableCount })}
                      </text>
                    )}
                  </g>
                );
              })}
              {layout.seats.map(({ seat, x, y }) => {
                const state = seatState(seat, openZoneIds.has(seat.zoneId), selectedIds, orphanIds);
                const isTappable = !isLocked && state !== "unavailable";
                return (
                  <g key={seat.id} data-seat-id={seat.id} className={isTappable ? "cursor-pointer" : "cursor-not-allowed"}>
                    <title>{seat.label}</title>
                    <SeatShape state={state} x={x} y={y} color={colorOfZone.get(seat.zoneId) ?? null} label={seat.label} />
                  </g>
                );
              })}
            </svg>
          </TransformComponent>
        </TransformWrapper>
        <div className="absolute top-sm right-sm flex flex-col gap-xs">
          <button type="button" aria-label={t("zoomIn")} title={t("zoomIn")} className={CONTROL_CLASS} onClick={() => transformRef.current?.zoomIn(0.5)}>
            <ZoomIn aria-hidden size={20} strokeWidth={1.75} />
          </button>
          <button type="button" aria-label={t("zoomOut")} title={t("zoomOut")} className={CONTROL_CLASS} onClick={() => transformRef.current?.zoomOut(0.5)}>
            <ZoomOut aria-hidden size={20} strokeWidth={1.75} />
          </button>
          <button type="button" aria-label={t("resetZoom")} title={t("resetZoom")} className={CONTROL_CLASS} onClick={() => transformRef.current?.centerView(1)}>
            <Maximize aria-hidden size={20} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
}
