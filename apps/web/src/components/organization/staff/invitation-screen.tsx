"use client";
/* eslint-disable react-hooks/purity */

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ORG_ROUTES } from "@/config/org-routes";
import { ROUTES } from "@/config/routes";
import { isApiError } from "@/lib/api/api-error";
import { buildAuthPath } from "@/lib/auth/return-url";
import { staffErrorMessage } from "@/lib/organization/staff";
import { loadInvitation, respondInvitation } from "@/services/org-staff-service";
import type { OrgInvitation } from "@/types/org-staff";

/** Why an invitation can no longer be answered, by its status. */
const CLOSED_MESSAGE: Partial<Record<OrgInvitation["status"], string>> = {
  EXPIRED: "Lời mời đã hết hạn. Hãy liên hệ người mời để gửi lại.",
  REVOKED: "Lời mời đã bị thu hồi.",
  ACCEPTED: "Lời mời đã được chấp nhận.",
  REJECTED: "Lời mời đã bị từ chối.",
};

/** Eligibility errors addressed to the invited person; the shared staff messages address managers. */
const INVITEE_MESSAGE: Record<string, string> = {
  ORG_INVITATION_ACCOUNT_IN_ORGANIZATION: "Bạn đang thuộc một tổ chức khác. Hãy rời tổ chức đó trước khi chấp nhận lời mời này.",
  ORG_INVITATION_ACCOUNT_HAS_APPLICATION: "Bạn đang có hồ sơ đăng ký ban tổ chức chưa xử lý xong nên chưa thể tham gia tổ chức khác.",
  ORG_INVITATION_ACCOUNT_UNAVAILABLE: "Tài khoản của bạn đang bị khóa nên không thể tham gia tổ chức.",
  ORG_INVITATION_PLATFORM_STAFF_FORBIDDEN: "Tài khoản quản lý nền tảng không thể tham gia tổ chức.",
};

