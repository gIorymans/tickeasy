"use client";

import { CalendarPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { buildIcsFile, googleCalendarUrl, type CalendarEntry } from "@/lib/calendar/session-calendar";
import { cn } from "@/lib/cn";

const ICS_MIME_TYPE = "text/calendar;charset=utf-8";

/** Saves a text file through a temporary link; the browser's download prompt takes it from there. */
function downloadTextFile(fileName: string, content: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Revoked after the click has been handled, so the download has started reading the file.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** "Thêm vào lịch": an .ics file for any calendar app, or Google Calendar in a new tab. */
export function AddToCalendar({ entry, fileName }: { entry: CalendarEntry; fileName: string }) {
  const t = useTranslations("PaymentResult.calendar");

  return (
    <section aria-labelledby="add-to-calendar-heading" className="flex flex-col gap-xs pt-sm">
      <h2 id="add-to-calendar-heading" className="text-label-md text-ink">
        {t("heading")}
      </h2>
      <div className="flex flex-wrap items-center gap-x-md">
        <Button
          variant="tertiary"
          className="-ml-sm"
          onClick={() => downloadTextFile(fileName, buildIcsFile(entry, new Date()), ICS_MIME_TYPE)}
        >
          <CalendarPlus aria-hidden size={20} strokeWidth={1.75} />
          {t("ics")}
        </Button>
        <a
          href={googleCalendarUrl(entry)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "tertiary" }), "-ml-sm sm:ml-0")}
        >
          {t("google")}
          <span className="sr-only">{t("newTab")}</span>
        </a>
      </div>
    </section>
  );
}
