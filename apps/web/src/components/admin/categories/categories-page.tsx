"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import {
  useCategories,
  useCreateCategory,
  useReorderCategories,
  useSetCategoryActive,
  useUpdateCategory,
} from "@/hooks/use-admin-categories";
import type { AdminCategoryDto } from "@/types/admin";
import { CategoryFormDialog } from "./category-form-dialog";
import { CategoryList } from "./category-list";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

type FormState = { mode: "create" } | { mode: "edit"; category: AdminCategoryDto } | null;
type Feedback = { tone: "success" | "danger"; message: string } | null;

/** Screen Danh mục (TASK 15): ordered list, create and edit, on/off with consequences. */
export function CategoriesPage() {
  const describeError = useAdminErrorMessage();
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminCategories");
  const query = useCategories();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const setActive = useSetCategoryActive();
  const reorder = useReorderCategories();

  const [form, setForm] = useState<FormState>(null);
  const [disabling, setDisabling] = useState<AdminCategoryDto | null>(null);
  const [pendingToggleIds, setPendingToggleIds] = useState<ReadonlySet<string>>(new Set());
  const [feedback, setFeedback] = useState<Feedback>(null);
  // Read by screen readers after Up / Down, since the focused button stays in place.
  const [announcement, setAnnouncement] = useState("");

  const categories = query.data ?? [];
  const activeCount = categories.filter((item) => item.is_active).length;

  const handleMove = (id: string, toIndex: number) => {
    const from = categories.findIndex((item) => item.id === id);
    if (from === -1 || toIndex < 0 || toIndex >= categories.length || toIndex === from) return;
    const next = categories.map((item) => item.id);
    next.splice(from, 1);
    next.splice(toIndex, 0, id);
    const name = categories[from].name.vi;
    setAnnouncement(t("moved", { name, position: toIndex + 1 }));
    reorder.mutate(next, {
      onError: (error) => setFeedback({ tone: "danger", message: describeError(error, t("reorderFailed")) }),
    });
  };

  const setCategoryActive = async (category: AdminCategoryDto, isActive: boolean) => {
    setPendingToggleIds((current) => new Set(current).add(category.id));
    try {
      await setActive.mutateAsync({ id: category.id, isActive });
      setFeedback({
        tone: "success",
        message: isActive ? t("enabled", { name: category.name.vi }) : t("disabled", { name: category.name.vi }),
      });
    } finally {
      setPendingToggleIds((current) => {
        const next = new Set(current);
        next.delete(category.id);
        return next;
      });
    }
  };

  const handleToggle = (category: AdminCategoryDto) => {
    if (category.is_active) {
      // Turning off hides the category from buyers: confirm with the figures first.
      setDisabling(category);
      return;
    }
    setCategoryActive(category, true).catch((error: unknown) =>
      setFeedback({ tone: "danger", message: describeError(error, t("toggleFailed", { name: category.name.vi })) }),
    );
  };

  return (
    <AdminPage>
      <div className="flex flex-wrap items-start justify-between gap-admin-md">
        <AdminPageHeader
          title={tPages("categories")}
          description={query.data ? t("summary", { total: categories.length, active: activeCount }) : undefined}
        />
        <button
          type="button"
          onClick={() => setForm({ mode: "create" })}
          disabled={!query.data}
          className={adminButtonVariants({ variant: "primary" })}
        >
          <Plus aria-hidden size={16} strokeWidth={1.75} />
          {t("add")}
        </button>
      </div>

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {feedback && (
        <AdminNotice
          tone={feedback.tone}
          message={feedback.message}
          action={
            <button type="button" onClick={() => setFeedback(null)} className={adminButtonVariants({ variant: "ghost" })}>
              {t("dismiss")}
            </button>
          }
        />
      )}

      {query.isPending && (
        <div role="status" className="flex flex-col gap-admin-sm rounded-admin-md border border-admin-border bg-admin-surface p-admin-md">
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: 5 }, (_, index) => (
            <span key={index} aria-hidden className="block h-admin-xl rounded-admin-sm bg-admin-table-header" />
          ))}
        </div>
      )}

      {query.isError && (
        <AdminNotice
          tone="danger"
          message={t("error")}
          action={
            <button
              type="button"
              onClick={() => void query.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("retry")}
            </button>
          }
        />
      )}

      {query.data &&
        (categories.length === 0 ? (
          <p className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg text-admin-body-md text-admin-ink-muted">
            {t("empty")}
          </p>
        ) : (
          <>
            <CategoryList
              categories={categories}
              pendingToggleIds={pendingToggleIds}
              onMove={handleMove}
              onToggle={handleToggle}
              onEdit={(category) => setForm({ mode: "edit", category })}
            />
            <p className="text-admin-body-sm text-admin-ink-muted max-md:hidden">{t("dragHint")}</p>
          </>
        ))}

      {form && (
        <CategoryFormDialog
          category={form.mode === "edit" ? form.category : null}
          categories={categories}
          onClose={() => setForm(null)}
          onSubmit={async (input) => {
            if (form.mode === "edit") {
              await update.mutateAsync({ id: form.category.id, input });
              setFeedback({ tone: "success", message: t("saved", { name: input.name_vi }) });
            } else {
              await create.mutateAsync(input);
              setFeedback({ tone: "success", message: t("created", { name: input.name_vi }) });
            }
          }}
        />
      )}

      <AdminConfirmDialog
        isOpen={disabling !== null}
        onClose={() => setDisabling(null)}
        title={t("disable.title", { name: disabling?.name.vi ?? "" })}
        consequences={[
          t("disable.events", { count: disabling?.event_count ?? 0 }),
          t("disable.hidden"),
          t("disable.eventsStay"),
          t("disable.newEvents"),
        ]}
        confirmLabel={t("disable.confirm")}
        pendingLabel={t("disable.pending")}
        tone="danger"
        onConfirm={async () => {
          if (disabling) await setCategoryActive(disabling, false);
        }}
      />
    </AdminPage>
  );
}
