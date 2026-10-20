"use client";

import { useRef, type ReactNode, type RefObject } from "react";

/** Same breakpoint as Tailwind `lg`, where the order summary moves to the right column. */
export const SUMMARY_DESKTOP_QUERY = "(min-width: 1024px)";

/**
 * Desktop right column (4/12) of steps 2 and 3. Sticks below the header and the hold timer and
 * scrolls on its own when taller than the window, so the step's button stays reachable. The outer
 * half of each stub notch is clipped: it has the page colour anyway.
 */
export function StickySummaryAside({ children }: { children: ReactNode }) {
  return (
    <aside className="lg:col-span-4">
      <div className="sticky top-[calc(var(--spacing-4xl)+56px+var(--spacing-xl))] max-h-[calc(100dvh-var(--spacing-4xl)-56px-var(--spacing-xl)*2)] overflow-x-hidden overflow-y-auto">
        {children}
      </div>
    </aside>
  );
}

/** Ref of the in-page order summary on phones and the bottom bar action that brings it into view. */
export function useSummaryAnchor() {
  const ref = useRef<HTMLDivElement>(null);
  const show = () => {
    ref.current?.scrollIntoView({ block: "start" });
    ref.current?.focus({ preventScroll: true });
  };
  return { ref, show };
}

interface MobileSummaryAnchorProps {
  id: string;
  anchorRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

/**
 * Phones and tablets: the order summary inside the page, focusable so the bottom bar summary
 * button can move focus to it; scrolled clear of the header and the hold timer.
 */
export function MobileSummaryAnchor({ id, anchorRef, children }: MobileSummaryAnchorProps) {
  return (
    <div
      id={id}
      ref={anchorRef}
      tabIndex={-1}
      className="scroll-mt-[calc(var(--spacing-4xl)+56px+var(--spacing-md))] outline-none"
    >
      {children}
    </div>
  );
}
