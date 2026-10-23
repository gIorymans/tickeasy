import { CategoryValidationError, trimCategoryInput, validateCategoryInput } from "@/lib/admin/category-form";
import type { ApiResponse } from "@/lib/api/types";
import type { AdminCategoryDto, AdminCategoryInput } from "@/types/admin";
import type { CategoryDto } from "@/types/catalog";
import { appendMockAuditEntry, seedMockAuditLog } from "./admin-review.mock";
import { CATEGORIES, countMockEventsInCategory } from "./catalog.mock";
import { withMockLatency } from "./mock-utils";
import { assertMockSession } from "./session.mock";

const SEEDED_AT = new Date(Date.now() - 400 * 24 * 3_600_000).toISOString();

CATEGORIES.forEach((category) => {
  seedMockAuditLog(category.id, [
    { id: `${category.id}-created`, occurred_at: SEEDED_AT, actor: null, action: "Tạo danh mục", note: null },
  ]);
});

function ordered(): CategoryDto[] {
  return [...CATEGORIES].sort((a, b) => a.display_order - b.display_order);
}

function toDto(category: CategoryDto): AdminCategoryDto {
  return {
    id: category.id,
    slug: category.slug,
    name: { ...category.name },
    display_order: category.display_order,
    is_active: category.is_active,
    event_count: countMockEventsInCategory(category.slug),
  };
}

/** Renumbers display_order 1..n in the given order. */
function renumber(list: CategoryDto[]): void {
  list.forEach((category, index) => {
    category.display_order = index + 1;
  });
}

/** Mock of `GET /api/v1/admin/categories`, in display order (TASK 15.1). */
export function mockListCategories(signal?: AbortSignal): Promise<ApiResponse<AdminCategoryDto[]>> {
  assertMockSession();
  return withMockLatency(() => ({ data: ordered().map(toDto), meta: {} }), signal);
}

/** True when another category already uses `slug`. */
function isMockCategorySlugTaken(slug: string, exceptId: string | null): boolean {
  return CATEGORIES.some((category) => category.slug === slug && category.id !== exceptId);
}

/** Same rules as the form, checked again on save like the gateway would. */
function validate(input: AdminCategoryInput, exceptId: string | null): AdminCategoryInput {
  const errors = validateCategoryInput(input, (slug) => isMockCategorySlugTaken(slug, exceptId));
  if (Object.keys(errors).length > 0) throw new CategoryValidationError(errors);
  return trimCategoryInput(input);
}

/** Mock of `POST /api/v1/admin/categories`: a new category goes last and starts enabled. */
export function mockCreateCategory(input: AdminCategoryInput): Promise<ApiResponse<AdminCategoryDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const value = validate(input, null);
    const category: CategoryDto = {
      id: `cat-${Date.now().toString(16)}`,
      slug: value.slug,
      name: { vi: value.name_vi, en: value.name_en },
      display_order: CATEGORIES.length + 1,
      is_active: true,
    };
    CATEGORIES.push(category);
    renumber(ordered());
    seedMockAuditLog(category.id, []);
    appendMockAuditEntry(category.id, `Tạo danh mục ${value.name_vi} (${value.slug})`, null);
    return { data: toDto(category), meta: {} };
  }, undefined, 500);
}

function findOrThrow(id: string): CategoryDto {
  const category = CATEGORIES.find((item) => item.id === id);
  if (!category) throw new Error(`Không tìm thấy danh mục ${id}.`);
  return category;
}

/** Mock of `PUT /api/v1/admin/categories/{id}`. */
export function mockUpdateCategory(id: string, input: AdminCategoryInput): Promise<ApiResponse<AdminCategoryDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const category = findOrThrow(id);
    const value = validate(input, id);
    const previousSlug = category.slug;
    category.name = { vi: value.name_vi, en: value.name_en };
    category.slug = value.slug;
    appendMockAuditEntry(
      id,
      previousSlug === value.slug ? "Sửa tên danh mục" : `Sửa danh mục, đổi slug ${previousSlug} → ${value.slug}`,
      `${value.name_vi} / ${value.name_en}`,
    );
    return { data: toDto(category), meta: {} };
  }, undefined, 500);
}

/** Mock of `PATCH /api/v1/admin/categories/{id}` with `is_active`. */
export function mockSetCategoryActive(id: string, isActive: boolean): Promise<ApiResponse<AdminCategoryDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const category = findOrThrow(id);
    category.is_active = isActive;
    appendMockAuditEntry(
      id,
      isActive ? "Bật danh mục" : `Tắt danh mục (${countMockEventsInCategory(category.slug)} sự kiện đang thuộc danh mục)`,
      null,
    );
    return { data: toDto(category), meta: {} };
  }, undefined, 400);
}

/**
 * Mock of `PUT /api/v1/admin/categories/order`: saves the full order, used by the Up / Down
 * buttons and by drag and drop.
 * @param orderedIds every category id in the new display order
 */
export function mockReorderCategories(orderedIds: string[]): Promise<ApiResponse<AdminCategoryDto[]>> {
  assertMockSession();
  return withMockLatency(() => {
    if (orderedIds.length !== CATEGORIES.length || orderedIds.some((id) => !CATEGORIES.some((c) => c.id === id))) {
      throw new Error("Danh sách thứ tự không khớp với danh mục hiện có. Tải lại trang rồi thử lại.");
    }
    renumber(orderedIds.map(findOrThrow));
    return { data: ordered().map(toDto), meta: {} };
  }, undefined, 300);
}
