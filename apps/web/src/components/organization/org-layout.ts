/*
 * Sticky offsets of the workspace chrome: `header-height` (56px) from ORGANIZATION_DESIGN.md plus
 * the header's 1px bottom border, so a stuck row never covers that border.
 */

/** Height of the organization header, without its bottom border. */
export const ORG_HEADER_HEIGHT_CLASS = "h-header-height";

/** Sticky top offset of anything that sticks just below the organization header. */
export const ORG_BELOW_HEADER_TOP_CLASS = "top-[calc(var(--spacing-header-height)+1px)]";

/** Sticky top offset below the header and the event tab row (`event-tab`, 44px, plus its border). */
export const ORG_BELOW_EVENT_TABS_TOP_CLASS =
  "top-[calc(var(--spacing-header-height)+var(--spacing-tap-min)+2px)]";
