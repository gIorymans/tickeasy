import { getTranslations } from "next-intl/server";
import { InlineError } from "@/components/feedback/inline-error";
import { RefreshButton } from "@/components/feedback/refresh-button";
import type { AppLocale } from "@/i18n/routing";
import { getCachedCategories, getCachedCategoryPreviewEvents } from "@/services/catalog-cache";
import type { Category } from "@/types/catalog";
import { CategoryPreviewPicker, type CategoryPreview } from "./category-preview-picker";

/**
 * Every category with its first upcoming events, loaded up front so switching chips is instant.
 * A category whose events fail keeps `events: null` and shows its own error when picked.
 */
async function loadCategoryPreviews(locale: AppLocale): Promise<CategoryPreview[]> {
  const categories: Category[] = await getCachedCategories(locale);
  const results = await Promise.allSettled(
    categories.map((category) => getCachedCategoryPreviewEvents(locale, category.slug)),
  );
  return categories.map((category, index) => {
    const result = results[index];
    if (result.status === "fulfilled") return { category, events: result.value };
    console.error(`Failed to load events of category ${category.slug}`, result.reason);
    return { category, events: null };
  });
}

/** Category chips; the picked category (the first by default) shows its next events and a link to search. */
export async function CategorySections({ locale }: { locale: AppLocale }) {
  const t = await getTranslations({ locale, namespace: "Home" });

  let previews: CategoryPreview[];
  try {
    previews = await loadCategoryPreviews(locale);
  } catch (error) {
    console.error("Failed to load categories", error);
    return (
      <section aria-labelledby="home-categories" className="flex flex-col gap-md">
        <h2 id="home-categories" className="text-headline-md text-ink">
          {t("categoriesHeading")}
        </h2>
        <InlineError
          message={t("categoriesError")}
          action={<RefreshButton pendingLabel={t("retrying")}>{t("retry")}</RefreshButton>}
        />
      </section>
    );
  }

  if (previews.length === 0) return null;

  return (
    <section aria-labelledby="home-categories" className="flex flex-col gap-md">
      <h2 id="home-categories" className="text-headline-md text-ink">
        {t("categoriesHeading")}
      </h2>
      <CategoryPreviewPicker previews={previews} />
    </section>
  );
}
