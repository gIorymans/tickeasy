"use client";

import { CalendarPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button-variants";
import { googleCalendarUrl, type CalendarEntry } from "@/lib/calendar/session-calendar";
import { cn } from "@/lib/cn";

/** "Thêm vào lịch": Google Calendar in a new tab. */
export function AddToCalendar({ entry }: { entry: CalendarEntry }) {
  const t = useTranslations("PaymentResult.calendar");

  return (
    <section aria-labelledby="add-to-calendar-heading" className="flex flex-col gap-xs pt-sm">
      <h2 id="add-to-calendar-heading" className="text-label-md text-ink">
        {t("heading")}
      </h2>
      <div className="flex flex-wrap items-center gap-x-md">
        <a
          href={googleCalendarUrl(entry)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "tertiary" }), "-ml-sm")}
        >
          <CalendarPlus aria-hidden size={20} strokeWidth={1.75} />
          {t("google")}
          <span className="sr-only">{t("newTab")}</span>
        </a>
      </div>
    </section>
  );
}
