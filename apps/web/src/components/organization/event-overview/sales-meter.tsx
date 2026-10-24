import { overviewRatio } from "@/lib/organization/event-overview";

/** Unanimated ledger progress meter, with the same value exposed to assistive technology. */
export function SalesMeter({ value, total, label }: { value: number; total: number; label: string }) {
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={Math.max(total, 1)} aria-valuenow={Math.min(value, total)} className="h-[6px] w-full overflow-hidden rounded-full bg-border">
    <div className="h-full rounded-full bg-ink" style={{ width: `${overviewRatio(value, total) * 100}%` }} />
  </div>;
}
