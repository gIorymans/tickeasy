"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { matchesPathPrefix, ROUTES, SEARCH_KEYWORD_PARAM } from "@/config/routes";
import { usePathname, useRouter } from "@/i18n/navigation";

/**
 * Compact keyword search in the header. Hidden on the home page (which has its own
 * search block) and on the search page (whose keyword filter is the same control).
 */
export function HeaderSearch() {
  const t = useTranslations("Header");
  const pathname = usePathname();
  const router = useRouter();
  const inputId = useId();
  const [keyword, setKeyword] = useState("");

  if (pathname === ROUTES.home || matchesPathPrefix(pathname, ROUTES.search)) {
    return null;
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = keyword.trim();
    router.push(
      trimmed
        ? { pathname: ROUTES.search, query: { [SEARCH_KEYWORD_PARAM]: trimmed } }
        : ROUTES.search,
    );
  };

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className="hidden min-w-0 flex-1 items-center gap-sm md:flex md:max-w-[360px]"
    >
      <label htmlFor={inputId} className="sr-only">
        {t("searchLabel")}
      </label>
      <div className="relative min-w-0 flex-1">
        <Search
          aria-hidden
          size={20}
          strokeWidth={1.75}
          className="pointer-events-none absolute top-1/2 left-md -translate-y-1/2 text-ink-subtle"
        />
        <input
          id={inputId}
          type="search"
          name={SEARCH_KEYWORD_PARAM}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder={t("searchPlaceholder")}
          enterKeyHint="search"
          className="h-tap-min w-full rounded-sm border border-border-strong bg-surface pr-md pl-[40px] text-body-md text-ink placeholder:text-ink-subtle focus:border-info focus:outline-none focus-visible:outline-none focus:ring-1 focus:ring-info"
        />
      </div>
      <button
        type="submit"
        className="h-tap-min rounded-sm px-md text-label-md text-ink underline underline-offset-4"
      >
        {t("searchSubmit")}
      </button>
    </form>
  );
}
