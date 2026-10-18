import { cache } from "react";
import type { AppLocale } from "@/i18n/routing";
import { fetchEventDetail } from "./event-detail-service";

/**
 * Request-scoped read of one event, shared by `generateMetadata`, the page and the
 * structured data so the gateway is called once per request. Not cached across requests:
 * session availability changes with every booking.
 */
export const getEventDetail = cache((locale: AppLocale, slug: string) =>
  fetchEventDetail({ locale, slug }),
);