export function InvitationScreen({ invitationId }: { invitationId: string }) {
  const [invitation, setInvitation] = useState<OrgInvitation | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "done" | "missing" | "error">("loading");
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<{ text: string; needsSignIn: boolean } | null>(null);
  const apiMessage = useApiErrorMessage();
  const returnPath = `/invitations/${encodeURIComponent(invitationId)}`;

  const fetchInvitation = (signal?: AbortSignal) =>
    loadInvitation(invitationId, signal).then(
      (result) => { setInvitation(result.data); setState("ready"); },
      (cause: unknown) => { if (!signal?.aborted) setState(isApiError(cause) && cause.status === 404 ? "missing" : "error"); },
    );
  const load = () => { setState("loading"); void fetchInvitation(); };
  useEffect(() => {
    const controller = new AbortController();
    void fetchInvitation(controller.signal);
    return () => controller.abort();
  }, [invitationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const respond = async (accept: boolean) => {
    if (pending) return;
    setPending(true);
    setActionError(null);
    try {
      setInvitation((await respondInvitation(invitationId, accept)).data);
      setState("done");
    } catch (cause) {
      const code = isApiError(cause) ? cause.code : null;
      // Signed out, or signed in with another email: both are fixed by signing in as the invitee.
      const needsSignIn = isApiError(cause) && (cause.status === 401 || code === "ORG_INVITATION_EMAIL_MISMATCH");
      const signedOut = isApiError(cause) && cause.status === 401;
      setActionError({ text: signedOut ? "Hãy đăng nhập bằng email được mời để trả lời lời mời." : (code && INVITEE_MESSAGE[code]) || staffErrorMessage(code, apiMessage(cause)), needsSignIn });
      // The invitation may have expired, been revoked or answered meanwhile: show its current state.
      if (isApiError(cause) && (cause.status === 409 || cause.status === 410)) {
        const fresh = await loadInvitation(invitationId).catch(() => null);
        if (fresh) setInvitation(fresh.data);
      }
    } finally {
      setPending(false);
    }
  };

  if (state === "loading") return <p className="bg-surface p-xl text-body-md text-ink-muted">Đang tải lời mời...</p>;
  if (state === "missing") return <section className="bg-surface p-xl"><h1 className="text-headline-md text-ink">Lời mời không khả dụng</h1><p className="mt-sm text-body-md text-ink-muted">Liên kết không đúng hoặc đã được thay bằng một lời mời gửi lại. Hãy mở liên kết trong email mới nhất.</p></section>;
  if (state === "error" || !invitation) return <section className="flex flex-col items-start gap-md bg-surface p-xl"><h1 className="text-headline-md text-ink">Không tải được lời mời</h1><p role="alert" className="text-body-md text-ink-muted">Đã có lỗi kết nối. Vui lòng thử lại.</p><Button variant="secondary" size="compact" onClick={load}>Thử lại</Button></section>;
  if (state === "done") return <section className="flex flex-col items-start gap-md bg-surface p-xl"><h1 className="text-headline-md text-ink">{invitation.status === "ACCEPTED" ? "Đã chấp nhận lời mời" : "Đã từ chối lời mời"}</h1>{invitation.status === "ACCEPTED" ? <><p className="text-body-md text-ink-muted">Bạn đã trở thành thành viên của {invitation.organization_name}.</p><a className="text-label-md text-ink underline" href={ORG_ROUTES.root}>Vào không gian tổ chức</a></> : <p className="text-body-md text-ink-muted">Bạn có thể đóng trang này.</p>}</section>;

  const closedMessage = invitation.status === "PENDING" && Date.parse(invitation.expires_at) <= Date.now() ? CLOSED_MESSAGE.EXPIRED : CLOSED_MESSAGE[invitation.status];
  return <section className="flex max-w-reading-max flex-col gap-lg bg-surface p-xl"><p className="text-label-md text-ink-muted">LỜI MỜI THAM GIA TỔ CHỨC</p><h1 className="text-headline-lg text-ink">{invitation.organization_name}</h1><dl className="grid gap-md border-y border-border py-lg text-body-md"><div><dt className="text-ink-muted">Vai trò</dt><dd className="text-ink">{invitation.role_code === "ORG_MANAGER" ? "Quản lý tổ chức" : invitation.role_code === "EVENT_MANAGER" ? "Quản lý sự kiện" : "Nhân viên soát vé"}</dd></div><div><dt className="text-ink-muted">Người mời</dt><dd className="text-ink">{invitation.invited_by_name}</dd></div><div><dt className="text-ink-muted">Email được mời</dt><dd className="text-ink">{invitation.email}</dd></div>{!closedMessage && <div><dt className="text-ink-muted">Hạn trả lời</dt><dd className="text-ink">{new Date(invitation.expires_at).toLocaleString("vi-VN", { dateStyle: "medium", timeStyle: "short" })}</dd></div>}</dl>{actionError && <p role="alert" className="border border-danger p-md text-body-md text-danger">{actionError.text}{actionError.needsSignIn && <> <Link className="text-ink underline" href={buildAuthPath(ROUTES.login, returnPath)}>Đăng nhập bằng email được mời</Link></>}</p>}{closedMessage ? <p className="text-body-md text-danger">{closedMessage}</p> : <><div className="flex flex-wrap gap-sm"><Button size="compact" disabled={pending} onClick={() => void respond(true)}>{pending ? "Đang xử lý..." : "Chấp nhận lời mời"}</Button><Button variant="secondary" size="compact" disabled={pending} onClick={() => void respond(false)}>Từ chối</Button></div><p className="text-body-sm text-ink-muted">Chưa có tài khoản? <Link className="text-ink underline" href={buildAuthPath(ROUTES.register, returnPath)}>Đăng ký bằng email được mời</Link> rồi quay lại trang này.</p></>}</section>;
}
