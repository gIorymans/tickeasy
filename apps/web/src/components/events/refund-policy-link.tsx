import { useTranslations } from "next-intl";
import { ROUTES } from "@/config/routes";
import { Link } from "@/i18n/navigation";

interface RefundPolicyLinkProps {
  /** Booking keeps its hold timer running, so the policy opens beside it instead of replacing it. */
  opensInNewTab?: boolean;
}

/**
 * Stand-in for every refund policy block (event page, booking, ticket, cancellation) until the
 * policy page is built: one link to the policy page, which is still a placeholder.
 */
export function RefundPolicyLink({ opensInNewTab = false }: RefundPolicyLinkProps) {
  const t = useTranslations("EventDetail");

  return (
    <Link
      href={ROUTES.refundPolicy}
      {...(opensInNewTab && { target: "_blank", rel: "noopener" })}
      className="inline-flex min-h-tap-min items-center self-start text-label-md text-ink underline underline-offset-4"
    >
      {t("refundSeeHere")}
      <span className="sr-only">
        {" "}
        {t("refundSeeHereContext")}
        {opensInNewTab && ` ${t("refundNewTab")}`}
      </span>
    </Link>
  );
}
