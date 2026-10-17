import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { locale as localeParam } from "next/root-params";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BottomNav } from "@/components/layout/bottom-nav";
import { BOTTOM_NAV_OFFSET_CLASS, MAIN_CONTENT_ID } from "@/components/layout/layout-constants";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { AppProviders } from "@/components/providers/app-providers";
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
 * Root layout and document shell shared by every buyer screen: header, footer
 * and phone tab bar. Being the root layout makes `locale` a root param, which
 * the App Shell may read without a `<Suspense>` boundary.
 */
export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await localeParam();
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale} className={cn(fontVariables, "antialiased")}>
      <body className={cn("flex min-h-dvh flex-col", BOTTOM_NAV_OFFSET_CLASS)}>
        <NextIntlClientProvider>
          <AppProviders>
            <SiteHeader />
            <main id={MAIN_CONTENT_ID} className="flex-1">
              {children}
            </main>
            <SiteFooter />
            <BottomNav />
          </AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
