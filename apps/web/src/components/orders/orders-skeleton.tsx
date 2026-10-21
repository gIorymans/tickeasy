import { useTranslations } from "next-intl";

/** Static skeleton keeps the history layout stable without decorative motion. */
export function OrdersSkeleton() {
  const t = useTranslations("Orders");
  return (
    <div
      role="status"
      aria-label={t("loading")}
      className="flex flex-col gap-lg"
    >
      <span className="sr-only">{t("loading")}</span>
      {[0, 1, 2].map((key) => (
        <div
          key={key}
          aria-hidden
          className="flex flex-col gap-lg bg-surface p-xl"
        >
          <div className="h-xl w-1/3 rounded-sm bg-border" />
          <div className="h-xl w-3/4 rounded-sm bg-border" />
          <div className="h-lg w-1/2 rounded-sm bg-border" />
          <div className="h-lg w-1/4 rounded-sm bg-border" />
        </div>
      ))}
    </div>
  );
}
