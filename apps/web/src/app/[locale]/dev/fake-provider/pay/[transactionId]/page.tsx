import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FakeProviderPayPage } from "@/components/dev/fake-provider-pay-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const metadata: Metadata = { title: "Cổng thanh toán giả lập", robots: { index: false } };

/**
 * Dev-only checkout page of the Payment `FAKE_PROVIDER`, opened by the `payUrl` it returns
 * (`PAYMENT_FAKE_PROVIDER_PAY_URL_BASE`). Production builds answer 404.
 */
export default async function FakeProviderPayRoute({ params }: { params: Promise<{ transactionId: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  await resolvePageLocale();
  const { transactionId } = await params;
  return (
    <Suspense>
      <FakeProviderPayPage transactionId={transactionId} />
    </Suspense>
  );
}
