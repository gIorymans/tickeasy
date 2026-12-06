"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextField } from "@/components/ui/form-field";
import { FileDropZone } from "../ui/file-drop-zone";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES, LOGO_MIN_SIZE } from "@/config/profile";
import { DESCRIPTION_MAX_LENGTH, DISPLAY_NAME_MAX_LENGTH } from "@/lib/organizer/application-form";
import { orgDisplaySchema, profileErrorMessage } from "@/lib/organization/profile";
import { uploadOrgProfileFile } from "@/services/org-profile-service";
import type { OrgDisplayValues } from "@/types/org-profile";
import { ProfileNote, ProfileSection } from "./profile-section";

/** Public organization identity is editable by every manager and takes effect on save. */
export function DisplayForm({ initial, onSave }: { initial: OrgDisplayValues; onSave: (values: OrgDisplayValues) => Promise<unknown> }) {
  const form = useForm<OrgDisplayValues>({ defaultValues: initial, resolver: zodResolver(orgDisplaySchema), mode: "onBlur" });
  const logoKey = useWatch({ control: form.control, name: "logo_key" });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = form.formState.isDirty || file !== null;
  const pending = form.formState.isSubmitting;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const submit = form.handleSubmit(async (values) => {
    setError(null); setSaved(false);
    try {
      const upload = file ? await uploadOrgProfileFile(file, false) : null;
      const next = upload ? { ...values, logo_key: upload.document.key, logo_url: upload.url } : values;
      await onSave(next);
      form.reset(next); setFile(null); setSaved(true);
    } catch (cause) { setError(profileErrorMessage(cause)); }
  });
  return <ProfileSection title="Thông tin hiển thị">
    <form noValidate onSubmit={submit} className="flex max-w-reading-max flex-col gap-lg" aria-busy={pending}>
      <TextField label="Tên hiển thị" size="compact" maxLength={DISPLAY_NAME_MAX_LENGTH} disabled={pending} error={form.formState.errors.display_name?.message} {...form.register("display_name")} />
      <FileDropZone label="Logo (không bắt buộc)" acceptedTypes={AVATAR_MIME_TYPES} maxBytes={AVATAR_MAX_BYTES} formatsLabel="JPG, PNG, WebP" recommendation={`ảnh vuông, tối thiểu ${LOGO_MIN_SIZE} x ${LOGO_MIN_SIZE} px`} thumbnailShape="square" minImageSize={LOGO_MIN_SIZE} file={file} existingFile={form.getValues("logo_url") ? { name: "Logo tổ chức", thumbnailUrl: form.getValues("logo_url") } : null} isDisabled={pending} onFileChange={(value) => { setFile(value); setSaved(false); }} removeLabel="Gỡ logo" onRemove={file || logoKey ? () => { setFile(null); setSaved(false); form.setValue("logo_key", null, { shouldDirty: true }); form.setValue("logo_url", null, { shouldDirty: true }); } : undefined} />
      <TextAreaField label="Mô tả" optionalText="(không bắt buộc)" maxLength={DESCRIPTION_MAX_LENGTH} disabled={pending} error={form.formState.errors.description?.message} {...form.register("description", { setValueAs: (value: string | null | undefined) => value?.trim() || null })} />
      <div className="grid gap-lg sm:grid-cols-2">
        <TextField label="Email liên hệ" optionalText="(không bắt buộc)" size="compact" type="email" disabled={pending} error={form.formState.errors.contact_email?.message} {...form.register("contact_email", { setValueAs: (value: string | null | undefined) => value?.trim() || null })} />
        <TextField label="Số điện thoại liên hệ" optionalText="(không bắt buộc)" size="compact" type="tel" disabled={pending} error={form.formState.errors.contact_phone?.message} {...form.register("contact_phone", { setValueAs: (value: string | null | undefined) => value?.trim() || null })} />
      </div>
      {error && <ProfileNote tone="danger" icon={<CircleAlert strokeWidth={1.75} aria-hidden="true" />}><span role="alert">{error}</span></ProfileNote>}
      <div className="flex flex-wrap items-center gap-md">
        <Button type="submit" size="compact" disabled={pending || !dirty}>{pending ? "Đang lưu..." : "Lưu thay đổi"}</Button>
        <p role="status" className="flex items-center gap-xs text-body-sm text-ink-muted">{dirty ? "Có thay đổi chưa lưu" : saved && <><Check className="size-4" strokeWidth={2} aria-hidden="true" />Đã lưu</>}</p>
      </div>
    </form>
  </ProfileSection>;
}
