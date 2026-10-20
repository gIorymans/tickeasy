"use client";

import { Maximize, ZoomIn, ZoomOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, type MouseEvent } from "react";
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import type { Seat, SeatZone } from "@/types/booking";
import { SEAT_PITCH, SEAT_SIZE, SeatShape, type SeatGlyphState } from "./seat-glyph";

/** Width of the row letters on the left, in map units. */
const ROW_LABEL_WIDTH = 28;
/** Height of the stage strip above the first row. */
const STAGE_HEIGHT = 28;
const STAGE_GAP = 16;
/** Pointer travel (px) after which a press counts as a drag, not a seat tap. */
const DRAG_THRESHOLD = 4;
const MAX_SCALE = 3;

interface SeatMapProps {
  zone: SeatZone;
  seats: Seat[];
  selectedIds: ReadonlySet<string>;
  orphanIds: ReadonlySet<string>;
  onToggleSeat: (seat: Seat) => void;
  isLocked: boolean;
}

function seatState(seat: Seat, selectedIds: ReadonlySet<string>, orphanIds: ReadonlySet<string>): SeatGlyphState {
  if (selectedIds.has(seat.id)) return "selected";
  if (!seat.isAvailable) return "unavailable";
  return orphanIds.has(seat.id) ? "orphan" : "available";
}

const CONTROL_CLASS =
  "inline-flex size-tap-min items-center justify-center rounded-sm border border-border-strong bg-surface text-ink transition-colors duration-120 ease-out hover:bg-neutral";

/**
 * Tier two of the seat map: the seat grid of one zone, zoomable (buttons, pinch, Ctrl + wheel) and
 * draggable. 100% zoom draws seats at 28px and is also the smallest zoom, so seats never shrink
 * below the touch minimum on phones. Unavailable seats ignore taps. The grid is an image for
 * assistive technology, which uses the list mode instead.
 */
export function SeatMap({ zone, seats, selectedIds, orphanIds, onToggleSeat, isLocked }: SeatMapProps) {
  const t = useTranslations("Booking.seats");
  const transformRef = useRef<ReactZoomPanPinchRef>(null);
  const pressStart = useRef<{ x: number; y: number } | null>(null);

  const layout = useMemo(() => {
    const maxX = Math.max(0, ...seats.map((seat) => seat.x));
    const rows = new Map<number, string>();
    for (const seat of seats) rows.set(seat.y, seat.row);
    const maxY = Math.max(0, ...rows.keys());
    return {
      width: ROW_LABEL_WIDTH + (maxX + 1) * SEAT_PITCH,
      height: STAGE_HEIGHT + STAGE_GAP + (maxY + 1) * SEAT_PITCH,
      rows: [...rows.entries()].sort((a, b) => a[0] - b[0]),
    };
  }, [seats]);

  const byId = useMemo(() => new Map(seats.map((seat) => [seat.id, seat])), [seats]);
  const availableCount = seats.filter((seat) => seat.isAvailable).length;

  const onPointerDown = (event: MouseEvent) => {
    pressStart.current = { x: event.clientX, y: event.clientY };
  };

  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    const start = pressStart.current;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRAG_THRESHOLD) return;
    const target = event.target instanceof Element ? event.target.closest("[data-seat-id]") : null;
    const seat = target ? byId.get(target.getAttribute("data-seat-id") ?? "") : undefined;
    if (!seat || isLocked) return;
    if (!seat.isAvailable && !selectedIds.has(seat.id)) return;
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
          // Start at the first row and the row letters; centre only when the zone fits the frame.
          centerZoomedOut
          limitToBounds
          doubleClick={{ disabled: true }}
          wheel={{ activationKeys: ["Control", "Meta"], step: 0.2 }}
          panning={{ velocityDisabled: true }}
        >
          <TransformComponent
            // A short zone gets a short frame instead of empty space under its last row.
            wrapperStyle={{ width: "100%", height: `min(60vh, 28rem, calc(${layout.height}px + 2 * var(--spacing-lg)))` }}
            contentStyle={{ padding: "var(--spacing-lg)" }}
          >
            <svg
              role="img"
              aria-label={t("mapLabel", { zone: zone.name, available: availableCount, total: seats.length })}
              width={layout.width}
              height={layout.height}
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              onPointerDown={onPointerDown}
              onClick={onClick}
              className="block select-none"
            >
              <rect x={ROW_LABEL_WIDTH} y={0} width={layout.width - ROW_LABEL_WIDTH} height={STAGE_HEIGHT} rx={4} className="fill-ink" />
              <text
                x={ROW_LABEL_WIDTH + (layout.width - ROW_LABEL_WIDTH) / 2}
                y={STAGE_HEIGHT / 2}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-on-ink text-label-sm"
              >
                {t("stage")}
              </text>
              {layout.rows.map(([y, row]) => (
                <text
                  key={row}
                  x={ROW_LABEL_WIDTH / 2 - 4}
                  y={STAGE_HEIGHT + STAGE_GAP + y * SEAT_PITCH + SEAT_SIZE / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-ink-subtle text-label-sm"
                >
                  {row}
                </text>
              ))}
              {seats.map((seat) => {
                const state = seatState(seat, selectedIds, orphanIds);
                const isTappable = !isLocked && (seat.isAvailable || state === "selected");
                return (
                  <g key={seat.id} data-seat-id={seat.id} className={isTappable ? "cursor-pointer" : "cursor-not-allowed"}>
                    <SeatShape
                      state={state}
                      x={ROW_LABEL_WIDTH + seat.x * SEAT_PITCH}
                      y={STAGE_HEIGHT + STAGE_GAP + seat.y * SEAT_PITCH}
                      color={zone.color}
                      label={String(seat.col)}
                    />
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
      <p className="text-body-sm text-ink-subtle">{t("panHint")}</p>
    </div>
  );
}
