import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { locale as localeParam } from "next/root-params";
import Script from "next/script";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AppProviders } from "@/components/providers/app-providers";
import { BUGLOG_PROJECT_ID } from "@/config/site";
import { resolvePageLocale } from "@/i18n/page-locale";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/cn";
import { fontVariables } from "../fonts";
import "@/styles/globals.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await resolvePageLocale();
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return {
    title: { template: `%s | ${t("siteName")}`, default: t("siteName") },
    description: t("description"),
  };
}

/**
 * Root layout and document shell. Being the root layout makes `locale` a root param, which
 * the App Shell may read without a `<Suspense>` boundary. Each area brings its own chrome:
 * `(buyer)/layout.tsx` for buyer screens, `org/layout.tsx` for the organization workspace.
 */
export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await localeParam();
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale} className={cn(fontVariables, "antialiased")}>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
        {BUGLOG_PROJECT_ID && (
          <Script
            id="buglog"
            src={`https://api.buglog.com/website/${encodeURIComponent(BUGLOG_PROJECT_ID)}/code`}
            strategy="lazyOnload"
          />
        )}
      </body>
    </html>
  );
}
