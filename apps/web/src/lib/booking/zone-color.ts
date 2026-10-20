// Zone colours are picked by the organizer (`seat_maps.zones[].color`), so the buyer map checks
// their contrast at runtime (DESIGN.md Components, seat map).

/** Below this contrast ratio on white, available seats of the zone get a 1px `ink-subtle` outline. */
const MIN_ZONE_CONTRAST = 3;

function parseHex(hex: string): [number, number, number] | null {
  const value = hex.trim().replace(/^#/, "");
  const full = value.length === 3 ? value.replace(/./g, (digit) => digit + digit) : value;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16)) as [number, number, number];
}

/** WCAG relative luminance of an sRGB colour. */
function luminance([red, green, blue]: [number, number, number]): number {
  const channel = (value: number) => {
    const ratio = value / 255;
    return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

/**
 * True when a zone colour is too light to stand out on white without an outline.
 * Unreadable colours also get the outline.
 * @param hex organizer colour, e.g. `#7A3FC4`
 */
export function needsZoneOutline(hex: string): boolean {
  const rgb = parseHex(hex);
  if (!rgb) return true;
  const contrastOnWhite = 1.05 / (luminance(rgb) + 0.05);
  return contrastOnWhite < MIN_ZONE_CONTRAST;
}
