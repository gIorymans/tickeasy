"use client";

import { useLocale } from "next-intl";
import { useState } from "react";
import {
  fieldsOfGroup,
  formatSystemParameterInput,
  parseSystemParameter,
  validateSystemParameterGroup,
  type SystemParameterError,
} from "@/lib/admin/system-parameters";
import type { SystemParameterGroup, SystemParameterKey, SystemParameterValuesDto } from "@/types/admin";

/**
 * Pending edits of one parameter group (TASK 19.3): the typed text per field, which fields
 * changed, their errors (range and cross-field rules) and the values to save.
 */
export function useParameterGroupDraft(group: SystemParameterGroup, saved: SystemParameterValuesDto) {
  const locale = useLocale();
  const fields = fieldsOfGroup(group);
  const [edits, setEdits] = useState<Partial<Record<SystemParameterKey, string>>>({});
  const [serverErrors, setServerErrors] = useState<Partial<Record<SystemParameterKey, SystemParameterError>>>({});

  const textOf = (key: SystemParameterKey) => {
    const field = fields.find((item) => item.key === key);
    return edits[key] ?? (field ? formatSystemParameterInput(field.unit, saved[key], locale) : "");
  };
  const parsed = Object.fromEntries(
    fields.map((field) => [field.key, edits[field.key] === undefined ? saved[field.key] : parseSystemParameter(field.unit, edits[field.key] ?? "")]),
  ) as Partial<Record<SystemParameterKey, number | null>>;

  const changedKeys = fields.filter((field) => edits[field.key] !== undefined && parsed[field.key] !== saved[field.key]).map((field) => field.key);
  const errors = { ...validateSystemParameterGroup(group, parsed), ...serverErrors };

  return {
    fields,
    textOf,
    /** Parsed value of a field, or null while it is empty or wrong. */
    valueOf: (key: SystemParameterKey) => {
      const value = parsed[key];
      return value === null || value === undefined || Number.isNaN(value) || errors[key] ? null : value;
    },
    errors,
    isDirty: changedKeys.length > 0,
    changedKeys,
    setText: (key: SystemParameterKey, text: string) => {
      setEdits((current) => ({ ...current, [key]: text }));
      setServerErrors((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    },
    /** Money fields get their thousands separators back once the field is left. */
    blur: (key: SystemParameterKey) => {
      const field = fields.find((item) => item.key === key);
      const value = parsed[key];
      if (field?.unit !== "money" || edits[key] === undefined || value === null || value === undefined || Number.isNaN(value)) return;
      setEdits((current) => ({ ...current, [key]: formatSystemParameterInput("money", value, locale) }));
    },
    setServerErrors,
    reset: () => {
      setEdits({});
      setServerErrors({});
    },
    /** Every value of the group, as it will be saved. */
    toValues: (): Partial<SystemParameterValuesDto> =>
      Object.fromEntries(fields.map((field) => [field.key, parsed[field.key] ?? saved[field.key]])),
  };
}

export type ParameterGroupDraft = ReturnType<typeof useParameterGroupDraft>;
