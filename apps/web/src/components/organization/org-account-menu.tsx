"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Menu, MenuItem, MenuTrigger, Popover, Separator } from "react-aria-components";
import { ROUTES } from "@/config/routes";
import { useLogout } from "@/hooks/use-logout";
import { LogoutStatus } from "@/components/layout/logout-status";
import { useSession } from "@/hooks/use-session";

const MENU_ITEM_CLASS =
  "flex h-tap-min cursor-pointer items-center px-lg text-body-md text-ink outline-none data-[focused]:bg-neutral";

/** Account menu of the workspace: back to the personal buyer space, or sign out. */
export function OrgAccountMenu() {
  const t = useTranslations("Header");
  const tOrg = useTranslations("OrgHeader");
  const session = useSession();
  const logout = useLogout();

  const account = session.account;
  const name = account ? (account.displayName ?? account.fullName ?? account.email) : "";
  const initial = name.trim().charAt(0).toUpperCase();

  return (
    <div className="relative">
      <MenuTrigger>
        <Button
          aria-label={t("accountMenu", { name })}
          isDisabled={logout.isPending || !account}
          className="inline-flex h-tap-min min-w-tap-min items-center gap-xs rounded-sm px-xs text-label-md text-ink data-[disabled]:text-ink-muted"
        >
          <span
            aria-hidden
            className="inline-flex size-2xl shrink-0 items-center justify-center rounded-full bg-ink text-label-md text-on-ink"
          >
            {initial}
          </span>
          <ChevronDown aria-hidden size={20} strokeWidth={1.75} />
        </Button>
        <Popover
          placement="bottom end"
          className="min-w-[220px] rounded-md bg-surface py-xs shadow-overlay outline-none"
        >
          <Menu className="outline-none">
            <MenuItem href={ROUTES.home} className={MENU_ITEM_CLASS}>
              {tOrg("switchToBuyer")}
            </MenuItem>
            <Separator className="my-xs h-px bg-border" />
            <MenuItem onAction={() => logout.mutate()} className={MENU_ITEM_CLASS}>
              {t("logout")}
            </MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
      <LogoutStatus isPending={logout.isPending} isError={logout.isError} />
    </div>
  );
}
