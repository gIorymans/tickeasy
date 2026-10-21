import Image from "next/image";
import { cn } from "@/lib/cn";

/** Logomark outline, the same artwork as `src/app/icon.svg` (the favicon). */
const MARK_PATH =
  "M1069 465C1002 303 830 179 631 179C367 179 152 384 152 632C152 881 366 1082 631 1082C846 1082 1035 943 1092 749L915 780C847 855 742 899 631 899C528 899 434 850 382 765C366 739 381 708 417 708H859L1069 465ZM335 660C335 498 467 365 631 365C748 365 848 430 905 531H573C478 531 389 580 335 660Z";

/** Word mark artwork; served as a file so a new export only needs replacing the SVG. */
const WORDMARK = { src: "/images/wordmark.svg", width: 1851, height: 461 } as const;

interface BrandLogoProps {
  /** `mark` drops the word mark where space is tight; the caller then labels the link. */
  variant?: "full" | "mark";
  className?: string;
}

/**
 * Tickeasy logo: the ticket-yellow mark followed by the word mark.
 * Decorative by default: the surrounding link or heading carries the accessible name.
 */
export function BrandLogo({ variant = "full", className }: BrandLogoProps) {
  return (
    <span aria-hidden className={cn("inline-flex items-start gap-sm", className)}>
      {/* The viewBox is cropped to the artwork so the mark's edges are the shape's edges. */}
      <svg viewBox="152 179 940 903" className="h-xl w-auto shrink-0" focusable="false">
        <path d={MARK_PATH} fillRule="evenodd" className="fill-primary" />
      </svg>
      {variant === "full" && (
        // The word mark's baseline sits at 76% of its height; the rest is the descender of "y".
        // At 24px the letters span its top 18px, so a 3px shift centres them on the mark, and
        // the matching negative margin lets the descender hang out without growing the logo box.
        <Image
          src={WORDMARK.src}
          alt=""
          width={WORDMARK.width}
          height={WORDMARK.height}
          className="mt-[3px] -mb-[3px] h-xl w-auto shrink-0"
        />
      )}
    </span>
  );
}
