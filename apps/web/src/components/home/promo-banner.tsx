import Image from "next/image";
import { useTranslations } from "next-intl";
import type { HomePromotion } from "@/config/home-promotions";

/**
 * Partner banner above the upcoming schedule. The image already carries the partner's
 * wording and call to action, so the whole banner is one link and nothing is drawn on it.
 */
export function PromoBanner({ promotion }: { promotion: HomePromotion }) {
  const t = useTranslations("Home");

  return (
    <aside aria-label={t("promoLabel")}>
      <a
        href={promotion.href}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className="block"
      >
        <Image
          src={promotion.imageSrc}
          alt={promotion.alt}
          width={2400}
          height={480}
          sizes="(min-width: 1280px) 1200px, 100vw"
          // Partner wording is baked into the image, and the default quality blurs letter edges.
          quality={90}
          className="h-auto w-full"
        />
      </a>
    </aside>
  );
}
