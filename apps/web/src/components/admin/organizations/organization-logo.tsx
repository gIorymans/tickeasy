"use client";

import Image from "next/image";
import { useState } from "react";

const LOGO_SIZE = 24;

/**
 * Organization logo, 24px square with `sm` radius, shown next to the name on the detail page only
 * (ADMIN_DESIGN.md: never in tables). A missing or broken image falls back to the first letter.
 */
export function OrganizationLogo({ url, name, alt }: { url: string | null; name: string; alt: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (url && failedUrl !== url) {
    return (
      <Image
        src={url}
        alt={alt}
        width={LOGO_SIZE}
        height={LOGO_SIZE}
        onError={() => setFailedUrl(url)}
        className="size-6 shrink-0 rounded-admin-sm border border-admin-border object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="inline-flex size-6 shrink-0 items-center justify-center rounded-admin-sm bg-admin-surface-sunken text-admin-label-sm text-admin-ink-muted"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
