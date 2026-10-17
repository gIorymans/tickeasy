import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("orders");

export default async function OrdersPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="orders" />;
}
