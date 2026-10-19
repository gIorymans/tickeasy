import { adminFontVariables } from "@/app/admin-fonts";
import { cn } from "@/lib/cn";

/**
 * Root class of every admin overlay (popover, menu, drawer, dialog). Overlays are portalled to
 * `<body>`, outside the `data-surface="admin"` element, so they bring the IBM Plex font variables
 * and the admin base text style with them instead of falling back to the buyer font.
 */
export const ADMIN_OVERLAY_ROOT_CLASS = cn(
  adminFontVariables,
  "font-admin-sans text-admin-body-md text-admin-ink",
);
