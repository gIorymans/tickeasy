import { useTranslations } from "next-intl";
import { ROUTES } from "@/config/routes";
import { Link } from "@/i18n/navigation";

/**
 * Link used by every refund policy block (event page, booking, ticket, cancellation) to the general
 * refund policy page. It opens in a new tab so the page the buyer is on, and any hold timer, stays.
 */
export function RefundPolicyLink() {
  const t = useTranslations("EventDetail");

  return (
    <Link
      href={ROUTES.refundPolicy}
      target="_blank"
      rel="noopener"
      className="inline-flex min-h-tap-min items-center self-start text-label-md text-ink underline underline-offset-4"
    >
      {t("refundSeeHere")}
      <span className="sr-only">
        {" "}
        {t("refundSeeHereContext")}
        {` ${t("refundNewTab")}`}
      </span>
    </Link>
  );
}
