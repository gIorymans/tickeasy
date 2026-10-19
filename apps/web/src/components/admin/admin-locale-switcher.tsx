"use client";

import { Check, Languages } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import { isAppLocale, useLocaleSwitch } from "@/hooks/use-locale-switch";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/cn";
import { ADMIN_CONTROL_HEIGHT_CLASS } from "./ui/admin-button-variants";
import { ADMIN_OVERLAY_ROOT_CLASS } from "./ui/admin-overlay";

export const ADMIN_MENU_POPOVER_CLASS = cn(
  ADMIN_OVERLAY_ROOT_CLASS,
  "min-w-admin-sidebar rounded-admin-md border border-admin-border bg-admin-surface py-admin-xs shadow-admin-overlay outline-none data-[entering]:animate-admin-fade-in data-[exiting]:animate-admin-fade-out",
);

export const ADMIN_MENU_ITEM_CLASS = cn(
  "flex cursor-pointer items-center justify-between gap-admin-md px-admin-md text-admin-body-md text-admin-ink outline-none data-[focused]:bg-admin-row-hover",
  ADMIN_CONTROL_HEIGHT_CLASS,
);

/**
 * vi/en switch of the admin app bar. Reloads the same page and query in the other language.
 * @param pathname locale-free current path
 */
export function AdminLocaleSwitcher({ pathname }: { pathname: string }) {
  const t = useTranslations("AdminShell");
  const tLocale = useTranslations("Locale");
  const { currentLocale, switchTo } = useLocaleSwitch(pathname);

  return (
    <MenuTrigger>
      <Button
        aria-label={t("language", { current: tLocale(currentLocale) })}
        className={cn(
          "inline-flex items-center gap-admin-xs rounded-admin-sm px-admin-sm text-admin-label-md text-admin-ink hover:bg-admin-row-hover",
          ADMIN_CONTROL_HEIGHT_CLASS,
        )}
      >
        <Languages aria-hidden size={16} strokeWidth={1.75} />
        <span>{currentLocale.toUpperCase()}</span>
      </Button>
      <Popover placement="bottom end" offset={4} className={ADMIN_MENU_POPOVER_CLASS}>
        <Menu
          selectionMode="single"
          selectedKeys={[currentLocale]}
          onAction={(key) => {
            if (isAppLocale(key)) switchTo(key);
          }}
          className="outline-none"
        >
          {routing.locales.map((item) => (
            <MenuItem key={item} id={item} lang={item} className={ADMIN_MENU_ITEM_CLASS}>
              {({ isSelected }) => (
                <>
                  <span>{tLocale(item)}</span>
                  {isSelected && <Check aria-hidden size={16} strokeWidth={1.75} />}
                </>
              )}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
