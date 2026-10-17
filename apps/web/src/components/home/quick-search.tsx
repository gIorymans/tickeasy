"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ROUTES, SEARCH_CITY_PARAM, SEARCH_KEYWORD_PARAM } from "@/config/routes";
import { useRouter } from "@/i18n/navigation";
import type { City } from "@/types/catalog";
import { CityPicker } from "./city-picker";
import { useHomeCity } from "./home-city-context";

interface QuickSearchProps {
  cities: City[];
  initialCityCode: string | null;
  /** True when the city list failed to load; the picker then only offers all cities. */
  hasCitiesError: boolean;
}

/** Keyword and city search right below the header; submits to the search page. */
export function QuickSearch({ cities, initialCityCode, hasCitiesError }: QuickSearchProps) {
  const t = useTranslations("Home");
  const router = useRouter();
  const keywordId = useId();
  const [keyword, setKeyword] = useState("");
  const { cityCode } = useHomeCity(initialCityCode);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query: Record<string, string> = {};
    const trimmed = keyword.trim();
    if (trimmed) query[SEARCH_KEYWORD_PARAM] = trimmed;
    if (cityCode) query[SEARCH_CITY_PARAM] = cityCode;
    router.push({ pathname: ROUTES.search, query });
  };

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className="grid gap-md md:grid-cols-[minmax(0,1fr)_240px_auto] md:items-end"
    >
      <div className="flex min-w-0 flex-col gap-xs">
        <label htmlFor={keywordId} className="text-label-md text-ink-muted">
          {t("keywordLabel")}
        </label>
        <div className="relative">
          <Search
            aria-hidden
            size={20}
            strokeWidth={1.75}
            className="pointer-events-none absolute top-1/2 left-md -translate-y-1/2 text-ink-subtle"
          />
          <input
            id={keywordId}
            type="search"
            name={SEARCH_KEYWORD_PARAM}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={t("keywordPlaceholder")}
            enterKeyHint="search"
            className="h-3xl w-full rounded-sm border border-border-strong bg-surface pr-md pl-[40px] text-body-md text-ink placeholder:text-ink-subtle focus:border-info focus:ring-1 focus:ring-info focus:outline-none focus-visible:outline-none"
          />
        </div>
      </div>
      <CityPicker cities={cities} initialCityCode={initialCityCode} />
      {/* Search is the main action on Home, so it carries the page's single yellow button. */}
      <Button type="submit" variant="primary" className="w-full md:w-auto">
        {t("searchSubmit")}
      </Button>
      {hasCitiesError && (
        <p className="text-body-sm text-danger md:col-span-3">
          {t("citiesUnavailable")}
        </p>
      )}
    </form>
  );
}
