"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { Suspense, useState, type ReactNode } from "react";
import { I18nProvider, RouterProvider } from "react-aria-components";
import { useSessionEndWatcher } from "@/hooks/use-session-end-watcher";
import { getPathname, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

const ARIA_LOCALE: Record<AppLocale, string> = { vi: "vi-VN", en: "en-US" };

function SessionEndWatcher() {
  useSessionEndWatcher();
  return null;
}

/**
 * Client-side providers: React Query with global session-end handling, and
 * react-aria routing and locale bound to next-intl.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const router = useRouter();
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true } } }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale={ARIA_LOCALE[locale]}>
        <RouterProvider
          navigate={(href) => router.push(href)}
          useHref={(href) => getPathname({ href, locale })}
        >
          {/* Reads the pathname, which suspends on routes with a runtime param. */}
          <Suspense fallback={null}>
            <SessionEndWatcher />
          </Suspense>
          {children}
        </RouterProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
