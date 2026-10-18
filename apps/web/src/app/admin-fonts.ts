import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";

/**
 * Fonts of the platform admin area (ADMIN_DESIGN.md Typography). Kept apart from
 * fonts.ts so they are applied and preloaded only by the admin layout, never on buyer routes.
 */
export const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-sans",
  display: "swap",
});

export const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin", "vietnamese"],
  weight: "400",
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const adminFontVariables = `${ibmPlexSans.variable} ${ibmPlexMono.variable}`;
