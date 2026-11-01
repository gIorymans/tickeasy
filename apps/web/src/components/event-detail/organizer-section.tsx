"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { EventDetail } from "@/types/event-detail";
import { DetailSection } from "./detail-section";
import { ORGANIZER_SECTION_ID } from "./section-ids";

const LOGO_SIZE = 48;

/** Organization logo; a missing or broken logo is simply left out. */
function OrganizerLogo({ url, name }: { url: string; name: string }) {
  const t = useTranslations("EventDetail");
  const [hasFailed, setFailed] = useState(false);
  if (hasFailed) return null;

  return (
    <Image
      src={url}
      alt={t("organizerLogoAlt", { name })}
      width={LOGO_SIZE}
      height={LOGO_SIZE}
      onError={() => setFailed(true)}
      className="size-3xl shrink-0 rounded-sm bg-surface object-contain"
    />
  );
}

/** Public profile of the organizer selling the tickets: name, logo and description. */
export function OrganizerSection({ organizer }: { organizer: NonNullable<EventDetail["organizer"]> }) {
  const t = useTranslations("EventDetail");

  return (
    <DetailSection id={ORGANIZER_SECTION_ID} title={t("organizerHeading")}>
      <div className="flex items-center gap-md">
        {organizer.logoUrl && <OrganizerLogo url={organizer.logoUrl} name={organizer.name} />}
        <p className="text-label-lg break-words text-ink">{organizer.name}</p>
      </div>
      {organizer.description && (
        <p className="max-w-reading-max text-body-md break-words whitespace-pre-line text-ink-muted">
          {organizer.description}
        </p>
      )}
    </DetailSection>
  );
}
