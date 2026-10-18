import { cn } from "@/lib/cn";

/** Static placeholder block in the `border` colour; no shimmer (ORGANIZATION_DESIGN.md, loading). */
export function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden className={cn("rounded-sm bg-border", className)} />;
}
