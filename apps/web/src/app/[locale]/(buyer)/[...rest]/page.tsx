import { notFound } from "next/navigation";

// This route only ever renders the 404, so there is no App Shell to validate for instant navigation.
export const instant = false;

/** Sends unknown localized paths to `[locale]/not-found.tsx` so the 404 keeps the shell. */
export default function CatchAllPage() {
  notFound();
}
