"use client";

import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { eventDetailPath } from "@/config/routes";
import type { AppLocale } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { fetchEventDetail } from "@/services/event-detail-service";

interface TicketEventThumbnailProps {
  /** `events.slug`; null while Ticketing does not return it, then there is nothing to show. */
  slug: string | null;
}

/**
 * Banner of the ticket's event above the QR code. Hovering or focusing it darkens the image and
 * shows "Xem sự kiện"; it links to the event page. Renders nothing when the event has no banner or
 * cannot be read (for example offline), so the code never waits on it.
 */
export function TicketEventThumbnail({ slug }: TicketEventThumbnailProps) {
  const t = useTranslations("TicketDetail.qr");
  const locale = useLocale() as AppLocale;
  const { data: event } = useQuery({
    queryKey: ["event-thumbnail", locale, slug],
    queryFn: () => fetchEventDetail({ locale, slug: slug as string }),
    enabled: Boolean(slug),
    staleTime: 5 * 60_000,
    retry: false,
  });

  if (!slug || !event?.bannerUrl) return null;

  return (
    <Link
      href={eventDetailPath(slug)}
      className="group relative block aspect-video w-full overflow-hidden rounded-md bg-neutral"
    >
      <Image
        src={event.bannerUrl}
        alt=""
        fill
        sizes="(min-width: 768px) 328px, 100vw"
        className="object-cover"
      />
      <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-label-md font-semibold text-white opacity-0 transition-[background-color,opacity] group-hover:bg-black/60 group-hover:opacity-100 group-focus-visible:bg-black/60 group-focus-visible:opacity-100">
        {t("viewEvent")}
      </span>
    </Link>
  );
}
