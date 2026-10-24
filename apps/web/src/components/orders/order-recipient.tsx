import { useTranslations } from "next-intl";
import type { BuyerOrderDto } from "@/types/order";

/** The recipient snapshot belongs to this order, regardless of later profile changes. */
export function OrderRecipient({
  recipient,
}: {
  recipient: BuyerOrderDto["recipient"];
}) {
  const t = useTranslations("Orders");
  return (
    <section
      aria-labelledby="order-recipient-heading"
      className="bg-surface p-xl"
    >
      <h2 id="order-recipient-heading" className="text-headline-sm text-ink">
        {t("recipient")}
      </h2>
      <dl className="mt-lg flex flex-col gap-lg">
        {(
          [
            ["fullName", recipient.full_name],
            ["email", recipient.email],
            ["phone", recipient.phone],
          ] as const
        ).map(([key, value]) => (
          <div key={key} className="min-w-0">
            <dt className="text-label-sm text-ink-subtle">{t(key)}</dt>
            <dd className="mt-xs text-body-sm break-words text-ink">
              {value ?? t("notProvided")}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
