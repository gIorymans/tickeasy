"use client";

import { parseDate } from "@internationalized/date";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useId } from "react";
import { Button as AriaButton, Calendar, CalendarCell, CalendarGrid, CalendarGridBody, CalendarGridHeader, CalendarHeaderCell, Dialog, DialogTrigger, Heading, ListBox, ListBoxItem, Popover } from "react-aria-components";
import { useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { defaultStartsAt, sessionLocalValue } from "@/lib/organization/event-sessions";
import { CREATOR_INPUT } from "./creator-fields";

const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"));
const MINUTES = ["00", "15", "30", "45"];
const COPY = {
  vi: { choose: "Chọn ngày và giờ", hour: "Giờ", minute: "Phút", previous: "Tháng trước", next: "Tháng sau", done: "Xong" },
  en: { choose: "Choose date and time", hour: "Hour", minute: "Minute", previous: "Previous month", next: "Next month", done: "Done" },
};
const NAV = "inline-flex size-tap-min items-center justify-center rounded-sm text-ink outline-none hover:bg-primary focus-visible:ring-2 focus-visible:ring-ink";

/** One 24-hour column of the picker; it opens scrolled to the selected entry. */
function TimeColumn({ label, items, selected, onSelect }: { label: string; items: string[]; selected: string; onSelect: (item: string) => void }) {
  return <div className="flex flex-1 flex-col gap-xs sm:w-3xl sm:flex-none">
    <span aria-hidden className="text-center text-label-sm text-ink-subtle">{label}</span>
    <ListBox
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[selected]}
      onSelectionChange={(keys) => { if (keys !== "all") { const [key] = keys; if (key !== undefined) onSelect(String(key)); } }}
      ref={(list: HTMLDivElement | null) => {
        if (!list || list.dataset.scrolled) return;
        const item = list.querySelector<HTMLElement>("[aria-selected=true]");
        if (!item) return;
        list.dataset.scrolled = "true";
        list.scrollTop = item.offsetTop - list.clientHeight / 2 + item.clientHeight / 2;
      }}
      className="relative h-[264px] overflow-y-auto scrollbar-none rounded-sm bg-neutral p-xs outline-none"
    >
      {items.map((item) => <ListBoxItem key={item} id={item} textValue={item} className="flex min-h-tap-min cursor-pointer items-center justify-center rounded-sm text-body-sm tabular-nums outline-none hover:bg-surface data-[selected]:bg-primary data-[selected]:font-semibold data-[selected]:text-on-primary focus-visible:ring-2 focus-visible:ring-ink">{item}</ListBoxItem>)}
    </ListBox>
  </div>;
}

/**
 * Date and time picker shown as dd/mm/yyyy on a 24-hour clock in 15-minute steps, whatever the browser
 * locale. Clicking anywhere on the field opens it; an empty field starts from `defaultValue`, or 19:00
 * tomorrow. `value`, `defaultValue` and `onChange` use the datetime-local format.
 */
export function QuarterHourDateTime({ id, value, onChange, defaultValue, invalid, describedBy, className }: {
  id: string; value: string; onChange: (value: string) => void; defaultValue?: string; required?: boolean; invalid?: boolean; describedBy?: string; className?: string;
}) {
  const t = COPY[useLocale() === "en" ? "en" : "vi"];
  const valueId = useId();
  const [date = "", time = ""] = value.split("T");
  const [hour = "", minute = ""] = time.split(":");
  const [year, month, day] = date.split("-");
  const seed = () => defaultValue || sessionLocalValue(defaultStartsAt());
  return <DialogTrigger onOpenChange={(open) => { if (open && !value) onChange(seed()); }}>
    <AriaButton
      id={id}
      aria-describedby={[valueId, describedBy].filter(Boolean).join(" ")}
      data-date-field
      data-invalid={invalid || undefined}
      className={cn(CREATOR_INPUT, "flex min-w-0 cursor-pointer items-center justify-between gap-sm text-left tabular-nums aria-expanded:outline-2 aria-expanded:outline-offset-2 aria-expanded:outline-info disabled:cursor-not-allowed", invalid && "border-danger", className)}
    >
      <span id={valueId} className={cn("truncate", !value && "text-ink-subtle")}>{value ? `${day}/${month}/${year} ${time}` : "dd/mm/yyyy --:--"}</span>
      <CalendarDays aria-hidden="true" className="size-5 shrink-0 text-ink-muted" strokeWidth={1.75} />
    </AriaButton>
    <Popover placement="bottom start" className="max-w-[calc(100vw-var(--spacing-lg))] overflow-auto rounded-md border border-border-strong bg-surface shadow-lg">
      <Dialog aria-label={t.choose} className="outline-none">
        {({ close }) => <div className="flex flex-col">
          <div className="flex flex-col gap-md p-md sm:flex-row">
            <Calendar aria-label={t.choose} value={date ? parseDate(date) : null} onChange={(next) => onChange(`${next.toString()}T${time || seed().split("T")[1]}`)} className="flex flex-col gap-sm">
              <header className="flex items-center justify-between gap-sm">
                <AriaButton slot="previous" aria-label={t.previous} className={NAV}><ChevronLeft aria-hidden="true" className="size-5" /></AriaButton>
                <Heading className="text-label-md first-letter:uppercase" />
                <AriaButton slot="next" aria-label={t.next} className={NAV}><ChevronRight aria-hidden="true" className="size-5" /></AriaButton>
              </header>
              <CalendarGrid weekdayStyle="short" className="mx-auto border-separate border-spacing-0">
                <CalendarGridHeader>{(weekday) => <CalendarHeaderCell className="size-3xl text-label-sm text-ink-subtle">{weekday}</CalendarHeaderCell>}</CalendarGridHeader>
                <CalendarGridBody>{(cell) => <CalendarCell date={cell} className="flex size-3xl cursor-pointer items-center justify-center rounded-sm text-body-sm tabular-nums outline-none hover:bg-neutral data-[today]:ring-1 data-[today]:ring-border-strong data-[today]:ring-inset data-[selected]:bg-primary data-[selected]:font-semibold data-[selected]:text-on-primary data-[outside-month]:hidden focus-visible:ring-2 focus-visible:ring-ink data-[disabled]:text-ink-subtle" />}</CalendarGridBody>
              </CalendarGrid>
            </Calendar>
            <div className="flex gap-sm">
              <TimeColumn label={t.hour} items={HOURS} selected={hour} onSelect={(next) => onChange(`${date}T${next}:${minute || "00"}`)} />
              <TimeColumn label={t.minute} items={MINUTES} selected={minute} onSelect={(next) => onChange(`${date}T${hour || "19"}:${next}`)} />
            </div>
          </div>
          <footer className="flex justify-end border-t border-border bg-neutral p-sm"><Button size="compact" onClick={close}>{t.done}</Button></footer>
        </div>}
      </Dialog>
    </Popover>
  </DialogTrigger>;
}
