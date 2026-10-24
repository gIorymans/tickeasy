"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextField } from "@/components/ui/form-field";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from "@/config/profile";
import { LEGAL_FIELD_LABELS, orgLegalSchema, profileErrorMessage } from "@/lib/organization/profile";
import { uploadOrgProfileFile } from "@/services/org-profile-service";
import type { OrgLegalValues, OrgProfileData, ProfileSensitiveAction } from "@/types/org-profile";
import { FileDropZone } from "../ui/file-drop-zone";
import { ProfileDialog } from "./profile-dialog";
import { ProfileOtp } from "./profile-otp";

/** Tax identity is immutable; this form only proposes a legal/payout version for review. */
export function LegalChangeForm({ data, onClose, onSuccess }: { data: OrgProfileData; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<OrgLegalValues>({ defaultValues: data.legal, resolver: zodResolver(orgLegalSchema), mode: "onBlur" });
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [action, setAction] = useState<ProfileSensitiveAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = busy || form.formState.isSubmitting;
  const prepare = form.handleSubmit(async (values) => {
    setError(null);
    if (!reason.trim()) { setError("Nhập lý do thay đổi để người duyệt đối chiếu hồ sơ."); return; }
    if (JSON.stringify(values) === JSON.stringify(data.legal) && !file) { setError("Thay đổi ít nhất một thông tin hoặc bổ sung giấy tờ mới."); return; }
    if ((values.legal_name !== data.legal.legal_name || values.legal_representative_name !== data.legal.legal_representative_name) && !file) { setError("Bổ sung giấy tờ chứng minh khi đổi tên pháp lý hoặc Người đại diện pháp luật."); return; }
    try {
      const upload = file ? await uploadOrgProfileFile(file, true) : null;
      setAction({ type: "legal", values, reason: reason.trim(), documents: upload ? [upload.document] : [] });
    } catch (cause) { setError(profileErrorMessage(cause)); }
  });
  return <ProfileDialog title="Yêu cầu thay đổi pháp lý và tài khoản nhận tiền" pending={pending} onClose={onClose}>
    <p className="bg-info-surface p-lg text-body-sm">Thông tin cũ tiếp tục có hiệu lực đến khi Quản lý nền tảng duyệt. Đổi tài khoản nhận tiền sẽ thông báo tới mọi Quản lý tổ chức; kỳ quyết toán chờ chi chưa được ghi nhận đã chi trước khi yêu cầu được xử lý.</p>
    <p className="text-body-sm text-ink-muted">Mã số thuế: <span className="font-mono">{data.tax_code ?? "Chưa có"}</span>. Không thể thay đổi; pháp nhân mới phải đăng ký tổ chức mới.</p>
    {action ? <>
      <h3 className="text-label-lg">Xem lại đề xuất</h3>
      <dl className="flex flex-col gap-md text-body-sm">{(Object.keys(LEGAL_FIELD_LABELS) as (keyof OrgLegalValues)[]).filter((key) => action.type === "legal" && action.values[key] !== data.legal[key]).map((key) => <div key={key} className="border-b border-border pb-md"><dt className="text-label-md">{LEGAL_FIELD_LABELS[key]}</dt><dd className="mt-xs flex flex-col gap-xs break-words"><s className="text-ink-subtle">{data.legal[key] ?? "Chưa có"}</s><strong className="font-semibold">{action.type === "legal" ? action.values[key] : ""}</strong></dd></div>)}</dl>
      <p className="text-body-sm">Lý do: {reason}</p>
      {file && <p className="break-all text-body-sm">Giấy tờ: {file.name}</p>}
      <ProfileOtp action={action} onBack={() => setAction(null)} onSuccess={onSuccess} onBusyChange={setBusy} />
    </> : <form noValidate onSubmit={prepare} className="flex flex-col gap-lg" aria-busy={pending}>
      {(Object.keys(LEGAL_FIELD_LABELS) as (keyof OrgLegalValues)[]).map((key) => <TextField key={key} label={LEGAL_FIELD_LABELS[key]} size="compact" maxLength={key === "bank_account_number" ? 20 : 200} inputMode={key === "bank_account_number" ? "numeric" : undefined} helper={key === "bank_account_holder" ? "Phải khớp tên pháp lý. Doanh nghiệp dùng tài khoản doanh nghiệp; cá nhân dùng tài khoản chính chủ." : undefined} disabled={pending} error={form.formState.errors[key]?.message} {...form.register(key)} />)}
      <FileDropZone label="Giấy tờ chứng minh thay đổi" formatsLabel="JPG, PNG, WebP" acceptedTypes={AVATAR_MIME_TYPES} maxBytes={AVATAR_MAX_BYTES} recommendation="ảnh rõ nét, đủ các thông tin cần đối chiếu" file={file} onFileChange={setFile} isDisabled={pending} />
      <TextAreaField label="Lý do thay đổi" value={reason} onChange={(event) => setReason(event.target.value)} disabled={pending} />
      {error && <p role="alert" className="text-body-sm text-danger">{error}</p>}
      <Button size="compact" type="submit" disabled={pending}>{pending ? "Đang chuẩn bị..." : "Xem lại và xác thực OTP"}</Button>
    </form>}
  </ProfileDialog>;
}
