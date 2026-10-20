/**
 * Support contact shown in the footer. Values come from the environment because
 * the official hotline and mailbox are not defined in the project documents yet.
 */
export const SUPPORT_CONTACT = {
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? null,
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? null,
} as const;

/**
 * Public origin of the web app (e.g. `https://tickeasy.vn`), used for absolute URLs in
 * Open Graph tags and structured data. Null until configured; relative URLs are used then.
 */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || null;

/**
 * Browser key for Google Maps (Static Maps and Maps JavaScript API). Without it the venue
 * section shows the address and the "Chỉ đường" link only.
 */
export const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || null;

/** Public REST key for organizer venue autocomplete and place details. */
export const GOONG_API_KEY = process.env.NEXT_PUBLIC_GOONG_API_KEY || null;

/** Public Maptiles key, separate from the Goong REST key. */
export const GOONG_MAPTILES_KEY = process.env.NEXT_PUBLIC_GOONG_MAPTILES_KEY || null;
