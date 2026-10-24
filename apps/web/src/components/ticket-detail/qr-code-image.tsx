"use client";

import { useMemo } from "react";
import { qrMatrixPath } from "@/lib/tickets/dynamic-qr";

/**
 * The QR code as an SVG: dark modules in `ink` on white, square, sharp edges, scaled to its box.
 * The quiet zone comes from the white padding of the frame around it. The payload is a ticket id,
 * a step and a signature (under 100 characters), well within what a QR code holds.
 */
export function QrCodeImage({ payload, label }: { payload: string; label: string }) {
  const matrix = useMemo(() => qrMatrixPath(payload), [payload]);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${matrix.size} ${matrix.size}`}
      shapeRendering="crispEdges"
      className="block size-full bg-surface"
    >
      <path d={matrix.path} className="fill-ink" />
    </svg>
  );
}
