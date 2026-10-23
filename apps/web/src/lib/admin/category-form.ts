import type { AdminCategoryInput } from "@/types/admin";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "./slug";

export const CATEGORY_NAME_MAX_LENGTH = 60;

/** Field-level error of a category form; the UI maps each one to a message. */
export type CategoryFieldError = "nameViRequired" | "nameEnRequired" | "slugRequired" | "slugInvalid" | "slugTaken";

export type CategoryFormErrors = Partial<Record<keyof AdminCategoryInput, CategoryFieldError>>;

/** Rejection of a create or edit by the server, carrying the same field errors as the form. */
export class CategoryValidationError extends Error {
  constructor(readonly errors: CategoryFormErrors) {
    super("Category validation failed");
    this.name = "CategoryValidationError";
  }
}

/** Input with surrounding spaces removed, the form it is saved in. */
export function trimCategoryInput(input: AdminCategoryInput): AdminCategoryInput {
  return { name_vi: input.name_vi.trim(), name_en: input.name_en.trim(), slug: input.slug.trim() };
}

/**
 * Rules of TASK 15.2: both names required, slug in URL form and not used by another category.
 * @param isSlugTaken true when another category already uses the slug
 */
export function validateCategoryInput(
  input: AdminCategoryInput,
  isSlugTaken: (slug: string) => boolean,
): CategoryFormErrors {
  const value = trimCategoryInput(input);
  const errors: CategoryFormErrors = {};
  if (!value.name_vi || value.name_vi.length > CATEGORY_NAME_MAX_LENGTH) errors.name_vi = "nameViRequired";
  if (!value.name_en || value.name_en.length > CATEGORY_NAME_MAX_LENGTH) errors.name_en = "nameEnRequired";
  if (!value.slug) errors.slug = "slugRequired";
  else if (!SLUG_PATTERN.test(value.slug) || value.slug.length > SLUG_MAX_LENGTH) errors.slug = "slugInvalid";
  else if (isSlugTaken(value.slug)) errors.slug = "slugTaken";
  return errors;
}
