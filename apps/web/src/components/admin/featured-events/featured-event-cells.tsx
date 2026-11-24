"use client";

import { localized } from "@/lib/i18n/localized-text";
import { useLocale, useTranslations } from "next-intl";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import type { AdminStatusTone } from "@/lib/admin/status";
import type { FeaturedEventDto, FeaturedEventState } from "@/types/admin";

export const FEATURED_EVENT_TONE: Record<FeaturedEventState, AdminStatusTone> = {
  ON_SALE: "success",
  SOLD_OUT: "warning",
  SALE_PAUSED: "warning",
  CANCELLED: "danger",
  ENDED: "neutral",
};

/** States that make a pinned event a dead end for buyers (TASK 16.1 warnings). */
export function isProblemState(state: FeaturedEventState): state is Exclude<FeaturedEventState, "ON_SALE"> {
  return state !== "ON_SALE";
}

/** Event name in the current UI language. */
export function useEventName() {
  const locale = useLocale();
  return (event: FeaturedEventDto) => (localized(event.name, locale));
}

export function FeaturedEventStateTag({ state }: { state: FeaturedEventState }) {
  const t = useTranslations("AdminFeaturedEvents.states");
  return <AdminStatusTag tone={FEATURED_EVENT_TONE[state]} label={t(state)} />;
}
