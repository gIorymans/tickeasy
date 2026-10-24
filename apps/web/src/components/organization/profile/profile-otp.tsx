"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { IS_MOCK_API } from "@/config/api";
import { Button } from "@/components/ui/button";
import { OtpInput, ResendCodeButton } from "../ui/otp-input";
import { profileErrorMessage } from "@/lib/organization/profile";
import { confirmProfileOtp, sendProfileOtp } from "@/services/org-profile-service";
import type { ProfileSensitiveAction } from "@/types/org-profile";

/** The caller freezes form values before this step; verification applies that exact snapshot. */
export function ProfileOtp({ action, onSuccess, onBack, danger = false, onBusyChange }: { action: ProfileSensitiveAction; onSuccess: () => Promise<void>; onBack: () => void; danger?: boolean; onBusyChange?: (value: boolean) => void }) {
  const [code, setCode] = useState("");
  const send = useMutation({ mutationFn: () => sendProfileOtp(action), onSuccess: () => setCode("") });
  const confirm = useMutation({ mutationFn: async () => {
    if (!send.data) return;
    await confirmProfileOtp(send.data.id, code);
    await onSuccess();
  } });
  const pending = send.isPending || confirm.isPending;
  useEffect(() => { onBusyChange?.(pending); }, [pending, onBusyChange]);
  const error = send.error ?? confirm.error;
  return <div className="flex flex-col gap-lg" aria-busy={pending}>
    <p className="text-body-sm text-ink-muted">Xác thực bằng mã gửi tới email của tài khoản đang đăng nhập. Mã có hiệu lực 5 phút, tối đa 5 lần thử.</p>
    {IS_MOCK_API && <p className="bg-neutral p-md text-body-sm">Chế độ mô phỏng: mã thử nghiệm là 123456; không gửi email thật.</p>}
    {!send.data ? <Button size="compact" variant={danger ? "secondary" : "primary"} disabled={pending} onClick={() => send.mutate()}>{send.isPending ? "Đang gửi mã..." : "Gửi mã xác thực"}</Button> : <>
      <OtpInput label="Mã xác thực" description={`Mã gửi tới ${send.data.destination}`} value={code} onChange={(value) => { setCode(value); confirm.reset(); }} isDisabled={pending} />
      <ResendCodeButton key={send.data.id} waitSeconds={send.data.resend_after_seconds} isPending={pending} onResend={async () => { try { await send.mutateAsync(); } catch { /* Mutation error is rendered below, preserving the code. */ } }} />
      <Button size="compact" variant={danger ? "danger" : "primary"} disabled={pending || code.length !== 6} onClick={() => confirm.mutate()}>{confirm.isPending ? "Đang xác thực..." : danger ? "Xác thực và gửi yêu cầu đóng" : "Xác thực và xác nhận"}</Button>
      {code.length !== 6 && <p className="text-body-sm text-ink-subtle">Nhập đủ 6 chữ số để xác nhận.</p>}
    </>}
    {error && <p role="alert" className="text-body-sm text-danger">{profileErrorMessage(error)}</p>}
    <Button variant="secondary" size="compact" disabled={pending} onClick={onBack}>{danger ? "Giữ tổ chức" : "Quay lại biểu mẫu"}</Button>
  </div>;
}
