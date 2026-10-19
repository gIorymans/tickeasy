"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Header, Menu, MenuItem, MenuSection, MenuTrigger, Popover, Separator } from "react-aria-components";
import { cn } from "@/lib/cn";
import type { PlatformStaff } from "@/types/admin";
import { ADMIN_MENU_ITEM_CLASS, ADMIN_MENU_POPOVER_CLASS } from "./admin-locale-switcher";
import { ADMIN_CONTROL_HEIGHT_CLASS } from "./ui/admin-button-variants";

interface AdminAccountMenuProps {
  staff: PlatformStaff;
  isLoggingOut: boolean;
  onLogout: () => void;
}

/** Account menu of the app bar: the admin's name and email, then "Đăng xuất". */
export function AdminAccountMenu({ staff, isLoggingOut, onLogout }: AdminAccountMenuProps) {
  const t = useTranslations("AdminShell");

  return (
    <MenuTrigger>
      <Button
        aria-label={t("accountMenu", { name: staff.name })}
        isDisabled={isLoggingOut}
        className={cn(
          "inline-flex min-w-0 items-center gap-admin-xs rounded-admin-sm px-admin-sm text-admin-label-md text-admin-ink hover:bg-admin-row-hover data-[disabled]:text-admin-ink-muted",
          ADMIN_CONTROL_HEIGHT_CLASS,
        )}
      >
        <span className="max-w-admin-sidebar truncate">{isLoggingOut ? t("loggingOut") : staff.name}</span>
        <ChevronDown aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
      </Button>
      <Popover placement="bottom end" offset={4} className={ADMIN_MENU_POPOVER_CLASS}>
        <Menu className="max-w-admin-decision-panel outline-none">
          <MenuSection>
            <Header className="flex flex-col gap-admin-xs px-admin-md py-admin-sm">
              <span className="text-admin-label-md break-words text-admin-ink">{staff.name}</span>
              <span className="text-admin-body-sm break-all text-admin-ink-subtle">{staff.email}</span>
            </Header>
          </MenuSection>
          <Separator className="my-admin-xs h-px bg-admin-border" />
          <MenuSection>
            <MenuItem onAction={onLogout} className={ADMIN_MENU_ITEM_CLASS}>
              {t("logout")}
            </MenuItem>
          </MenuSection>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
