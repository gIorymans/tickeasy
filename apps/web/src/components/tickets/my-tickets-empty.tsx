import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/button-link";
import { ROUTES } from "@/config/routes";

type EmptyKind = "none" | "noUpcoming" | "noPast";

/** One sentence and one next step, no illustration (DESIGN.md Trạng thái rỗng và lỗi). */
export function MyTicketsEmpty({ kind }: { kind: EmptyKind }) {
  const t = useTranslations("MyTickets.empty");

  return (
    <div className="flex flex-col items-start gap-lg bg-surface p-xl">
      <p className="text-headline-sm text-ink">{t(kind)}</p>
      <ButtonLink href={ROUTES.search}>{t("findEvents")}</ButtonLink>
    </div>
  );
}
