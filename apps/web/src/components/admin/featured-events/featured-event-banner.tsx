"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState } from "react";

const WIDTH = 96;
const HEIGHT = 54;

/**
 * Banner thumbnail, 16:9 and 96px wide (TASK 16.1). A missing or broken banner shows the
 * "Chưa có banner" frame, so a pinned event without artwork stands out.
 */
export function FeaturedEventBanner({ url, name }: { url: string | null; name: string }) {
  const t = useTranslations("AdminFeaturedEvents");
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (url && failedUrl !== url) {
    return (
      <Image
        src={url}
        alt={t("bannerAlt", { name })}
        width={WIDTH}
        height={HEIGHT}
        onError={() => setFailedUrl(url)}
        className="aspect-video w-24 shrink-0 rounded-admin-sm border border-admin-border object-cover"
      />
    );
  }
  return (
    <span className="inline-flex aspect-video w-24 shrink-0 items-center justify-center rounded-admin-sm border border-dashed border-admin-border-strong bg-admin-surface-sunken px-admin-xs text-center text-admin-label-sm text-admin-ink-muted">
      {t("noBanner")}
    </span>
  );
}
