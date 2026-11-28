import Image from "next/image";

const SIZE = 34;

/** Logo files in `public/images`, by `payment_methods.provider`. Any other provider uses the wallet. */
const LOGO_BY_PROVIDER: Record<string, string> = {
  MOMO: "/images/momo.svg",
  ZALOPAY: "/images/zalopay.svg",
  VNPAY: "/images/vnpay.svg",
};
const FALLBACK_LOGO = "/images/ewallet-logo.svg";

/**
 * Brand logo of a payment provider for the method list. It sits on a white tile so it stays visible
 * on the yellow row of the picked method. Decorative, the method name is written next to it.
 */
export function PaymentMethodLogo({ provider }: { provider: string }) {
  return (
    <span
      aria-hidden
      // Sized inline: the logo files are 100px, so without a fixed box the image falls back to that.
      style={{ width: SIZE, height: SIZE }}
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface"
    >
      <Image
        src={LOGO_BY_PROVIDER[provider.toUpperCase()] ?? FALLBACK_LOGO}
        alt=""
        width={SIZE}
        height={SIZE}
        unoptimized
        style={{ width: SIZE, height: SIZE }}
        className="object-contain"
      />
    </span>
  );
}
