import { useTranslations } from "next-intl";
import { Container } from "@/components/layout/container";

// Static blocks in the `border` colour; no shimmer (DESIGN.md Motion).

/** Placeholder shaped like the event detail page while the event loads. */
export function EventDetailSkeleton() {
  const t = useTranslations("EventDetail");

  return (
    <Container className="pb-3xl md:pt-xl lg:pt-2xl">
      <div role="status" className="grid gap-2xl lg:grid-cols-12 lg:gap-gutter-desktop">
        <span className="sr-only">{t("loading")}</span>
        <div aria-hidden className="flex min-w-0 flex-col gap-xl lg:col-span-8">
          <div className="-mx-margin-mobile aspect-video bg-border md:mx-0 md:rounded-md" />
          <div className="flex flex-col gap-sm">
            <div className="h-xl w-full rounded-sm bg-border" />
            <div className="h-xl w-2/3 rounded-sm bg-border" />
            <div className="h-lg w-1/3 rounded-sm bg-border" />
          </div>
          <div className="flex flex-col gap-sm">
            <div className="h-lg w-1/2 rounded-sm bg-border" />
            <div className="h-lg w-3/4 rounded-sm bg-border" />
          </div>
          <div className="flex flex-col gap-sm">
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-[60px] rounded-sm bg-border" />
            ))}
          </div>
        </div>
        <div aria-hidden className="hidden lg:col-span-4 lg:block">
          <div className="h-[280px] rounded-md bg-border" />
        </div>
      </div>
    </Container>
  );
}
