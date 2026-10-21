import { SkeletonBlock } from "../ui/skeleton-block";

/** Static ledger-shaped placeholders, no shimmer or animated numbers. */
export function EventListSkeleton({ label }: { label: string }) {
  return <div role="status" aria-label={label} className="flex flex-col gap-lg">
    <span className="sr-only">{label}</span>
    {[0, 1, 2].map((row) => <div key={row} aria-hidden className="flex gap-lg bg-surface p-lg">
      <SkeletonBlock className="h-4xl w-4xl shrink-0" />
      <div className="flex flex-1 flex-col gap-md"><SkeletonBlock className="h-xl w-3/4" /><SkeletonBlock className="h-lg w-1/2" /><SkeletonBlock className="h-lg w-1/3" /></div>
    </div>)}
  </div>;
}
