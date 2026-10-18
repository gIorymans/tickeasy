import { ORG_ROUTES } from "@/config/org-routes";
import { redirect } from "@/i18n/navigation";
import { resolvePageLocale } from "@/i18n/page-locale";

/** The event list is the default page of the workspace. */
export default async function OrgIndexPage() {
  const locale = await resolvePageLocale();
  redirect({ href: ORG_ROUTES.events, locale });
}
