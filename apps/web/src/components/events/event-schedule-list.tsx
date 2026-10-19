"use client";

import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { EventSummary } from "@/types/catalog";
import { EventRow } from "./event-row";

interface DayGroup {
  dateKey: string;
  label: string;
  events: EventSummary[];
}

/** Groups events (already ordered by nearest session) by local day of that session. */
function useDayGroups(events: EventSummary[]): DayGroup[] {
  const { describeDate } = useEventFormatters();
  const groups: DayGroup[] = [];
  for (const event of events) {
    if (!event.nextSessionStartsAt) continue;
    const date = describeDate(event.nextSessionStartsAt);
    const last = groups.at(-1);
    if (last && last.dateKey === date.dateKey) {
      last.events.push(event);
    } else {
      groups.push({ dateKey: date.dateKey, label: date.longDate, events: [event] });
    }
  }
  return groups;
}

const ROW_LIST_CLASS = "-mx-margin-mobile divide-y divide-border md:mx-0";

interface EventScheduleListProps {
  events: EventSummary[];
  /**
   * Group rows under a day heading. Only meaningful when `events` are ordered by
   * their nearest session; any other order (e.g. by price) renders a flat list.
   */
  groupByDay: boolean;
  /**
   * The list is the first content on screen (Search), so the first poster is the LCP
   * candidate and loads eagerly. Off on Home, where the list sits below the featured strip.
   */
  isFirstRowAboveFold?: boolean;
}

/** Schedule-style list of event rows shared by Home and Search. */
export function EventScheduleList({
  events,
  groupByDay,
  isFirstRowAboveFold = false,
}: EventScheduleListProps) {
  const groups = useDayGroups(groupByDay ? events : []);
  const eagerEventId = isFirstRowAboveFold ? events[0]?.id : undefined;

  if (!groupByDay) {
    return (
      <ul className={ROW_LIST_CLASS}>
        {events.map((event) => (
          <li key={event.id}>
            <EventRow event={event} isAboveFold={event.id === eagerEventId} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ol className="flex flex-col gap-xl">
      {groups.map((group) => (
        <li key={group.dateKey} className="flex flex-col gap-sm">
          <h3 className="text-label-lg text-ink">{group.label}</h3>
          <ul className={ROW_LIST_CLASS}>
            {group.events.map((event) => (
              <li key={event.id}>
                <EventRow event={event} isAboveFold={event.id === eagerEventId} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
