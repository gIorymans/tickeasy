import { buildAdminPageMetadata } from "@/components/admin/admin-page-metadata";
import { EventsOnSalePage } from "@/components/admin/events-on-sale/events-on-sale-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildAdminPageMetadata("eventsOnSale");
export const instant = false;

/** Screen Sự kiện đang bán: published events, sales running or paused. */
export default async function Page() {
  await resolvePageLocale();
  return <EventsOnSalePage />;
}
