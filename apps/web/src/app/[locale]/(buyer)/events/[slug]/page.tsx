import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { EventDetailSection } from "@/components/event-detail/event-detail-section";
import { EventDetailSkeleton } from "@/components/event-detail/event-detail-skeleton";
import { eventDetailPath } from "@/config/routes";
import { SITE_URL } from "@/config/site";
import { getPathname } from "@/i18n/navigation";
import { resolvePageLocale } from "@/i18n/page-locale";
import { htmlToPlainText, truncateText } from "@/lib/format/html-text";
import { getEventDetail } from "@/services/event-detail-loader";

const OPEN_GRAPH_LOCALE = { vi: "vi_VN", en: "en_US" } as const;
const META_DESCRIPTION_LENGTH = 160;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/events/[slug]">): Promise<Metadata> {
  const locale = await resolvePageLocale();
  const { slug } = await params;
  const t = await getTranslations({ locale, namespace: "Errors" });

  let event: Awaited<ReturnType<typeof getEventDetail>>;
  try {
    event = await getEventDetail(locale, slug);
  } catch (error) {
    // Metadata must not take the page down: the page itself reports the failure.
    console.error("Failed to load event metadata", error);
    return {};
  }
  if (!event) return { title: t("notFoundTitle") };

  const description = truncateText(htmlToPlainText(event.descriptionHtml), META_DESCRIPTION_LENGTH);
  const href = eventDetailPath(event.slug);
  const languages = {
    vi: getPathname({ href, locale: "vi" }),
    en: getPathname({ href, locale: "en" }),
  };
  return {
    ...(SITE_URL && { metadataBase: new URL(SITE_URL) }),
    title: event.name,
    description,
    alternates: { canonical: languages[locale], languages },
    openGraph: {
      type: "website",
      title: event.name,
      description,
      locale: OPEN_GRAPH_LOCALE[locale],
      ...(event.bannerUrl && { images: [{ url: event.bannerUrl }] }),
    },
  };
}

/**
 * Event detail (FR21). The skeleton ships in the static shell; the event streams in behind
 * the `<Suspense>` boundary because it depends on the slug and on the current time.
 */
export default async function EventDetailPage({
  params,
  searchParams,
}: PageProps<"/[locale]/events/[slug]">) {
  const locale = await resolvePageLocale();
  return (
    <Suspense fallback={<EventDetailSkeleton />}>
      <EventDetailSection locale={locale} params={params} searchParams={searchParams} />
    </Suspense>
  );
}
