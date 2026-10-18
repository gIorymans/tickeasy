import { notFound } from "next/navigation";

// This route only ever renders the 404, so there is no App Shell to validate for instant navigation.
export const instant = false;

/** Sends unknown workspace paths to `org/not-found.tsx` so the 404 keeps the workspace chrome. */
export default function OrgCatchAllPage() {
  notFound();
}
