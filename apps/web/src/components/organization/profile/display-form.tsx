"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextField } from "@/components/ui/form-field";
import { FileDropZone } from "../ui/file-drop-zone";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from "@/config/profile";
import { DESCRIPTION_MAX_LENGTH, DISPLAY_NAME_MAX_LENGTH } from "@/lib/organizer/application-form";
import { orgDisplaySchema, profileErrorMessage } from "@/lib/organization/profile";
import { uploadOrgProfileFile } from "@/services/org-profile-service";
import type { OrgDisplayValues } from "@/types/org-profile";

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
  return <section aria-labelledby="org-display-heading" className="bg-surface p-lg sm:p-xl">
    <div className="mb-xl flex flex-col gap-xs"><h2 id="org-display-heading" className="text-headline-md">Thông tin hiển thị</h2><p className="text-body-sm text-ink-muted">Quản lý tổ chức có thể sửa. Thay đổi có hiệu lực ngay sau khi lưu.</p></div>
    <form noValidate onSubmit={submit} className="flex max-w-reading-max flex-col gap-lg" aria-busy={pending}>
      <TextField label="Tên hiển thị" size="compact" maxLength={DISPLAY_NAME_MAX_LENGTH} helper={`Tối đa ${DISPLAY_NAME_MAX_LENGTH} ký tự.`} disabled={pending} error={form.formState.errors.display_name?.message} {...form.register("display_name")} />
      <FileDropZone label="Logo (không bắt buộc)" acceptedTypes={AVATAR_MIME_TYPES} maxBytes={AVATAR_MAX_BYTES} formatsLabel="JPG, PNG, WebP" recommendation="ảnh vuông" file={file} existingFile={form.getValues("logo_url") ? { name: "Logo tổ chức", thumbnailUrl: form.getValues("logo_url") } : null} isDisabled={pending} onFileChange={(value) => { setFile(value); setSaved(false); }} />
      {(file || logoKey) && <Button variant="tertiary" className="self-start" disabled={pending} onClick={() => { setFile(null); form.setValue("logo_key", null, { shouldDirty: true }); form.setValue("logo_url", null, { shouldDirty: true }); }}>Gỡ logo</Button>}
      <TextAreaField label="Mô tả" optionalText="(không bắt buộc)" maxLength={DESCRIPTION_MAX_LENGTH} helper={`Tối đa ${DESCRIPTION_MAX_LENGTH} ký tự.`} disabled={pending} error={form.formState.errors.description?.message} {...form.register("description", { setValueAs: (value: string) => value.trim() || null })} />
      <div className="grid gap-lg sm:grid-cols-2">
        <TextField label="Email liên hệ" optionalText="(không bắt buộc)" size="compact" type="email" disabled={pending} error={form.formState.errors.contact_email?.message} {...form.register("contact_email", { setValueAs: (value: string) => value.trim() || null })} />
        <TextField label="Số điện thoại liên hệ" optionalText="(không bắt buộc)" size="compact" type="tel" disabled={pending} error={form.formState.errors.contact_phone?.message} {...form.register("contact_phone", { setValueAs: (value: string) => value.trim() || null })} />
      </div>
      {error && <p role="alert" className="text-body-sm text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-md"><Button type="submit" size="compact" disabled={pending || !dirty}>{pending ? "Đang lưu..." : "Lưu thông tin hiển thị"}</Button><p role="status" className="text-body-sm text-ink-muted">{dirty ? "Có thay đổi chưa lưu" : saved ? "Đã lưu. Thông tin mới có hiệu lực ngay." : "Chưa có thay đổi cần lưu."}</p></div>
    </form>
  </section>;
}
