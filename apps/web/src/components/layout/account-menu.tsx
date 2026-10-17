"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Menu, MenuItem, MenuTrigger, Popover, Separator } from "react-aria-components";
import { ROUTES } from "@/config/routes";
import { useLogout } from "@/hooks/use-logout";
import type { Account } from "@/types/account";

const MENU_ITEM_CLASS =
  "flex h-tap-min cursor-pointer items-center px-lg text-body-md text-ink outline-none data-[focused]:bg-neutral";

function getDisplayName(account: Account): string {
  return account.displayName ?? account.fullName ?? account.email;
}

/** Account menu for signed-in buyers: tickets, orders, profile and sign out. */
export function AccountMenu({ account }: { account: Account }) {
  const t = useTranslations("Header");
  const logout = useLogout();
  const name = getDisplayName(account);
  const initial = name.trim().charAt(0).toUpperCase();

  return (
    <div className="relative">
      <MenuTrigger>
        <Button
          aria-label={t("accountMenu", { name })}
          isDisabled={logout.isPending}
          className="inline-flex h-tap-min min-w-tap-min items-center gap-sm rounded-sm px-xs text-label-md text-ink data-[disabled]:text-ink-muted"
        >
          <span
            aria-hidden
            className="inline-flex size-2xl shrink-0 items-center justify-center rounded-full bg-ink text-label-md text-on-ink"
          >
            {initial}
          </span>
          <span className="hidden max-w-[160px] truncate lg:inline">{name}</span>
          <ChevronDown aria-hidden size={20} strokeWidth={1.75} className="hidden md:inline" />
        </Button>
        <Popover
          placement="bottom end"
          className="min-w-[220px] rounded-md bg-surface py-xs shadow-overlay outline-none"
        >
          <Menu className="outline-none">
            <MenuItem href={ROUTES.myTickets} className={MENU_ITEM_CLASS}>
              {t("myTickets")}
            </MenuItem>
            <MenuItem href={ROUTES.orders} className={MENU_ITEM_CLASS}>
              {t("orders")}
            </MenuItem>
            <MenuItem href={ROUTES.profile} className={MENU_ITEM_CLASS}>
              {t("profile")}
            </MenuItem>
            <Separator className="my-xs h-px bg-border" />
            <MenuItem onAction={() => logout.mutate()} className={MENU_ITEM_CLASS}>
              {t("logout")}
            </MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
      {(logout.isPending || logout.isError) && (
        <p
          role={logout.isError ? "alert" : "status"}
          className="absolute top-full right-0 z-10 mt-xs w-[240px] rounded-md bg-surface p-md text-body-sm text-ink shadow-overlay"
        >
          {logout.isPending ? t("loggingOut") : t("logoutFailed")}
        </p>
      )}
    </div>
  );
}
