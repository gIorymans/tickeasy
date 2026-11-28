"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * Round avatar of the account button in a header: the uploaded photo, or the initial of the name
 * while there is none or it fails to load. Decorative, the button carries the account name.
 */
export function AccountAvatar({ name, imageUrl }: { name: string; imageUrl: string | null }) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const initial = name.trim().charAt(0).toUpperCase();
  const hasPhoto = Boolean(imageUrl) && imageUrl !== brokenUrl;

  // The dark fill is only for the initial: behind a photo it bleeds through the anti-aliased edge.
  return (
    <span
      aria-hidden
      className={
        hasPhoto
          ? "inline-flex size-2xl shrink-0 rounded-full"
          : "inline-flex size-2xl shrink-0 items-center justify-center rounded-full bg-ink text-label-md text-on-ink"
      }
    >
      {hasPhoto && imageUrl ? (
        <Image
          unoptimized
          src={imageUrl}
          alt=""
          width={32}
          height={32}
          className="size-full rounded-full object-cover"
          onError={() => setBrokenUrl(imageUrl)}
        />
      ) : (
        initial
      )}
    </span>
  );
}
