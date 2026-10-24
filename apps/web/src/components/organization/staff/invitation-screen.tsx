"use client";
/* eslint-disable react-hooks/purity */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import { buildAuthPath } from "@/lib/auth/return-url";
import { loadInvitation, respondInvitation } from "@/services/org-staff-service";
import type { OrgInvitation } from "@/types/org-staff";

export function InvitationScreen({ invitationId }: { invitationId: string }) {
  const [invitation, setInvitation] = useState<OrgInvitation | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "done" | "error">("loading");
  useEffect(() => { void loadInvitation(invitationId).then((result) => { setInvitation(result.data); setState("ready"); }).catch(() => setState("error")); }, [invitationId]);
  const respond = async (accept: boolean) => { try { const result = await respondInvitation(invitationId, accept); setInvitation(result.data); setState("done"); } catch { setState("error"); } };
  if (state === "loading") return <p className="bg-surface p-xl text-body-md text-ink-muted">Đang tải lời mời...</p>;
  if (state === "error" || !invitation) return <section className="bg-surface p-xl"><h1 className="text-headline-md text-ink">Lời mời không khả dụng</h1><p className="mt-sm text-body-md text-ink-muted">Lời mời có thể đã hết hạn, bị thu hồi hoặc không tồn tại.</p></section>;
  if (state === "done") return <section className="bg-surface p-xl"><h1 className="text-headline-md text-ink">{invitation.status === "ACCEPTED" ? "Đã chấp nhận lời mời" : "Đã từ chối lời mời"}</h1><p className="mt-sm text-body-md text-ink-muted">Bạn có thể đóng trang này.</p></section>;
  const expired = Date.parse(invitation.expires_at) <= Date.now();
  return <section className="flex max-w-reading-max flex-col gap-lg bg-surface p-xl"><p className="text-label-md text-ink-muted">LỜI MỜI THAM GIA TỔ CHỨC</p><h1 className="text-headline-lg text-ink">{invitation.organization_name}</h1><dl className="grid gap-md border-y border-border py-lg text-body-md"><div><dt className="text-ink-muted">Vai trò</dt><dd className="text-ink">{invitation.role_code === "ORG_MANAGER" ? "Quản lý tổ chức" : invitation.role_code === "EVENT_MANAGER" ? "Quản lý sự kiện" : "Nhân viên soát vé"}</dd></div><div><dt className="text-ink-muted">Người mời</dt><dd className="text-ink">{invitation.invited_by_name}</dd></div><div><dt className="text-ink-muted">Email được mời</dt><dd className="text-ink">{invitation.email}</dd></div></dl>{expired ? <p className="text-body-md text-negative">Lời mời đã hết hạn. Hãy liên hệ người mời để gửi lại.</p> : <><div className="flex flex-wrap gap-sm"><Button size="compact" onClick={() => void respond(true)}>Chấp nhận lời mời</Button><Button variant="secondary" size="compact" onClick={() => void respond(false)}>Từ chối</Button></div><p className="text-body-sm text-ink-muted">Chưa có tài khoản? <Link className="text-ink underline" href={buildAuthPath(ROUTES.register, `/invitations/${encodeURIComponent(invitationId)}`)}>Đăng ký bằng email được mời</Link> rồi quay lại trang này.</p></>}</section>;
}
