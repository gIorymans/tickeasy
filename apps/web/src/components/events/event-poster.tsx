"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import { cn } from "@/lib/cn";

interface EventPosterProps {
  bannerUrl: string;
  /** Shown on the neutral fallback block when the banner is missing or fails to load. */
  categoryName: string;
  /** Responsive `sizes` hint so the optimizer serves a width close to the rendered one. */
  sizes: string;
  /** Load eagerly with high priority; only for the first poster in the initial viewport. */
  isAboveFold?: boolean;
  className?: string;
}

/**
 * 16:9 event banner. Nothing is drawn on top of the image (DESIGN.md Imagery);
 * the image is decorative because the event name is always rendered next to it.
 */
export function EventPoster({
  bannerUrl,
  categoryName,
  sizes,
  isAboveFold = false,
  className,
}: EventPosterProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showFallback = bannerUrl === "" || failedUrl === bannerUrl;

  // A server-rendered image can fail before hydration attaches `onError`; catch that on mount.
  const detectEarlyFailure = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth === 0) setFailedUrl(bannerUrl);
    },
    [bannerUrl],
  );

  return (
    <div
      className={cn(
        "relative aspect-video overflow-hidden rounded-md bg-neutral",
        // The fallback shares the page's `neutral` background, so a hairline keeps its shape visible.
        showFallback && "border border-border",
        className,
      )}
    >
      {showFallback ? (
        <span className="absolute bottom-sm left-sm line-clamp-1 text-label-sm text-ink-subtle">
          {categoryName}
        </span>
      ) : (
        <Image
          ref={detectEarlyFailure}
          src={bannerUrl}
          alt=""
          fill
          sizes={sizes}
          loading={isAboveFold ? "eager" : "lazy"}
          fetchPriority={isAboveFold ? "high" : "auto"}
          onError={() => setFailedUrl(bannerUrl)}
          className="object-cover"
        />
      )}
    </div>
  );
}
