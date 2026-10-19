import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DevMockPanel } from "@/components/dev/dev-mock-panel";
import { resolvePageLocale } from "@/i18n/page-locale";

export const metadata: Metadata = { title: "Dev mock", robots: { index: false } };

/**
 * Dev-only mock sign-in: one click signs in, picks the organization role and opens the workspace.
 * Production builds answer 404. Remove this route once the real sign-in (buyer TASK 05) and the
 * backend are in place.
 */
export default async function DevMockPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  await resolvePageLocale();
  return <DevMockPanel />;
}
