"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { matchesPathPrefix } from "@/config/routes";
import { routing } from "@/i18n/routing";

/** `/en/booking/x` → `/booking/x`; Vietnamese paths have no prefix. */
function stripLocale(pathname: string): string {
  const [, first] = pathname.split("/");
  if (!routing.locales.some((locale) => locale === first)) return pathname;
  const rest = pathname.slice((first?.length ?? 0) + 1);
  return rest === "" ? "/" : rest;
}

/** The anchor a click would follow inside the app, or null when it is not a plain navigation. */
function internalLinkOf(event: MouseEvent): URL | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download")) return null;
  if (anchor.target && anchor.target !== "_self") return null;
  const url = new URL(anchor.href, window.location.href);
  // Other sites unload the page, which the beforeunload prompt already covers.
  return url.origin === window.location.origin ? url : null;
}

export interface LeaveGuard {
  /** Path the buyer tried to open while the guard is on; null when no confirmation is pending. */
  pendingHref: string | null;
  confirmLeave: () => void;
  stay: () => void;
}

/**
 * Asks before the buyer leaves the booking flow while tickets are held (TASKS 07, item 5). Reloads,
 * closing the tab and other sites get the browser's own prompt; links inside the app open a
 * confirmation instead. Moving between the steps of the same flow is not interrupted.
 * The browser Back button cannot be intercepted by the App Router and is not covered.
 * @param isActive true while a hold is counting down
 * @param flowPrefix locale-free prefix of the flow, e.g. `/booking/{sessionId}`
 */
export function useLeaveGuard(isActive: boolean, flowPrefix: string): LeaveGuard {
  const router = useRouter();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    if (!isActive) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const url = internalLinkOf(event);
      if (!url) return;
      const samePage = url.pathname === window.location.pathname && url.search === window.location.search;
      if (samePage || matchesPathPrefix(stripLocale(url.pathname), flowPrefix)) return;
      // Captured on window, before React's root listener, so the Link never starts navigating.
      event.preventDefault();
      event.stopPropagation();
      setPendingHref(`${url.pathname}${url.search}${url.hash}`);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [isActive, flowPrefix]);

  return {
    pendingHref: isActive ? pendingHref : null,
    confirmLeave: () => {
      if (pendingHref) router.push(pendingHref);
      setPendingHref(null);
    },
    stay: () => setPendingHref(null),
  };
}
