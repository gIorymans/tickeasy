"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useContext, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ComboBox,
  ComboBoxStateContext,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  type Key,
} from "react-aria-components";
import { KEYWORD_DEBOUNCE_MS, KEYWORD_MAX_LENGTH } from "@/config/search";
import { useDebouncedCallback } from "@/hooks/use-debounce";
import { useKeywordSuggestions } from "@/hooks/use-keyword-suggestions";
import { normalizeKeyword } from "@/lib/search/search-filters";

interface SearchKeywordFieldProps {
  /** Keyword currently applied (from the URL). */
  value: string;
  /** Applies a keyword; called after a pause in typing, on Enter, or when a suggestion is picked. */
  onCommit: (keyword: string) => void;
}

// The gateway already matches suggestions (accent-insensitive); do not filter them again.
const KEEP_ALL_SUGGESTIONS = () => true;

/**
 * Opens or closes the suggestion list from outside react-aria's own triggers.
 * react-aria only tries to open the list on a keystroke, when the debounced suggestions
 * for that text have not arrived yet; this opens it once they do.
 */
function SuggestionListSync({ shouldBeOpen, hasItems }: { shouldBeOpen: boolean; hasItems: boolean }) {
  // state.collection stays empty while the list is closed, so the item count comes from the caller.
  const state = useContext(ComboBoxStateContext);

  useEffect(() => {
    if (!state) return;
    if (shouldBeOpen && hasItems && state.isFocused && !state.isOpen) state.open(null, "input");
    if (!shouldBeOpen && state.isOpen) state.close();
  }, [state, shouldBeOpen, hasItems]);

  return null;
}

/**
 * Keyword filter with event name suggestions. Typing applies the keyword after a
 * short pause, so results follow the text without a request per keystroke.
 */
export function SearchKeywordField({ value, onCommit }: SearchKeywordFieldProps) {
  const t = useTranslations("Search");
  const [draft, setDraft] = useState(value);
  const [appliedValue, setAppliedValue] = useState(value);
  // True from a keystroke until the buyer picks, submits, presses Esc, blurs or clears the field.
  const [isTyping, setTyping] = useState(false);
  const pickedTextRef = useRef<string | null>(null);
  const suggestions = useKeywordSuggestions(draft);
  const debouncedCommit = useDebouncedCallback(
    (text: string) => onCommit(normalizeKeyword(text)),
    KEYWORD_DEBOUNCE_MS,
  );

  // Follow keyword changes made elsewhere (removing the keyword chip, "Clear all"),
  // but not our own commits: those are trimmed and would eat a space being typed.
  if (value !== appliedValue) {
    setAppliedValue(value);
    if (value !== normalizeKeyword(draft)) setDraft(value);
  }

  const handleInputChange = (text: string) => {
    setDraft(text);
    // react-aria writes the picked suggestion into the field; that is not typing.
    if (text === pickedTextRef.current) {
      pickedTextRef.current = null;
      return;
    }
    pickedTextRef.current = null;
    setTyping(normalizeKeyword(text) !== "");
    debouncedCommit.run(text);
  };

  const handleSelectionChange = (key: Key | null) => {
    const picked = suggestions.find((item) => item.id === key);
    if (!picked) return;
    debouncedCommit.cancel();
    pickedTextRef.current = picked.text;
    setTyping(false);
    setDraft(picked.text);
    onCommit(normalizeKeyword(picked.text));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    debouncedCommit.cancel();
    setTyping(false);
    onCommit(normalizeKeyword(draft));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Escape") return;
    // Esc on an open list only closes it; without this the native search input also clears the keyword.
    if (event.currentTarget.getAttribute("aria-expanded") === "true") event.preventDefault();
    setTyping(false);
  };

  return (
    <form role="search" onSubmit={handleSubmit} className="min-w-0">
      <ComboBox
        inputValue={draft}
        onInputChange={handleInputChange}
        selectedKey={null}
        onSelectionChange={handleSelectionChange}
        items={suggestions}
        defaultFilter={KEEP_ALL_SUGGESTIONS}
        allowsCustomValue
        menuTrigger="input"
        className="flex min-w-0 flex-col gap-xs"
      >
        <SuggestionListSync shouldBeOpen={isTyping} hasItems={suggestions.length > 0} />
        <Label className="text-label-md text-ink-muted">{t("keywordLabel")}</Label>
        <div className="relative">
          <Search
            aria-hidden
            size={20}
            strokeWidth={1.75}
            className="pointer-events-none absolute top-1/2 left-md -translate-y-1/2 text-ink-subtle"
          />
          <Input
            type="search"
            maxLength={KEYWORD_MAX_LENGTH}
            placeholder={t("keywordPlaceholder")}
            enterKeyHint="search"
            onKeyDown={handleKeyDown}
            onBlur={() => setTyping(false)}
            className="h-3xl w-full rounded-sm border border-border-strong bg-surface pr-md pl-[40px] text-body-md text-ink outline-none placeholder:text-ink-subtle data-[focused]:border-info data-[focused]:ring-1 data-[focused]:ring-info"
          />
        </div>
        <Popover
          placement="bottom start"
          className="max-h-[320px] w-(--trigger-width) overflow-auto rounded-md bg-surface py-xs shadow-overlay outline-none"
        >
          <ListBox aria-label={t("suggestionsLabel")} className="outline-none">
            {(item: (typeof suggestions)[number]) => (
              <ListBoxItem
                id={item.id}
                textValue={item.text}
                className="flex min-h-tap-min cursor-pointer items-center px-lg py-sm text-body-md text-ink outline-none data-[focused]:bg-neutral"
              >
                <span className="line-clamp-2 break-words">{item.text}</span>
              </ListBoxItem>
            )}
          </ListBox>
        </Popover>
      </ComboBox>
    </form>
  );
}
