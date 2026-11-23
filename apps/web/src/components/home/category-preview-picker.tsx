"use client";

import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { InlineError } from "@/components/feedback/inline-error";
import { RefreshButton } from "@/components/feedback/refresh-button";
import { ButtonLink } from "@/components/ui/button-link";
import { FilterChip } from "@/components/ui/filter-chip";
import { ROUTES, SEARCH_CATEGORY_PARAM } from "@/config/routes";
import type { Category, EventSummary } from "@/types/catalog";
import { cn } from "@/lib/cn";
import { FeaturedEventCard } from "./featured-event-card";

export interface CategoryPreview {
  category: Category;
  /** Next upcoming events of the category, or null when they could not be loaded. */
  events: EventSummary[] | null;
}

const PANEL_ID = "home-category-preview";

/**
 * Horizontal category chips. The picked chip (the first by default) shows that category's next
 * events as posters, with "Show more" opening the search page filtered by the category.
 */
export function CategoryPreviewPicker({ previews }: { previews: CategoryPreview[] }) {
  const t = useTranslations("Home");
  const [selectedId, setSelectedId] = useState(previews[0].category.id);
  const selected = previews.find((preview) => preview.category.id === selectedId) ?? previews[0];
  const { category, events } = selected;
  const chipsRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({
    canScrollBack: false,
    canScrollForward: false,
  });

  // Arrows replace the scrollbar on wide screens; each shows only while chips are hidden on its side.
  const updateEdges = useCallback(() => {
    const list = chipsRef.current;
    if (!list) return;
    const canScrollBack = list.scrollLeft > 1;
    const canScrollForward = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
    setEdges((current) =>
      current.canScrollBack === canScrollBack && current.canScrollForward === canScrollForward
        ? current
        : { canScrollBack, canScrollForward },
    );
  }, []);

  useEffect(() => {
    const list = chipsRef.current;
    if (!list) return;
    updateEdges();
    const observer = new ResizeObserver(updateEdges);
    observer.observe(list);
    list.addEventListener("scroll", updateEdges, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", updateEdges);
    };
  }, [updateEdges]);

  function scrollChips(direction: 1 | -1) {
    const list = chipsRef.current;
    if (!list) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({
      left: direction * list.clientWidth * 0.8,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  return (
    <div className="flex flex-col gap-lg">
      {/* Named group: each FilterChip uses a plain `group` for its own hover border. */}
      <div className="group/chips relative">
        {edges.canScrollBack && (
          <ChipScrollButton side="start" label={t("categoryScrollBack")} onClick={() => scrollChips(-1)}>
            <ChevronLeft aria-hidden size={20} strokeWidth={1.75} />
          </ChipScrollButton>
        )}
        <ul
          ref={chipsRef}
          aria-label={t("categoryPickerLabel")}
          className="scrollbar-none -mx-margin-mobile flex gap-sm overflow-x-auto px-margin-mobile md:mx-0 md:px-0"
        >
          {previews.map((preview) => (
            <li key={preview.category.id} className="shrink-0">
              <FilterChip
                isSelected={preview.category.id === category.id}
                aria-controls={PANEL_ID}
                onClick={() => setSelectedId(preview.category.id)}
              >
                {preview.category.name}
              </FilterChip>
            </li>
          ))}
        </ul>
        {edges.canScrollForward && (
          <ChipScrollButton side="end" label={t("categoryScrollForward")} onClick={() => scrollChips(1)}>
            <ChevronRight aria-hidden size={20} strokeWidth={1.75} />
          </ChipScrollButton>
        )}
      </div>

      <div id={PANEL_ID} className="flex flex-col gap-lg">
        {events === null && (
          <InlineError
            message={t("categoryEventsError")}
            action={<RefreshButton pendingLabel={t("retrying")}>{t("retry")}</RefreshButton>}
          />
        )}

        {events?.length === 0 && (
          <p className="bg-surface p-lg text-body-md text-ink">{t("categoryEmpty", { category: category.name })}</p>
        )}

        {events && events.length > 0 && (
          <>
            {/* Phones swipe with the next poster peeking in, like the featured strip; wider screens show a row. */}
            <ul className="scrollbar-none -mx-margin-mobile flex snap-x snap-mandatory scroll-px-margin-mobile gap-lg overflow-x-auto px-margin-mobile md:mx-0 md:grid md:grid-cols-3 md:gap-xl md:overflow-visible md:px-0">
              {events.map((event) => (
                <li key={event.id} className="w-[85%] shrink-0 snap-start md:w-auto">
                  <FeaturedEventCard event={event} isAboveFold={false} />
                </li>
              ))}
            </ul>
            <ButtonLink
              href={{
                pathname: ROUTES.search,
                query: {
                  [SEARCH_CATEGORY_PARAM]: category.slug,
                },
              }}
              variant="secondary"
              aria-label={t("categoryShowMoreLabel", {
                category: category.name,
              })}
              className="self-center"
            >
              {t("categoryShowMore")}
              <ArrowRight aria-hidden size={20} strokeWidth={1.75} />
            </ButtonLink>
          </>
        )}
      </div>
    </div>
  );
}

interface ChipScrollButtonProps {
  side: "start" | "end";
  label: string;
  onClick: () => void;
  children: ReactNode;
}

/** Desktop-only arrow; phones swipe the chip row instead. */
function ChipScrollButton({ side, label, onClick, children }: ChipScrollButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        // Same 36px box as the chips; floats over the row edge so hiding it never shifts the chips.
        // Transparent with no border, so the chip beneath stays readable; only a faint icon shows.
        "absolute top-1/2 hidden size-[36px] -translate-y-1/2 items-center justify-center rounded-sm bg-transparent text-ink-subtle md:inline-flex",
        // Hidden until the row is hovered (or the arrow is focused by keyboard), then fades in;
        // hovering the arrow itself adds a faint translucent backdrop.
        "opacity-0 transition-[opacity,background-color,color] duration-120 ease-out group-hover/chips:opacity-100 hover:bg-ink/10 hover:text-ink focus-visible:opacity-100 motion-reduce:transition-none",
        side === "start" ? "left-0" : "right-0",
      )}
    >
      {children}
    </button>
  );
}
