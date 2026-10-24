import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { ProfileScreen } from "@/components/profile/profile-screen";

export const generateMetadata = buildPageMetadata("profile");

export default async function ProfilePage() {
  await resolvePageLocale();
  return <ProfileScreen />;
}
