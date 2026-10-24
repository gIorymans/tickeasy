/** A partner banner shown above the upcoming schedule on Home. */
export interface HomePromotion {
  /** Image in `public/`, 2400x480 (5:1, twice the 1200px slot for scaled laptop screens), shown uncropped, with the partner's own wording baked in. */
  imageSrc: string;
  /** Repeats the wording on the image, since the image is the whole message. */
  alt: string;
  /** Partner page the banner opens in a new tab. */
  href: string;
}

/**
 * Banner on Home, managed by Tickeasy rather than by organizers. Null hides the slot.
 * Kept out of the component so the campaign can change without touching the layout.
 */
export const HOME_PROMOTION: HomePromotion | null = {
  imageSrc: "/images/promo-momo.png",
  alt: "Thanh toán dễ dàng cùng MoMo",
  href: "https://momo.vn",
};
