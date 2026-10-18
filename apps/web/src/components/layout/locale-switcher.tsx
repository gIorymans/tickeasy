"use client";

import { Check, Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Suspense } from "react";
import { Button, Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";

function isAppLocale(value: unknown): value is AppLocale {
  return routing.locales.some((locale) => locale === value);
}

/** Switches between vi and en while staying on the current page and query. */
export function LocaleSwitcher() {
  // The pathname is unknown while prerendering a route with a runtime param.
  return (
    <Suspense fallback={<LocaleMenu pathname={null} />}>
      <LocaleMenuForCurrentPath />
    </Suspense>
  );
}

function LocaleMenuForCurrentPath() {
  return <LocaleMenu pathname={usePathname()} />;
}

/** @param pathname locale-free current path; null keeps the trigger disabled */
function LocaleMenu({ pathname }: { pathname: string | null }) {
  const t = useTranslations("Header");
  const tLocale = useTranslations("Locale");
  const locale = useLocale();
  const router = useRouter();
  const currentLocale: AppLocale = isAppLocale(locale) ? locale : routing.defaultLocale;

  const switchTo = (nextLocale: AppLocale) => {
    if (nextLocale === currentLocale || pathname === null) return;
    router.replace(`${pathname}${window.location.search}`, { locale: nextLocale });
  };

  return (
    <MenuTrigger>
      <Button
        isDisabled={pathname === null}
        aria-label={t("language", { current: tLocale(currentLocale) })}
        className="inline-flex h-tap-min min-w-tap-min items-center justify-center gap-xs rounded-sm px-xs text-label-md text-ink"
      >
        <Languages aria-hidden size={20} strokeWidth={1.75} />
        <span>{currentLocale.toUpperCase()}</span>
      </Button>
      <Popover
        placement="bottom end"
        className="min-w-[180px] rounded-md bg-surface py-xs shadow-overlay outline-none"
      >
        <Menu
          selectionMode="single"
          selectedKeys={[currentLocale]}
          onAction={(key) => {
            if (isAppLocale(key)) switchTo(key);
          }}
          className="outline-none"
        >
          {routing.locales.map((item) => (
            <MenuItem
              key={item}
              id={item}
              lang={item}
              className="flex h-tap-min cursor-pointer items-center justify-between gap-md px-lg text-body-md text-ink outline-none data-[focused]:bg-neutral"
            >
              {({ isSelected }) => (
                <>
                  <span>{tLocale(item)}</span>
                  {isSelected && <Check aria-hidden size={20} strokeWidth={1.75} />}
                </>
              )}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
