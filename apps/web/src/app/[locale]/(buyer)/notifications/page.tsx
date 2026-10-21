import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { NotificationsScreen } from "@/components/notifications/notifications-screen";

export const generateMetadata = buildPageMetadata("notifications");

export default async function NotificationsPage() {
  await resolvePageLocale();
  return <NotificationsScreen />;
}
