import { VoucherEditorScreen } from "@/components/organization/promotions/voucher-editor-screen";
import { buildEventTabMetadata } from "@/components/organization/org-page-metadata";
import { resolvePageLocale } from "@/i18n/page-locale";

export const instant = false;
export const generateMetadata = buildEventTabMetadata("promotions");

/** Separate organizer voucher creation page. */
export default async function Page() {
  await resolvePageLocale();
  return <VoucherEditorScreen />;
}
