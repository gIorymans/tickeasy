import { needsZoneOutline } from "@/lib/booking/zone-color";
import { cn } from "@/lib/cn";

/** Seat size on the map at 100% zoom (DESIGN.md `seat`: at least 28px on phones). */
export const SEAT_SIZE = 28;
/** Distance between two seat origins, seat plus a 6px gap. */
export const SEAT_PITCH = 34;

export type SeatGlyphState = "available" | "selected" | "unavailable" | "orphan";

interface SeatShapeProps {
  state: SeatGlyphState;
  x: number;
  y: number;
  /** Zone colour for available and orphan seats; null draws the neutral legend sample. */
  color: string | null;
  /** Shown on selected seats in yellow, e.g. the seat number. */
  label?: string;
}

/**
 * One seat drawn in SVG units. Available: solid zone colour (outlined when the colour is light).
 * Selected: ink with a yellow number. Unavailable: grey with a small cross. Orphan: the available
 * seat with a 2px `danger` outline.
 */
export function SeatShape({ state, x, y, color, label }: SeatShapeProps) {
  const isEmpty = state === "available" || state === "orphan";
  const outline = isEmpty && (color === null || needsZoneOutline(color));
  const inset = state === "orphan" ? 1 : outline ? 0.5 : 0;

  return (
    <>
      <rect
        x={x + inset}
        y={y + inset}
        width={SEAT_SIZE - inset * 2}
        height={SEAT_SIZE - inset * 2}
        rx={4}
        className={cn(
          state === "selected" && "fill-ink",
          state === "unavailable" && "fill-seat-unavailable",
          isEmpty && color === null && "fill-surface",
          outline && "stroke-ink-subtle",
          state === "orphan" && "stroke-danger",
        )}
        strokeWidth={state === "orphan" ? 2 : outline ? 1 : 0}
        style={isEmpty && color !== null ? { fill: color } : undefined}
      />
      {state === "unavailable" && (
        <path
          d={`M${x + 10} ${y + 10}L${x + 18} ${y + 18}M${x + 18} ${y + 10}L${x + 10} ${y + 18}`}
          className="stroke-ink-muted"
          strokeWidth={1.75}
          strokeLinecap="round"
        />
      )}
      {state === "selected" && label && (
        <text
          x={x + SEAT_SIZE / 2}
          y={y + SEAT_SIZE / 2}
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-primary text-label-sm"
        >
          {label}
        </text>
      )}
    </>
  );
}

/** A seat as a 20px legend sample, drawn the same way as on the map. */
export function SeatGlyph({ state, color = null }: { state: SeatGlyphState; color?: string | null }) {
  return (
    <svg aria-hidden width={20} height={20} viewBox={`0 0 ${SEAT_SIZE} ${SEAT_SIZE}`} className="shrink-0">
      <SeatShape state={state} x={0} y={0} color={color} label={state === "selected" ? "5" : undefined} />
    </svg>
  );
}
