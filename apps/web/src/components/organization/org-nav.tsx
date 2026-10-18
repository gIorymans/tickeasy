"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isOrgNavItemActive, type OrgNavItem } from "@/lib/organization/permissions";

interface OrgNavProps {
  items: OrgNavItem[];
  pathname: string;
}

/**
 * Organization-level text navigation (`org-nav-item`). The current section has ink text and a
 * 2px ink underline; items carry no icons (ORGANIZATION_DESIGN.md Imagery).
 */
export function OrgNav({ items, pathname }: OrgNavProps) {
  const t = useTranslations("OrgHeader");
  const tPages = useTranslations("OrgPages");

  return (
    <nav aria-label={t("navLabel")} className="h-full">
      <ul className="flex h-full items-stretch">
        {items.map((item) => {
          const isActive = isOrgNavItemActive(item, pathname);
          return (
            <li key={item.key} className="flex">
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex items-center border-b-2 px-md text-label-md whitespace-nowrap transition-colors duration-120 ease-out",
                  isActive
                    ? "border-ink text-ink"
                    : "border-transparent text-ink-muted hover:text-ink",
                )}
              >
                {tPages(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
