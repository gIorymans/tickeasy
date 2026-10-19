// Static blocks in the `border` colour; no shimmer (DESIGN.md Motion).

const DEFAULT_ROWS = 3;

interface EventRowsSkeletonProps {
  /** Announced to screen readers while the list loads. */
  label: string;
  rows?: number;
}

/** Placeholder shaped like `EventRow` while a list of events loads. */
export function EventRowsSkeleton({ label, rows = DEFAULT_ROWS }: EventRowsSkeletonProps) {
  return (
    <div role="status" className="-mx-margin-mobile flex flex-col gap-px md:mx-0">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden
          className="grid grid-cols-[64px_112px_minmax(0,1fr)] gap-md bg-surface p-lg md:grid-cols-[64px_200px_minmax(0,1fr)] md:gap-lg"
        >
          <div className="h-[76px] rounded-sm bg-border" />
          <div className="aspect-video rounded-md bg-border" />
          <div className="flex flex-col gap-sm">
            <div className="h-lg w-full rounded-sm bg-border" />
            <div className="h-lg w-2/3 rounded-sm bg-border" />
          </div>
        </div>
      ))}
    </div>
  );
}
