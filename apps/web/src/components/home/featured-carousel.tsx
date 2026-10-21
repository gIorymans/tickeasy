"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface FeaturedCarouselProps {
  /** `<li>` poster cards. */
  children: ReactNode;
}

/** Scroll offsets a snap stop can rest on: one per card, capped where the strip ends. */
function measureStops(list: HTMLUListElement): number[] {
  const listLeft = list.getBoundingClientRect().left;
  const paddingStart = parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0;
  const maxScroll = list.scrollWidth - list.clientWidth;
  const stops: number[] = [];
  for (const card of Array.from(list.children)) {
    const offset = card.getBoundingClientRect().left - listLeft + list.scrollLeft - paddingStart;
    const stop = Math.max(0, Math.min(Math.round(offset), maxScroll));
    if (stops.length === 0 || stop - stops[stops.length - 1] > 1) stops.push(stop);
  }
  return stops;
}

/**
 * Horizontal featured strip. Phones swipe and see the next poster peek in; the dots under
 * the strip show where the reader is and, on any device, jump straight to a group of posters.
 */
export function FeaturedCarousel({ children }: FeaturedCarouselProps) {
  const t = useTranslations("Home");
  const listRef = useRef<HTMLUListElement>(null);
  const stopsRef = useRef<number[]>([]);
  const [pagination, setPagination] = useState({ count: 0, active: 0 });

  const updatePagination = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const stops = measureStops(list);
    stopsRef.current = stops;
    let active = 0;
    stops.forEach((stop, index) => {
      if (Math.abs(stop - list.scrollLeft) < Math.abs(stops[active] - list.scrollLeft)) active = index;
    });
    setPagination((current) =>
      current.count === stops.length && current.active === active ? current : { count: stops.length, active },
    );
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    updatePagination();
    const observer = new ResizeObserver(updatePagination);
    observer.observe(list);
    list.addEventListener("scroll", updatePagination, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", updatePagination);
    };
  }, [updatePagination]);

  function scrollToStop(index: number) {
    const list = listRef.current;
    const stop = stopsRef.current[index];
    if (!list || stop === undefined) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left: stop, behavior: reduceMotion ? "auto" : "smooth" });
  }

  return (
    <section aria-labelledby="home-featured" className="flex flex-col gap-lg">
      <h2 id="home-featured" className="text-headline-md text-ink">
        {t("featuredHeading")}
      </h2>
      <div className="flex flex-col gap-sm">
        {/* Bleeds to the screen edge on phones so the next poster peeks in from the right. */}
        <ul
          ref={listRef}
          className="scrollbar-none -mx-margin-mobile flex snap-x snap-mandatory scroll-px-margin-mobile gap-lg overflow-x-auto px-margin-mobile md:mx-0 md:scroll-px-0 md:gap-xl md:px-0"
        >
          {children}
        </ul>
        {/* Only when the strip overflows; one stop means every poster is already visible. */}
        {pagination.count > 1 && (
          <div role="group" aria-label={t("featuredPagination")} className="flex flex-wrap justify-center">
            {Array.from({ length: pagination.count }, (_, index) => {
              const isActive = index === pagination.active;
              return (
                <button
                  key={index}
                  type="button"
                  aria-label={t("featuredGoTo", { index: index + 1, total: pagination.count })}
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => scrollToStop(index)}
                  className="group inline-flex h-tap-min min-w-xl items-center justify-center rounded-sm px-xs"
                >
                  {/* The active dot is wider as well as darker, so position never rests on colour alone. */}
                  <span
                    aria-hidden
                    className={cn(
                      "block h-sm rounded-full transition-[width,background-color] duration-120 ease-out motion-reduce:transition-none",
                      isActive ? "w-xl bg-ink" : "w-sm bg-border-strong group-hover:bg-ink-subtle",
                    )}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
