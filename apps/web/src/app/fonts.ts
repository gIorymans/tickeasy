import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";

export const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

export const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  weight: "500",
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const fontVariables = `${plusJakartaSans.variable} ${jetBrainsMono.variable}`;
