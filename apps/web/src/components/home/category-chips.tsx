import { getTranslations } from "next-intl/server";
import { InlineError } from "@/components/feedback/inline-error";
import { RefreshButton } from "@/components/feedback/refresh-button";
import { ROUTES, SEARCH_CATEGORY_PARAM } from "@/config/routes";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { getCachedCategories } from "@/services/catalog-cache";
import type { Category } from "@/types/catalog";

/** Horizontally scrolling category chips; each opens the search page filtered by that category. */
export async function CategoryChips({ locale }: { locale: AppLocale }) {
  const t = await getTranslations({ locale, namespace: "Home" });

  let categories: Category[];
  try {
    categories = await getCachedCategories(locale);
  } catch (error) {
    console.error("Failed to load categories", error);
    return (
      <nav aria-labelledby="home-categories" className="flex flex-col gap-md">
        <h2 id="home-categories" className="text-headline-md text-ink">
          {t("categoriesHeading")}
        </h2>
        <InlineError
          message={t("categoriesError")}
          action={<RefreshButton pendingLabel={t("retrying")}>{t("retry")}</RefreshButton>}
        />
      </nav>
    );
  }

  if (categories.length === 0) return null;

  return (
    <nav aria-labelledby="home-categories" className="flex flex-col gap-md">
      <h2 id="home-categories" className="text-headline-md text-ink">
        {t("categoriesHeading")}
      </h2>
      <ul className="-mx-margin-mobile flex gap-sm overflow-x-auto px-margin-mobile md:mx-0 md:px-0">
        {categories.map((category) => (
          <li key={category.id} className="shrink-0">
            <Link
              href={{ pathname: ROUTES.search, query: { [SEARCH_CATEGORY_PARAM]: category.slug } }}
              className="group inline-flex min-h-tap-min items-center"
            >
              <span className="inline-flex h-[36px] items-center rounded-sm border border-border-strong bg-surface px-md text-label-md whitespace-nowrap text-ink transition-colors duration-120 ease-out group-hover:border-ink">
                {category.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
