"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Live content width of an element (0 before the first measure), for charts drawn in SVG.
 * Returns a callback ref, so the observer follows the element even when it mounts late.
 */
export function useElementWidth<Element extends HTMLElement>(): [(element: Element | null) => void, number] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((element: Element | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!element) return;
    setWidth(Math.floor(element.getBoundingClientRect().width));
    observer.current = new ResizeObserver(([entry]) => setWidth(Math.floor(entry?.contentRect.width ?? 0)));
    observer.current.observe(element);
  }, []);
  return [ref, width];
}
