import { useTranslations } from "next-intl";

// Static blocks in the `border` colour; no shimmer or spinner (DESIGN.md Motion).

/** Placeholder shaped like the outcome block and the order summary. */
export function PaymentResultSkeleton() {
  const t = useTranslations("PaymentResult");

  return (
    <div role="status" className="grid gap-2xl lg:grid-cols-12 lg:gap-gutter-desktop">
      <span className="sr-only">{t("loading")}</span>
      <div aria-hidden className="flex flex-col gap-md bg-surface p-xl lg:col-span-8">
        <div className="h-xl w-2/3 rounded-sm bg-border" />
        <div className="h-lg w-full rounded-sm bg-border" />
        <div className="h-lg w-1/2 rounded-sm bg-border" />
        <div className="h-3xl w-full rounded-sm bg-border sm:w-1/3" />
      </div>
      <div aria-hidden className="flex flex-col gap-lg rounded-md bg-surface p-[20px] lg:col-span-4">
        <div className="h-lg w-1/2 rounded-sm bg-border" />
        <div className="h-md w-full rounded-sm bg-border" />
        <div className="h-md w-2/3 rounded-sm bg-border" />
      </div>
    </div>
  );
}
