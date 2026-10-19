"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  Collection,
  ComboBox,
  Header,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Popover,
} from "react-aria-components";
import { ADMIN_SEARCH_MIN_LENGTH, ADMIN_SEARCH_SHORTCUT_KEY } from "@/config/admin";
import { useAdminSearch, type AdminSearchState } from "@/hooks/use-admin-search";
import { useFocusShortcut } from "@/hooks/use-focus-shortcut";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/cn";
import type { AdminSearchGroup, AdminSearchResult } from "@/types/admin";
import { AdminHighlightedText } from "./admin-highlighted-text";
import { ADMIN_CONTROL_HEIGHT_CLASS } from "./ui/admin-button-variants";
import { ADMIN_OVERLAY_ROOT_CLASS } from "./ui/admin-overlay";

const NO_GROUPS: AdminSearchGroup[] = [];

/**
 * `search-global`: one field for user email, organization name or tax code, event name or
 * code and order code. Results are grouped by type in a popover with the matching text marked;
 * choosing one opens its admin page. `/` focuses the field from anywhere.
 * @param pathname locale-free current path; the field is cleared when the page changes
 */
export function AdminGlobalSearch({ pathname }: { pathname: string }) {
  const t = useTranslations("AdminSearch");
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [draftPathname, setDraftPathname] = useState(pathname);
  if (draftPathname !== pathname) {
    setDraftPathname(pathname);
    setDraft("");
  }
  // After a result opens its page the field lets go of focus, so `/` works again right away.
  useEffect(() => {
    inputRef.current?.blur();
  }, [pathname]);
  const { state, term } = useAdminSearch(draft);
  const groups = state.status === "done" ? state.groups : NO_GROUPS;
  useFocusShortcut(inputRef, ADMIN_SEARCH_SHORTCUT_KEY);
  // The full list of what can be searched does not fit the narrow phone field.
  const isPhone = useMediaQuery("(max-width: 767px)");

  return (
    <ComboBox
      inputValue={draft}
      onInputChange={setDraft}
      items={groups}
      selectedKey={null}
      allowsEmptyCollection
      menuTrigger="input"
      className="w-full"
    >
      <Label className="sr-only">{t("label")}</Label>
      <div className="relative">
        <Search
          aria-hidden
          size={16}
          strokeWidth={1.75}
          className="pointer-events-none absolute top-1/2 left-admin-md -translate-y-1/2 text-admin-ink-subtle"
        />
        <Input
          ref={inputRef}
          placeholder={isPhone ? t("placeholderShort") : t("placeholder")}
          aria-keyshortcuts={ADMIN_SEARCH_SHORTCUT_KEY}
          enterKeyHint="search"
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          className={cn(
            "w-full min-w-0 rounded-admin-sm border border-admin-border bg-admin-surface-sunken pr-admin-2xl pl-admin-2xl text-admin-body-md text-admin-ink placeholder:text-admin-ink-subtle",
            "focus:border-admin-info focus:bg-admin-surface focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info",
            // 16px below 768px so iOS does not zoom into the field (ADMIN_DESIGN.md Typography).
            "max-md:text-[16px]",
            ADMIN_CONTROL_HEIGHT_CLASS,
          )}
        />
        {/* Shortcut hint inside the field; hidden while typing and on phones (no keyboard). */}
        {!draft && !isFocused && (
          <kbd
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-admin-sm hidden -translate-y-1/2 rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-xs text-admin-code-md text-admin-ink-muted md:inline-block"
          >
            {ADMIN_SEARCH_SHORTCUT_KEY}
          </kbd>
        )}
      </div>
      <Popover
        placement="bottom start"
        offset={4}
        className={cn(
          ADMIN_OVERLAY_ROOT_CLASS,
          "max-h-[70dvh] w-(--trigger-width) min-w-admin-decision-panel overflow-y-auto rounded-admin-md border border-admin-border bg-admin-surface shadow-admin-overlay outline-none data-[entering]:animate-admin-fade-in data-[exiting]:animate-admin-fade-out",
        )}
      >
        <ListBox<AdminSearchGroup>
          className="py-admin-xs outline-none"
          renderEmptyState={() => <SearchStatus state={state} term={term} />}
        >
          {(group) => (
            <ListBoxSection id={group.id} className="py-admin-xs [&+&]:border-t [&+&]:border-admin-border">
              <Header className="px-admin-md py-admin-xs text-admin-label-sm text-admin-ink-subtle">
                {t(`groups.${group.id}`)}
              </Header>
              <Collection items={group.items}>
                {(item) => <SearchResultItem item={item} term={term} />}
              </Collection>
            </ListBoxSection>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}

function SearchResultItem({ item, term }: { item: AdminSearchResult; term: string }) {
  const t = useTranslations("AdminSearch.details");
  return (
    <ListBoxItem
      id={item.id}
      href={item.href}
      textValue={item.title}
      className="flex cursor-pointer flex-col gap-admin-xs px-admin-md py-admin-sm outline-none data-[focused]:bg-admin-row-selected"
    >
      <span
        className={cn(
          "truncate text-admin-ink",
          item.titleIsCode ? "font-admin-mono text-admin-code-md" : "text-admin-label-md",
        )}
      >
        <AdminHighlightedText text={item.title} term={term} />
      </span>
      {item.details.map((detail) => (
        <span key={detail.label} className="flex min-w-0 gap-admin-xs text-admin-body-sm text-admin-ink-subtle">
          <span className="shrink-0">{t(detail.label)}:</span>
          <span
            className={cn(
              "min-w-0 truncate",
              detail.isCode ? "font-admin-mono text-admin-code-md text-admin-ink" : "text-admin-ink-muted",
            )}
          >
            <AdminHighlightedText text={detail.value} term={term} />
          </span>
        </span>
      ))}
    </ListBoxItem>
  );
}

/** What the popover says when there is no result to list. */
function SearchStatus({ state, term }: { state: AdminSearchState; term: string }) {
  const t = useTranslations("AdminSearch");
  const message = {
    tooShort: t("minLength", { count: ADMIN_SEARCH_MIN_LENGTH }),
    loading: t("searching"),
    error: t("failed"),
    done: t("empty", { term }),
  }[state.status];

  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={cn(
        "px-admin-md py-admin-sm text-admin-body-md",
        state.status === "error" ? "text-admin-danger" : "text-admin-ink-muted",
      )}
    >
      {message}
    </p>
  );
}
