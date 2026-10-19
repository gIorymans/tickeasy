import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["vi", "en"],
  defaultLocale: "vi",
  // Vietnamese URLs stay unprefixed; English pages live under /en.
  localePrefix: "as-needed",
  // The design requires Vietnamese by default, so the browser language must not override it.
  localeDetection: false,
});

export type AppLocale = (typeof routing.locales)[number];
