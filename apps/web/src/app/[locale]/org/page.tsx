import { ORG_ROUTES } from "@/config/org-routes";
import { redirect } from "@/i18n/navigation";
import { resolvePageLocale } from "@/i18n/page-locale";

// This route only redirects, so there is no App Shell to validate for instant navigation.
export const instant = false;

/** The event list is the default page of the workspace. */
export default async function OrgIndexPage() {
  const locale = await resolvePageLocale();
  redirect({ href: ORG_ROUTES.events, locale });
}
