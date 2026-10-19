"use client";

import { useEffect, type RefObject } from "react";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

/**
 * Focuses `targetRef` when `key` is pressed outside a text field, without modifiers.
 * Shortcuts only move focus, never take a decision (ADMIN_DESIGN.md Accessibility).
 * @param key `KeyboardEvent.key` value, e.g. "/"
 */
export function useFocusShortcut(targetRef: RefObject<HTMLElement | null>, key: string): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== key || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.defaultPrevented || isTypingTarget(event.target)) return;
      const target = targetRef.current;
      // A hidden field (e.g. behind an open dialog or on a phone layout) is not a valid target.
      if (!target || target.offsetParent === null) return;
      event.preventDefault();
      target.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [key, targetRef]);
}
