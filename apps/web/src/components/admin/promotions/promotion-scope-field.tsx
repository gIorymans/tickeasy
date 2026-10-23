"use client";

import { Calendar, Check, Info, MapPin, Search, Tag, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";
import { ADMIN_CONTROL_HEIGHT_CLASS, adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { usePromotionScopeOptions } from "@/hooks/use-admin-promotions";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import { cn } from "@/lib/cn";
import type { PromotionScopeTargetDto, PromotionScopeType } from "@/types/admin";

const SCOPE_TYPES: readonly PromotionScopeType[] = ["ALL", "CATEGORY", "EVENT"];

interface PromotionScopeFieldProps {
  scopeType: PromotionScopeType;
  targetIds: readonly string[];
  disabled: boolean;
  /** Error message under the targets, when no item is chosen. */
  error: string | null;
  errorId: string;
  onChange: (scopeType: PromotionScopeType, targetIds: string[]) => void;
}

function EventThumbnail({ url, name }: { url?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      <img
        src={url}
        alt={name}
        onError={() => setFailed(true)}
        className="aspect-video w-16 shrink-0 rounded-admin-sm border border-admin-border object-cover bg-admin-surface-sunken"
      />
    );
  }
  return (
    <div className="flex aspect-video w-16 shrink-0 items-center justify-center rounded-admin-sm border border-dashed border-admin-border-strong bg-admin-surface-sunken text-admin-ink-muted">
      <Calendar aria-hidden size={14} className="opacity-60" />
    </div>
  );
}

/** Scope of TASK 17.2: whole platform, some categories (checkboxes) or some events (search and pick). */
export function PromotionScopeField({
  scopeType,
  targetIds,
  disabled,
  error,
  errorId,
  onChange,
}: PromotionScopeFieldProps) {
  const t = useTranslations("AdminPromotionForm");
  const locale = useLocale();
  const { formatDateTime } = useAdminFormatters();
  const options = usePromotionScopeOptions();
  const [eventTerm, setEventTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "selected">("all");
  const eventSearchId = useId();

  const nameOf = (target: PromotionScopeTargetDto) => (locale === "en" ? target.name.en : target.name.vi);
  const categoryOf = (target: PromotionScopeTargetDto) =>
    target.category_name ? (locale === "en" ? target.category_name.en : target.category_name.vi) : null;
  const locationOf = (target: PromotionScopeTargetDto) => {
    const city = target.city_name ? (locale === "en" ? target.city_name.en : target.city_name.vi) : "";
    const venue = target.venue_name ? (locale === "en" ? target.venue_name.en : target.venue_name.vi) : "";
    if (city && venue) return `${venue}, ${city}`;
    return city || venue || null;
  };

  const toggle = (id: string) =>
    onChange(scopeType, targetIds.includes(id) ? targetIds.filter((item) => item !== id) : [...targetIds, id]);

  const clearAllEvents = () => onChange(scopeType, []);

  const events = options.data?.events ?? [];
  const selectedEvents = useMemo(
    () => targetIds.flatMap((id) => events.filter((event) => event.id === id)),
    [targetIds, events],
  );

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      if (activeFilter === "selected" && !targetIds.includes(event.id)) {
        return false;
      }
      if (!eventTerm.trim()) return true;
      const term = eventTerm.trim();
      const viMatch = matchesSearchTerm(event.name.vi, term);
      const enMatch = matchesSearchTerm(event.name.en, term);
      const catMatch =
        (event.category_name && matchesSearchTerm(event.category_name.vi, term)) ||
        (event.category_name && matchesSearchTerm(event.category_name.en, term));
      const locMatch =
        (event.city_name && matchesSearchTerm(event.city_name.vi, term)) ||
        (event.venue_name && matchesSearchTerm(event.venue_name.vi, term));
      return viMatch || enMatch || catMatch || locMatch;
    });
  }, [events, activeFilter, targetIds, eventTerm]);

  return (
    <div className="flex flex-col gap-admin-md">
      <fieldset className="flex flex-col gap-admin-xs">
        <legend className="mb-admin-xs text-admin-label-md text-admin-ink-muted">{t("scopeType")}</legend>
        <div className="flex flex-wrap gap-x-admin-lg gap-y-admin-xs">
          {SCOPE_TYPES.map((type) => (
            <label
              key={type}
              className="flex min-h-admin-control cursor-pointer items-center gap-admin-sm text-admin-body-md text-admin-ink max-md:min-h-admin-tap-min"
            >
              <input
                type="radio"
                name="scope-type"
                value={type}
                checked={scopeType === type}
                disabled={disabled}
                // Switching the scope type starts a fresh selection.
                onChange={() => onChange(type, [])}
                className="size-admin-lg accent-admin-ink cursor-pointer"
              />
              {t(`scopeTypes.${type}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {scopeType !== "ALL" && options.isPending && (
        <p role="status" className="text-admin-body-md text-admin-ink-muted">
          {t("scopeLoading")}
        </p>
      )}
      {scopeType !== "ALL" && options.isError && (
        <AdminNotice
          tone="danger"
          message={t("scopeError")}
          action={
            <button
              type="button"
              onClick={() => void options.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("retry")}
            </button>
          }
        />
      )}

      {scopeType === "CATEGORY" && options.data && (
        <fieldset aria-describedby={error ? errorId : undefined} className="flex flex-col gap-admin-xs">
          <legend className="mb-admin-xs text-admin-label-md text-admin-ink-muted">{t("categories")}</legend>
          <div className="grid gap-x-admin-lg sm:grid-cols-2">
            {options.data.categories.map((category) => (
              <label
                key={category.id}
                className="flex min-h-admin-control cursor-pointer items-center gap-admin-sm text-admin-body-md text-admin-ink max-md:min-h-admin-tap-min"
              >
                <input
                  type="checkbox"
                  checked={targetIds.includes(category.id)}
                  disabled={disabled}
                  onChange={() => toggle(category.id)}
                  className="size-admin-lg accent-admin-ink cursor-pointer"
                />
                {nameOf(category)}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {scopeType === "EVENT" && options.data && (
        <div className="flex flex-col gap-admin-md" aria-describedby={error ? errorId : undefined}>
          {/* Header & counter */}
          <div className="flex flex-wrap items-center justify-between gap-admin-sm border-b border-admin-border pb-admin-xs">
            <div className="flex items-center gap-admin-sm">
              <span className="text-admin-label-md font-semibold text-admin-ink">{t("events")}</span>
              <span className="rounded-admin-full border border-admin-border bg-admin-surface-sunken px-admin-sm py-0.5 text-admin-label-sm font-semibold text-admin-ink">
                {t("selectedEventsCount", { count: targetIds.length })}
              </span>
            </div>
            {targetIds.length > 0 && (
              <button
                type="button"
                onClick={clearAllEvents}
                disabled={disabled}
                className="text-admin-label-sm text-admin-danger hover:underline disabled:opacity-50"
              >
                {t("clearAllEvents")}
              </button>
            )}
          </div>

          {/* Selected events chips preview */}
          {selectedEvents.length === 0 ? (
            <div className="flex items-center gap-admin-sm rounded-admin-sm border border-dashed border-admin-border-strong bg-admin-surface-sunken px-admin-md py-admin-sm text-admin-body-sm text-admin-ink-muted">
              <Info aria-hidden size={16} className="shrink-0 text-admin-ink-subtle" />
              <span>{t("noEventsSelected")}</span>
            </div>
          ) : (
            <div className="flex flex-col gap-admin-xs">
              <span className="sr-only">{t("selectedEvents")}</span>
              <ul aria-label={t("selectedEvents")} className="flex max-h-36 flex-wrap gap-admin-xs overflow-y-auto p-0.5">
                {selectedEvents.map((event) => (
                  <li
                    key={event.id}
                    className="inline-flex max-w-full items-center gap-admin-xs rounded-admin-sm border border-admin-border-strong bg-admin-surface-sunken py-1 pr-1 pl-admin-sm text-admin-body-sm text-admin-ink shadow-xs"
                  >
                    <span className="max-w-[260px] truncate font-medium" title={nameOf(event)}>
                      {nameOf(event)}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggle(event.id)}
                      disabled={disabled}
                      aria-label={t("removeEvent", { name: nameOf(event) })}
                      className="inline-flex size-5 shrink-0 items-center justify-center rounded-admin-sm hover:bg-admin-danger-surface hover:text-admin-danger transition-colors"
                    >
                      <X aria-hidden size={13} strokeWidth={2} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Search bar & filter pills */}
          <div className="flex flex-col gap-admin-sm">
            <div className="relative w-full">
              <Search
                aria-hidden
                size={16}
                className="pointer-events-none absolute left-admin-md top-1/2 -translate-y-1/2 text-admin-ink-muted"
              />
              <input
                id={eventSearchId}
                type="search"
                value={eventTerm}
                disabled={disabled}
                onChange={(event) => setEventTerm(event.target.value)}
                placeholder={t("eventSearchPlaceholder")}
                className={cn(
                  "w-full rounded-admin-sm border border-admin-border-strong bg-admin-surface pr-8 pl-9 text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
                  ADMIN_CONTROL_HEIGHT_CLASS,
                )}
              />
              {eventTerm && (
                <button
                  type="button"
                  onClick={() => setEventTerm("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-admin-ink-muted hover:text-admin-ink"
                  aria-label="Xóa từ khóa"
                >
                  <X aria-hidden size={14} />
                </button>
              )}
            </div>

            {/* Sub-filters (Tất cả / Đã chọn) */}
            <div className="flex items-center gap-admin-xs">
              <button
                type="button"
                onClick={() => setActiveFilter("all")}
                className={cn(
                  "rounded-admin-sm px-admin-sm py-1 text-admin-label-sm font-medium transition-colors",
                  activeFilter === "all"
                    ? "bg-admin-primary text-admin-on-primary"
                    : "bg-admin-surface-sunken text-admin-ink-muted hover:bg-admin-row-hover",
                )}
              >
                {t("filterAll", { count: events.length })}
              </button>
              <button
                type="button"
                onClick={() => setActiveFilter("selected")}
                className={cn(
                  "rounded-admin-sm px-admin-sm py-1 text-admin-label-sm font-medium transition-colors",
                  activeFilter === "selected"
                    ? "bg-admin-primary text-admin-on-primary"
                    : "bg-admin-surface-sunken text-admin-ink-muted hover:bg-admin-row-hover",
                )}
              >
                {t("filterSelected", { count: targetIds.length })}
              </button>
            </div>
          </div>

          {/* Event Picker List */}
          <div className="overflow-hidden rounded-admin-md border border-admin-border bg-admin-surface shadow-xs">
            {filteredEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-admin-xs p-admin-xl text-center text-admin-body-sm text-admin-ink-muted">
                <Search aria-hidden size={24} className="opacity-40" />
                <p>{t("eventSearchEmpty")}</p>
              </div>
            ) : (
              <ul className="max-h-[340px] divide-y divide-admin-border overflow-y-auto">
                {filteredEvents.map((event) => {
                  const isSelected = targetIds.includes(event.id);
                  const categoryName = categoryOf(event);
                  const locationName = locationOf(event);
                  return (
                    <li key={event.id}>
                      <label
                        className={cn(
                          "flex w-full cursor-pointer items-center gap-admin-md px-admin-md py-admin-sm transition-colors select-none",
                          isSelected ? "bg-admin-info-surface/30 hover:bg-admin-info-surface/50" : "hover:bg-admin-row-hover",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={disabled}
                          onChange={() => toggle(event.id)}
                          className="size-admin-lg accent-admin-ink shrink-0 cursor-pointer"
                        />
                        <EventThumbnail url={event.banner_url} name={nameOf(event)} />
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-admin-body-md font-medium text-admin-ink" title={nameOf(event)}>
                            {nameOf(event)}
                          </span>
                          <div className="flex flex-wrap items-center gap-x-admin-sm gap-y-0.5 text-admin-body-sm text-admin-ink-muted">
                            {categoryName && (
                              <span className="inline-flex items-center gap-1 font-medium text-admin-ink">
                                <Tag aria-hidden size={12} className="opacity-70" />
                                {categoryName}
                              </span>
                            )}
                            {categoryName && (locationName || event.starts_at) && <span aria-hidden>·</span>}
                            {locationName && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin aria-hidden size={12} className="opacity-70" />
                                <span className="truncate max-w-[200px]" title={locationName}>
                                  {locationName}
                                </span>
                              </span>
                            )}
                            {locationName && event.starts_at && <span aria-hidden>·</span>}
                            {event.starts_at && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar aria-hidden size={12} className="opacity-70" />
                                {formatDateTime(event.starts_at)}
                              </span>
                            )}
                          </div>
                        </div>
                        {isSelected && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-admin-sm bg-admin-success-surface px-admin-xs py-0.5 text-admin-label-sm font-semibold text-admin-success">
                            <Check aria-hidden size={12} strokeWidth={2.5} />
                            {t("selectedBadge")}
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {error && (
        <p id={errorId} className="text-admin-body-sm text-admin-danger">
          {error}
        </p>
      )}
    </div>
  );
}
