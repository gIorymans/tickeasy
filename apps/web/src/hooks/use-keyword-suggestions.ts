"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { KEYWORD_DEBOUNCE_MS, SEARCH_STALE_MS, SUGGESTION_MIN_LENGTH } from "@/config/search";
import { normalizeKeyword } from "@/lib/search/search-filters";
import { fetchKeywordSuggestions } from "@/services/catalog-service";
import type { KeywordSuggestion } from "@/types/catalog";
import { useDebouncedValue } from "./use-debounce";
import { QUERY_KEYS } from "./query-keys";

const NO_SUGGESTIONS: KeywordSuggestion[] = [];

/**
 * Event name suggestions for the text being typed. Requests start after a pause in
 * typing and an outdated request is aborted when a newer keyword replaces it.
 * Suggestions are optional help: a failed request just shows none.
 * @param draft raw text in the keyword field
 */
export function useKeywordSuggestions(draft: string) {
  const locale = useLocale();
  const keyword = useDebouncedValue(normalizeKeyword(draft), KEYWORD_DEBOUNCE_MS);
  const isEnabled = keyword.length >= SUGGESTION_MIN_LENGTH;

  const query = useQuery({
    queryKey: QUERY_KEYS.keywordSuggestions(locale, keyword),
    queryFn: ({ signal }) => fetchKeywordSuggestions({ locale, keyword, signal }),
    enabled: isEnabled,
    placeholderData: keepPreviousData,
    staleTime: SEARCH_STALE_MS,
    retry: false,
  });

  return isEnabled ? (query.data ?? NO_SUGGESTIONS) : NO_SUGGESTIONS;
}
