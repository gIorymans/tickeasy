import { notFound } from "next/navigation";

// This route only ever renders the 404, so there is no App Shell to validate for instant navigation.
export const instant = false;

/** Sends unknown admin paths to `admin/not-found.tsx` so the 404 keeps the admin chrome. */
export default function AdminCatchAllPage() {
  notFound();
}
