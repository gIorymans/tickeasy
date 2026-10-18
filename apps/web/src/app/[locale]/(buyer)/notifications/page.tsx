import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("notifications");

export default async function NotificationsPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="notifications" />;
}
