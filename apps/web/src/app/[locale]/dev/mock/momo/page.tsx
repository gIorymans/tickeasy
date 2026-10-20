import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MockMomoPage } from "@/components/dev/mock-momo-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const metadata: Metadata = { title: "MoMo giả lập", robots: { index: false } };

/**
 * Dev-only stand-in for the MoMo payment page opened by the mock `pay_url`. Production builds answer
 * 404. Remove once the gateway returns real MoMo payment links.
 */
export default async function MockMomoRoute() {
  if (process.env.NODE_ENV !== "development") notFound();
  await resolvePageLocale();
  return (
    <Suspense>
      <MockMomoPage />
    </Suspense>
  );
}
