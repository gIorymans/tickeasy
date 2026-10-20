/** Id of the `<main>` element, target of the skip link. */
export const MAIN_CONTENT_ID = "main-content";

/**
 * Id of the empty slot at the bottom of the sticky header. The booking hold timer is rendered
 * into it, so it sticks right under the header together with it (DESIGN.md Layout, booking).
 */
export const HEADER_SLOT_ID = "site-header-slot";

/**
 * Space reserved at the bottom of phone layouts so content is not hidden by the tab bar.
 * A page with a fixed purchase bar (`data-sticky-bar`, event detail) also reserves the bar
 * height below 1024px, where the bar is shown.
 */
export const BOTTOM_NAV_OFFSET_CLASS = [
  "pb-[calc(var(--spacing-4xl)+env(safe-area-inset-bottom))] md:pb-0",
  "has-[[data-sticky-bar]]:pb-[calc(var(--spacing-4xl)+var(--spacing-sticky-bar)+env(safe-area-inset-bottom))]",
  "md:has-[[data-sticky-bar]]:pb-[calc(var(--spacing-sticky-bar)+env(safe-area-inset-bottom))]",
  "lg:has-[[data-sticky-bar]]:pb-0",
].join(" ");
