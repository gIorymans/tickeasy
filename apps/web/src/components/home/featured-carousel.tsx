"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface FeaturedCarouselProps {
  heading: string;
  previousLabel: string;
  nextLabel: string;
  /** `<li>` poster cards. */
  children: ReactNode;
}

/**
 * Horizontal featured strip. Phones swipe and see the next poster peek in; desktop
 * gets prev/next buttons beside the heading since mice cannot scroll sideways easily.
 */
export function FeaturedCarousel({ heading, previousLabel, nextLabel, children }: FeaturedCarouselProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const [canScroll, setCanScroll] = useState({ previous: false, next: false });

  const updateScrollState = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    setCanScroll({
      previous: list.scrollLeft > 1,
      next: list.scrollLeft + list.clientWidth < list.scrollWidth - 1,
    });
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    updateScrollState();
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(list);
    list.addEventListener("scroll", updateScrollState, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", updateScrollState);
    };
  }, [updateScrollState]);

  function scrollByCard(direction: 1 | -1) {
    const list = listRef.current;
    const card = list?.firstElementChild as HTMLElement | null;
    if (!list || !card) return;
    const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ left: direction * (card.offsetWidth + gap), behavior: reduceMotion ? "auto" : "smooth" });
  }

  const hasOverflow = canScroll.previous || canScroll.next;

  return (
    <section aria-labelledby="home-featured" className="flex flex-col gap-lg">
      <div className="flex items-center justify-between gap-md">
        <h2 id="home-featured" className="text-headline-md text-ink">
          {heading}
        </h2>
        {hasOverflow && (
          <div className="hidden gap-sm md:flex">
            <Button
              variant="secondary"
              className="w-3xl px-0"
              aria-label={previousLabel}
              disabled={!canScroll.previous}
              onClick={() => scrollByCard(-1)}
            >
              <ChevronLeft aria-hidden size={20} />
            </Button>
            <Button
              variant="secondary"
              className="w-3xl px-0"
              aria-label={nextLabel}
              disabled={!canScroll.next}
              onClick={() => scrollByCard(1)}
            >
              <ChevronRight aria-hidden size={20} />
            </Button>
          </div>
        )}
      </div>
      {/* Bleeds to the screen edge on phones so the next poster peeks in from the right. */}
      <ul
        ref={listRef}
        className="scrollbar-none -mx-margin-mobile flex snap-x snap-mandatory scroll-px-margin-mobile gap-lg overflow-x-auto px-margin-mobile md:mx-0 md:scroll-px-0 md:gap-xl md:px-0"
      >
        {children}
      </ul>
    </section>
  );
}
