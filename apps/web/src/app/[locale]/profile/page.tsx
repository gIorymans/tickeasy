import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("profile");

export default async function ProfilePage() {
  await resolvePageLocale();
  return <PendingPage titleKey="profile" />;
}
