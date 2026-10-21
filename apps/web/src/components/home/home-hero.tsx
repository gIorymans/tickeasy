import Image from "next/image";
import type { ReactNode } from "react";
import { Container } from "@/components/layout/container";

interface HomeHeroProps {
  heading: string;
  tagline: string;
  /** The quick search form, rendered on a white panel so its fields keep their normal contrast. */
  children: ReactNode;
}

/**
 * Full-bleed search banner at the top of Home. The backdrop is a Tickeasy-owned
 * animated atmosphere GIF (unoptimized so Next keeps the animation), never an organizer banner, since those often carry their own text.
 * A flat ink overlay keeps the white heading readable over any part of the image.
 */
export function HomeHero({ heading, tagline, children }: HomeHeroProps) {
  return (
    <section aria-labelledby="home-search" className="relative isolate overflow-hidden bg-ink">
      <Image
        src="/images/concert-sparkling.gif"
        alt=""
        fill
        priority
        unoptimized
        sizes="100vw"
        className="-z-10 object-cover object-[center_70%]"
      />
      <div aria-hidden className="absolute inset-0 -z-10 bg-ink/55" />
      <Container className="flex flex-col gap-xl py-3xl md:gap-2xl md:py-4xl">
        <div className="flex max-w-reading-max flex-col gap-sm">
          <h1 id="home-search" className="text-headline-lg text-on-ink md:text-headline-display">
            {heading}
          </h1>
          <p className="text-body-md text-on-ink/85 md:text-body-lg">{tagline}</p>
        </div>
        <div className="rounded-md bg-surface p-lg md:p-xl">{children}</div>
      </Container>
    </section>
  );
}
